const mongoose = require("mongoose");

const providerDocumentSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    url: { type: String, trim: true },
    publicId: { type: String, trim: true },
    resourceType: { type: String, trim: true },
    format: { type: String, trim: true },
    bytes: { type: Number, min: 0 },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const providerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    providerId: {
      type: String,
      trim: true,
      sparse: true,
      index: true
    },
    providerName: {
      type: String,
      required: [true, "Provider name is required"],
      trim: true,
      maxlength: 150
    },
    serviceIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Service"
      }
    ],
    category: {
      type: String,
      trim: true,
      index: true
    },
    areasServed: [
      {
        type: String,
        trim: true
      }
    ],
    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    yearsExperience: {
      type: Number,
      default: 0,
      min: 0
    },
    verified: {
      type: Boolean,
      default: false,
      index: true
    },
    verificationStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
      index: true
    },
    documents: [providerDocumentSchema],
    minPrice: {
      type: Number,
      min: 0
    },
    maxPrice: {
      type: Number,
      min: 0
    }
  },
  {
    collection: "providers",
    timestamps: true
  }
);

providerSchema.path("maxPrice").validate(function (value) {
  return value == null || this.minPrice == null || value >= this.minPrice;
}, "Maximum price cannot be lower than minimum price");

module.exports =
  mongoose.models.Provider || mongoose.model("Provider", providerSchema);
