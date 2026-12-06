const mongoose = require("mongoose");

const walletSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      unique: true,
      index: true
    },
    balancePKR: {
      type: Number,
      required: true,
      default: 0,
      min: [0, "Wallet balance cannot be negative"]
    },
    currency: {
      type: String,
      required: true,
      default: "PKR",
      uppercase: true,
      immutable: true
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    collection: "wallets",
    timestamps: false
  }
);

walletSchema.pre("save", function () {
  this.updatedAt = new Date();
});

module.exports =
  mongoose.models.Wallet || mongoose.model("Wallet", walletSchema);
