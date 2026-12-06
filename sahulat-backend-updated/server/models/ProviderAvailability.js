const mongoose = require("mongoose");

const providerAvailabilitySchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
      index: true
    },
    date: {
      type: Date,
      required: [true, "Availability date is required"],
      index: true
    },
    slot: {
      type: String,
      required: [true, "Availability slot is required"],
      trim: true,
      maxlength: 120
    },
    startsAt: {
      type: Date
    },
    endsAt: {
      type: Date
    },
    isBooked: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    collection: "providerAvailability",
    timestamps: true
  }
);

providerAvailabilitySchema.pre("validate", function () {
  if ((this.startsAt == null) !== (this.endsAt == null)) {
    this.invalidate("startsAt", "Both startsAt and endsAt are required together");
  }
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate("endsAt", "Availability end must be after its start");
  }
});

providerAvailabilitySchema.index(
  { providerId: 1, date: 1, slot: 1 },
  { unique: true }
);
providerAvailabilitySchema.index({ providerId: 1, date: 1, isBooked: 1 });

module.exports =
  mongoose.models.ProviderAvailability ||
  mongoose.model("ProviderAvailability", providerAvailabilitySchema);
