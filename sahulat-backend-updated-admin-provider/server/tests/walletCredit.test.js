const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Customer = require("../models/Customer");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/WalletTransaction");
const Notification = require("../models/Notification");
const walletService = require("../services/walletService");
const walletController = require("../controllers/walletController");
const authorizeRoles = require("../middleware/roleMiddleware");

const makeQuery = (resolveValue) => ({
  session() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve().then(resolveValue).then(resolve, reject);
  }
});

const installWalletMocks = (t) => {
  const originals = {
    startSession: mongoose.startSession,
    customerFindById: Customer.findById,
    walletFindOne: Wallet.findOne,
    walletFindOneAndUpdate: Wallet.findOneAndUpdate,
    transactionFindOne: WalletTransaction.findOne,
    transactionCreate: WalletTransaction.create,
    notificationCreate: Notification.create
  };
  const customerId = new mongoose.Types.ObjectId().toString();
  const actorUserId = new mongoose.Types.ObjectId().toString();
  const customerUserId = new mongoose.Types.ObjectId().toString();
  const state = {
    customer: { _id: customerId, userId: customerUserId },
    wallet: { _id: new mongoose.Types.ObjectId().toString(), customerId, balancePKR: 10 },
    transactions: new Map(),
    transactionCreateCount: 0
  };

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {}
  });
  Customer.findById = () => makeQuery(() => state.customer);
  Wallet.findOne = () => makeQuery(() => state.wallet);
  Wallet.findOneAndUpdate = async (_filter, update) => {
    state.wallet.balancePKR += update.$inc.balancePKR;
    return { ...state.wallet };
  };
  WalletTransaction.findOne = (filter) =>
    makeQuery(() => state.transactions.get(filter.idempotencyKey) || null);
  WalletTransaction.create = async ([document]) => {
    state.transactionCreateCount += 1;
    const transaction = { ...document, _id: new mongoose.Types.ObjectId().toString(), createdAt: new Date() };
    state.transactions.set(document.idempotencyKey, transaction);
    return [transaction];
  };
  Notification.create = async ([document]) => [{
    ...document,
    _id: new mongoose.Types.ObjectId().toString(),
    isRead: false,
    createdAt: new Date()
  }];

  t.after(() => {
    mongoose.startSession = originals.startSession;
    Customer.findById = originals.customerFindById;
    Wallet.findOne = originals.walletFindOne;
    Wallet.findOneAndUpdate = originals.walletFindOneAndUpdate;
    WalletTransaction.findOne = originals.transactionFindOne;
    WalletTransaction.create = originals.transactionCreate;
    Notification.create = originals.notificationCreate;
  });

  return { state, customerId, actorUserId };
};

test("admin role middleware rejects customers and allows admins", () => {
  let customerError;
  authorizeRoles("Admin")(
    { user: { role: "Customer" } },
    {},
    (error) => { customerError = error; }
  );
  assert.equal(customerError.statusCode, 403);

  let adminPassed = false;
  authorizeRoles("Admin")(
    { user: { role: "Admin" } },
    {},
    (error) => { adminPassed = error === undefined; }
  );
  assert.equal(adminPassed, true);
});

test("admin wallet credit increments the balance and records its actor and reason", async (t) => {
  const { state, customerId, actorUserId } = installWalletMocks(t);
  const result = await walletService.creditCustomerWallet(
    actorUserId,
    customerId,
    25.5,
    "Approved service adjustment",
    "credit-success-1"
  );

  assert.equal(result.duplicate, false);
  assert.equal(result.wallet.balancePKR, 35.5);
  assert.equal(result.transaction.type, "Credit");
  assert.equal(result.transaction.actorUserId, actorUserId);
  assert.equal(result.transaction.reason, "Approved service adjustment");
  assert.ok(result.transaction.createdAt instanceof Date);
});

test("repeating an admin credit with the same key does not increment twice", async (t) => {
  const { state, customerId, actorUserId } = installWalletMocks(t);
  const args = [
    actorUserId,
    customerId,
    12,
    "One-time demo credit",
    "credit-duplicate-1"
  ];

  await walletService.creditCustomerWallet(...args);
  const replay = await walletService.creditCustomerWallet(...args);

  assert.equal(replay.duplicate, true);
  assert.equal(state.wallet.balancePKR, 22);
  assert.equal(state.transactionCreateCount, 1);
});

test("invalid or non-positive credit amounts are rejected before a transaction starts", async (t) => {
  const { state, customerId, actorUserId } = installWalletMocks(t);
  for (const amount of [0, -1, "1.001", "NaN"]) {
    await assert.rejects(
      walletService.creditCustomerWallet(
        actorUserId,
        customerId,
        amount,
        "Test credit",
        "credit-invalid-1"
      ),
      { statusCode: 400 }
    );
  }
  assert.equal(state.wallet.balancePKR, 10);
  assert.equal(state.transactionCreateCount, 0);
});

test("credit controller takes the actor from the authenticated user", async (t) => {
  const originalCredit = walletService.creditCustomerWallet;
  let argumentsReceived;
  walletService.creditCustomerWallet = async (...args) => {
    argumentsReceived = args;
    return {
      duplicate: false,
      wallet: { balancePKR: 5 },
      transaction: { type: "Credit" }
    };
  };
  t.after(() => {
    walletService.creditCustomerWallet = originalCredit;
  });

  const req = {
    user: { _id: "authenticated-admin" },
    params: { customerId: "customer-id" },
    body: { actorUserId: "forged-actor", amountPKR: 5, reason: "Approved credit" },
    get: (name) => name === "Idempotency-Key" ? "credit-controller-1" : undefined
  };
  let responseStatus;
  let responseBody;
  const res = {
    status(code) {
      responseStatus = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    }
  };

  await walletController.creditCustomerWallet(req, res, assert.fail);

  assert.equal(argumentsReceived[0], "authenticated-admin");
  assert.equal(argumentsReceived[0] === req.body.actorUserId, false);
  assert.equal(responseStatus, 201);
  assert.equal(responseBody.success, true);
});
