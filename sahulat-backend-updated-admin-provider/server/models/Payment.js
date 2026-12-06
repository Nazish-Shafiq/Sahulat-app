const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    paymentId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      index: true
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true
    },
    method: {
      type: String,
      required: true,
      trim: true,
      enum: ["Wallet", "Cash", "Simulated"]
    },
    amountPKR: {
      type: Number,
      required: true,
      min: [0.01, "Payment amount must be positive"]
    },
    status: {
      type: String,
      required: true,
      enum: ["Pending", "Paid", "Failed", "Refunded"],
      default: "Pending",
      index: true
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true
    },
    paidAt: {
      type: Date
    },
    receiptNumber: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      index: true
    }
  },
  {
    collection: "payments",
    timestamps: true
  }
);

paymentSchema.index({ bookingId: 1, status: 1 });

module.exports =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
