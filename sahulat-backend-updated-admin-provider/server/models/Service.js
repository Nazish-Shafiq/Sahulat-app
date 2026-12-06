const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      default: null,
      index: true
    },
    serviceId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      index: true
    },
    category: {
      type: String,
      required: [true, "Service category is required"],
      trim: true,
      index: true
    },
    serviceName: {
      type: String,
      required: [true, "Service name is required"],
      trim: true,
      maxlength: 150
    },
    minPricePKR: {
      type: Number,
      required: [true, "Minimum price is required"],
      min: 0
    },
    maxPricePKR: {
      type: Number,
      required: [true, "Maximum price is required"],
      min: 0
    },
    durationMinutes: {
      type: Number,
      min: 1,
      validate: {
        validator: (value) => value == null || Number.isInteger(value),
        message: "Service duration must be a whole number of minutes"
      }
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    collection: "services",
    timestamps: true
  }
);

serviceSchema.path("maxPricePKR").validate(function (value) {
  return value >= this.minPricePKR;
}, "Maximum price cannot be lower than minimum price");

module.exports =
  mongoose.models.Service || mongoose.model("Service", serviceSchema);
