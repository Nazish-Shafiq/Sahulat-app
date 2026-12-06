const mongoose = require("mongoose");

const walletTransactionSchema = new mongoose.Schema(
  {
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Wallet",
      required: true,
      index: true
    },
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking"
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true
    },
    type: {
      type: String,
      required: true,
      enum: ["Credit", "Debit", "Refund"]
    },
    amountPKR: {
      type: Number,
      required: true,
      min: [0.01, "Transaction amount must be positive"]
    },
    status: {
      type: String,
      required: true,
      enum: ["Pending", "Completed", "Failed", "Cancelled"],
      default: "Pending",
      index: true
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    collection: "walletTransactions",
    timestamps: false
  }
);

walletTransactionSchema.index({ walletId: 1, createdAt: -1 });

module.exports =
  mongoose.models.WalletTransaction ||
  mongoose.model("WalletTransaction", walletTransactionSchema);
