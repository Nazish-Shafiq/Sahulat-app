const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Customer = require("../models/Customer");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/WalletTransaction");
const Notification = require("../models/Notification");
const paymentService = require("../services/paymentService");

const makeQuery = (resolveValue) => ({
  session() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve().then(resolveValue).then(resolve, reject);
  }
});

const installPaymentMocks = (t, status = "Accepted", balance = 200) => {
  const originals = {
    startSession: mongoose.startSession,
    customerFindOne: Customer.findOne,
    bookingFindById: Booking.findById,
    bookingUpdateOne: Booking.updateOne,
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    walletFindOneAndUpdate: Wallet.findOneAndUpdate,
    walletTransactionCreate: WalletTransaction.create,
    notificationCreate: Notification.create
  };
  const customerId = new mongoose.Types.ObjectId().toString();
  const userId = new mongoose.Types.ObjectId().toString();
  const bookingId = new mongoose.Types.ObjectId().toString();
  const state = {
    customer: { _id: customerId, userId },
    booking: {
      _id: bookingId,
      customerId,
      status,
      quotedPricePKR: 75,
      trackingNumber: "SH-2026-0001"
    },
    wallet: {
      _id: new mongoose.Types.ObjectId().toString(),
      customerId,
      balancePKR: balance
    },
    payments: new Map(),
    walletTransactions: [],
    paymentCreateCount: 0
  };

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {}
  });
  Customer.findOne = () => makeQuery(() => state.customer);
  Booking.findById = () => makeQuery(() => state.booking);
  Booking.updateOne = async () => ({ matchedCount: 1 });
  Payment.findOne = (filter) =>
    makeQuery(() => {
      if (filter.idempotencyKey) return state.payments.get(filter.idempotencyKey) || null;
      if (filter.bookingId && filter.status) {
        return [...state.payments.values()].find(
          (payment) =>
            String(payment.bookingId) === String(filter.bookingId) &&
            payment.status === filter.status
        ) || null;
      }
      return null;
    });
  Payment.create = async ([document]) => {
    state.paymentCreateCount += 1;
    const payment = {
      ...document,
      _id: new mongoose.Types.ObjectId().toString()
    };
    state.payments.set(document.idempotencyKey, payment);
    return [payment];
  };
  Wallet.findOneAndUpdate = async (filter, update) => {
    const amount = -update.$inc.balancePKR;
    if (state.wallet.balancePKR < amount) return null;
    state.wallet.balancePKR -= amount;
    return { ...state.wallet };
  };
  WalletTransaction.create = async ([document]) => {
    const transaction = { ...document, _id: new mongoose.Types.ObjectId().toString() };
    state.walletTransactions.push(transaction);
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
    Customer.findOne = originals.customerFindOne;
    Booking.findById = originals.bookingFindById;
    Booking.updateOne = originals.bookingUpdateOne;
    Payment.findOne = originals.paymentFindOne;
    Payment.create = originals.paymentCreate;
    Wallet.findOneAndUpdate = originals.walletFindOneAndUpdate;
    WalletTransaction.create = originals.walletTransactionCreate;
    Notification.create = originals.notificationCreate;
  });

  return { state, userId, bookingId };
};

test("accepted booking charges its trusted amount exactly once", async (t) => {
  const { state, userId, bookingId } = installPaymentMocks(t);
  const payment = await paymentService.payBooking(userId, bookingId, "payment-key-1");

  assert.equal(payment.amountPKR, 75);
  assert.equal(state.wallet.balancePKR, 125);
  assert.equal(state.walletTransactions.length, 1);
  assert.equal(state.walletTransactions[0].type, "Debit");
});

test("requested bookings cannot be paid", async (t) => {
  const { state, userId, bookingId } = installPaymentMocks(t, "Requested");
  await assert.rejects(
    paymentService.payBooking(userId, bookingId, "payment-key-2"),
    { statusCode: 409 }
  );
  assert.equal(state.wallet.balancePKR, 200);
  assert.equal(state.paymentCreateCount, 0);
});

test("replaying a paid request with its idempotency key does not debit twice", async (t) => {
  const { state, userId, bookingId } = installPaymentMocks(t);
  const first = await paymentService.payBooking(userId, bookingId, "payment-key-3");
  const replay = await paymentService.payBooking(userId, bookingId, "payment-key-3");

  assert.equal(replay._id, first._id);
  assert.equal(state.wallet.balancePKR, 125);
  assert.equal(state.paymentCreateCount, 1);
});

test("cancelled bookings are never eligible for payment", async (t) => {
  const { state, userId, bookingId } = installPaymentMocks(t, "Cancelled");
  await assert.rejects(
    paymentService.payBooking(userId, bookingId, "payment-key-4"),
    { statusCode: 409 }
  );
  assert.equal(state.wallet.balancePKR, 200);
});

test("malformed idempotency keys are rejected", () => {
  assert.throws(
    () => paymentService.validateIdempotencyKey("key with spaces"),
    { statusCode: 400 }
  );
});
