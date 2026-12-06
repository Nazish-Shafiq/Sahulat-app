const mongoose = require("mongoose");
const Customer = require("../models/Customer");
const Booking = require("../models/Booking");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/WalletTransaction");
const Payment = require("../models/Payment");
const AppError = require("../utils/AppError");
const { createNotification, emitNotification } = require("./notificationService");
const { emitToUser } = require("../sockets/socketServer");

const paymentEligibleStatuses = ["Accepted", "On the way", "In Progress", "Completed"];

const generateReceiptNumber = () => `SH-RCP-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, "0")}`;

const validateIdempotencyKey = (value) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(value.trim())) {
    throw new AppError("A valid Idempotency-Key header is required", 400);
  }
  return value.trim();
};

const payBooking = async (userId, bookingId, idempotencyKey) => {
  const normalizedKey = validateIdempotencyKey(idempotencyKey);
  if (!mongoose.isValidObjectId(bookingId)) {
    throw new AppError("Invalid booking identifier", 400);
  }

  const session = await mongoose.startSession();
  let payment;
  let paymentNotification;
  try {
    await session.withTransaction(async () => {
      const customer = await Customer.findOne({ userId }).session(session);
      if (!customer) throw new AppError("Customer profile not found", 404);
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) throw new AppError("Booking not found", 404);
      if (String(booking.customerId) !== String(customer._id)) {
        throw new AppError("You cannot pay for this booking", 403);
      }

      const existing = await Payment.findOne({ idempotencyKey: normalizedKey }).session(session);
      if (existing) {
        if (
          String(existing.bookingId) !== String(booking._id) ||
          String(existing.customerId) !== String(customer._id)
        ) {
          throw new AppError("Idempotency key belongs to a different payment", 409);
        }
        if (existing.status !== "Paid") {
          throw new AppError("The previous payment attempt was not successful", 409);
        }
        payment = existing;
        return;
      }

      if (!paymentEligibleStatuses.includes(booking.status)) {
        throw new AppError("Booking is not eligible for payment", 409);
      }

      const lockResult = await Booking.updateOne(
        { _id: booking._id, status: { $in: paymentEligibleStatuses } },
        { $inc: { __v: 1 } },
        { session }
      );
      if (lockResult.matchedCount !== 1) {
        throw new AppError("Booking status changed; reload and try again", 409);
      }

      const alreadyPaid = await Payment.findOne({
        bookingId: booking._id,
        status: "Paid"
      }).session(session);
      if (alreadyPaid) throw new AppError("Booking has already been paid", 409);

      const amount = booking.confirmedPricePKR ?? booking.quotedPricePKR;
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new AppError("Booking price is invalid", 409);
      }

      const wallet = await Wallet.findOneAndUpdate(
        { customerId: customer._id, balancePKR: { $gte: amount } },
        { $inc: { balancePKR: -amount }, $set: { updatedAt: new Date() } },
        { new: true, session, runValidators: true }
      );
      if (!wallet) throw new AppError("Insufficient wallet balance", 409);

      await WalletTransaction.create(
        [{
          walletId: wallet._id,
          bookingId: booking._id,
          idempotencyKey: normalizedKey,
          type: "Debit",
          amountPKR: amount,
          status: "Completed"
        }],
        { session }
      );

      [payment] = await Payment.create(
        [{
          bookingId: booking._id,
          customerId: customer._id,
          method: "Wallet",
          amountPKR: amount,
          status: "Paid",
          idempotencyKey: normalizedKey,
          paidAt: new Date(),
          receiptNumber: generateReceiptNumber()
        }],
        { session }
      );

      paymentNotification = await createNotification(
        {
          userId,
          bookingId: booking._id,
          title: "Payment completed",
          message: `Payment for booking ${booking.trackingNumber} was successful`,
          type: "Payment"
        },
        session
      );
    });
    emitNotification(paymentNotification);
    if (paymentNotification) {
      emitToUser(userId, "payment:completed", {
        paymentId: payment._id,
        bookingId: payment.bookingId,
        status: payment.status,
        amountPKR: payment.amountPKR,
        receiptNumber: payment.receiptNumber
      });
    }
    return payment;
  } catch (error) {
    const idempotencyCollision =
      error.code === 11000 &&
      (error.keyPattern?.idempotencyKey ||
        String(error.message).includes("idempotencyKey_1"));
    if (idempotencyCollision) {
      const existing = await Payment.findOne({ idempotencyKey: normalizedKey });
      if (
        existing &&
        String(existing.bookingId) === String(bookingId) &&
        String(existing.customerId) === String(
          (await Customer.findOne({ userId }))?._id
        ) &&
        existing.status === "Paid"
      ) {
        return existing;
      }
      throw new AppError("Idempotency key belongs to a different payment", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const verifyPayment = async (userId, paymentId) => {
  const customer = await Customer.findOne({ userId });
  if (!customer) throw new AppError("Customer profile not found", 404);
  const payment = await Payment.findOne({ _id: paymentId, customerId: customer._id }).populate("bookingId");
  if (!payment) throw new AppError("Payment not found", 404);
  return payment;
};

module.exports = {
  payBooking,
  verifyPayment,
  paymentEligibleStatuses,
  validateIdempotencyKey
};
