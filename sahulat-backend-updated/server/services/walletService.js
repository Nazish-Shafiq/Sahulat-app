const mongoose = require("mongoose");
const Customer = require("../models/Customer");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/WalletTransaction");
const AppError = require("../utils/AppError");
const { createNotification, emitNotification } = require("./notificationService");

const normalizeCreditRequest = (customerId, amountPKR, reason, idempotencyKey) => {
  if (!mongoose.isValidObjectId(customerId)) {
    throw new AppError("Valid customerId is required", 400);
  }
  const amountText = String(amountPKR ?? "").trim();
  const amount = Number(amountText);
  if (
    !/^\d+(?:\.\d{1,2})?$/.test(amountText) ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(Math.round(amount * 100))
  ) {
    throw new AppError("Credit amount must be a positive amount with up to two decimals", 400);
  }
  if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
    throw new AppError("A reason of 1 to 500 characters is required", 400);
  }
  if (
    typeof idempotencyKey !== "string" ||
    !/^[A-Za-z0-9._:-]{1,120}$/.test(idempotencyKey.trim())
  ) {
    throw new AppError("A valid Idempotency-Key header is required", 400);
  }
  return {
    customerId,
    amount,
    reason: reason.trim(),
    idempotencyKey: `wallet-credit:${idempotencyKey.trim()}`
  };
};

const getCustomerWallet = async (userId) => {
  const customer = await Customer.findOne({ userId });
  if (!customer) throw new AppError("Customer profile not found", 404);
  const wallet = await Wallet.findOne({ customerId: customer._id });
  if (!wallet) throw new AppError("Customer wallet not found", 404);
  return { wallet, customer };
};

const getTransactions = async (userId, { page, limit, skip }) => {
  const { wallet } = await getCustomerWallet(userId);
  const filter = { walletId: wallet._id };
  const [transactions, total] = await Promise.all([
    WalletTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    WalletTransaction.countDocuments(filter)
  ]);
  return { wallet, transactions, total, page, limit };
};

const creditCustomerWallet = async (actorUserId, customerId, amountPKR, reason, idempotencyKey) => {
  if (!mongoose.isValidObjectId(actorUserId)) {
    throw new AppError("Authenticated Admin user is required", 401);
  }
  const request = normalizeCreditRequest(customerId, amountPKR, reason, idempotencyKey);
  const session = await mongoose.startSession();
  let result;
  let walletNotification;
  try {
    await session.withTransaction(async () => {
      const customer = await Customer.findById(request.customerId).session(session);
      if (!customer) throw new AppError("Customer not found", 404);
      const wallet = await Wallet.findOne({ customerId: customer._id }).session(session);
      if (!wallet) throw new AppError("Customer wallet not found", 404);

      const existing = await WalletTransaction.findOne({
        idempotencyKey: request.idempotencyKey
      }).session(session);
      if (existing) {
        if (
          existing.type !== "Credit" ||
          String(existing.walletId) !== String(wallet._id) ||
          String(existing.actorUserId) !== String(actorUserId) ||
          existing.amountPKR !== request.amount ||
          existing.reason !== request.reason
        ) {
          throw new AppError("Idempotency key was already used for a different request", 409);
        }
        result = { wallet, transaction: existing, duplicate: true };
        return;
      }

      const updatedWallet = await Wallet.findOneAndUpdate(
        { _id: wallet._id },
        {
          $inc: { balancePKR: request.amount },
          $set: { updatedAt: new Date() }
        },
        { new: true, session, runValidators: true }
      );
      if (!updatedWallet) throw new AppError("Customer wallet not found", 404);

      const [transaction] = await WalletTransaction.create(
        [{
          walletId: updatedWallet._id,
          actorUserId,
          reason: request.reason,
          idempotencyKey: request.idempotencyKey,
          type: "Credit",
          amountPKR: request.amount,
          status: "Completed"
        }],
        { session }
      );
      walletNotification = await createNotification(
        {
          userId: customer.userId,
          title: "Wallet credited",
          message: `Your wallet was credited with PKR ${request.amount.toFixed(2)}`,
          type: "System"
        },
        session
      );
      result = { wallet: updatedWallet, transaction, duplicate: false };
    });
    emitNotification(walletNotification);
    return result;
  } catch (error) {
    const idempotencyCollision =
      error.code === 11000 &&
      (error.keyPattern?.idempotencyKey ||
        String(error.message).includes("idempotencyKey_1"));
    if (!idempotencyCollision) throw error;

    const existing = await WalletTransaction.findOne({
      idempotencyKey: request.idempotencyKey
    });
    if (!existing) throw error;
    const wallet = await Wallet.findById(existing.walletId);
    if (
      existing.type !== "Credit" ||
      String(existing.walletId) !== String(wallet?._id) ||
      String(existing.actorUserId) !== String(actorUserId) ||
      String(wallet?.customerId) !== String(request.customerId) ||
      existing.amountPKR !== request.amount ||
      existing.reason !== request.reason
    ) {
      throw new AppError("Idempotency key was already used for a different request", 409);
    }
    return { wallet, transaction: existing, duplicate: true };
  } finally {
    await session.endSession();
  }
};

module.exports = {
  getCustomerWallet,
  getTransactions,
  creditCustomerWallet,
  normalizeCreditRequest
};
