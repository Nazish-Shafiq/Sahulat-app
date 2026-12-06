const mongoose = require("mongoose");

const bookingStatuses = [
  "Requested",
  "Accepted",
  "On the way",
  "In Progress",
  "Completed",
  "Cancelled"
];

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      index: true
    },
    trackingNumber: {
      type: String,
      required: [true, "Tracking number is required"],
      trim: true,
      uppercase: true,
      match: /^SH-\d{4}-\d{4}$/,
      unique: true,
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: [true, "Customer is required"],
      index: true
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: [true, "Provider is required"],
      index: true
    },
    availabilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProviderAvailability"
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: [true, "Service is required"],
      index: true
    },
    area: {
      type: String,
      required: [true, "Area is required"],
      trim: true,
      index: true
    },
    bookedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    scheduledFor: {
      type: Date,
      required: [true, "Scheduled time is required"]
    },
    scheduledEndAt: {
      type: Date
    },
    status: {
      type: String,
      required: true,
      enum: bookingStatuses,
      default: "Requested",
      index: true
    },
    quotedPricePKR: {
      type: Number,
      required: [true, "Quoted price is required"],
      min: 0
    },
    confirmedPricePKR: {
      type: Number,
      min: 0
    },
    channel: {
      type: String,
      trim: true,
      default: "App"
    }
  },
  {
    collection: "bookings",
    timestamps: true
  }
);

bookingSchema.index({ customerId: 1, createdAt: -1 });
bookingSchema.index({ providerId: 1, status: 1, scheduledFor: 1 });
bookingSchema.index({ status: 1, bookedAt: -1 });

bookingSchema.pre("validate", function () {
  if (this.availabilityId && !this.scheduledEndAt) {
    this.invalidate("scheduledEndAt", "Scheduled end time is required with an availability slot");
  }
  if (
    this.scheduledEndAt &&
    this.scheduledFor &&
    this.scheduledEndAt <= this.scheduledFor
  ) {
    this.invalidate("scheduledEndAt", "Scheduled end time must be after its start");
  }
});

module.exports =
  mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
module.exports.BOOKING_STATUSES = bookingStatuses;
