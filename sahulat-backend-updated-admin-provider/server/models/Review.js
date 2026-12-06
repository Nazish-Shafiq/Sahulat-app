const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    reviewId: {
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
      unique: true,
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
      index: true
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: (value) => Number.isInteger(value),
        message: "Rating must be a whole number from 1 to 5"
      }
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    collection: "reviews",
    timestamps: true
  }
);

reviewSchema.index({ providerId: 1, rating: -1 });

module.exports =
  mongoose.models.Review || mongoose.model("Review", reviewSchema);
