const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    customerId: {
      type: String,
      trim: true,
      sparse: true,
      index: true
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[0-9+\-\s]{7,20}$/, "Enter a valid phone number"]
    },
    gender: {
      type: String,
      trim: true
    },
    area: {
      type: String,
      trim: true
    },
    city: {
      type: String,
      trim: true
    },
    preferredLanguage: {
      type: String,
      trim: true
    },
    signupDate: {
      type: Date
    }
  },
  {
    collection: "customers",
    timestamps: true
  }
);

module.exports =
  mongoose.models.Customer || mongoose.model("Customer", customerSchema);
