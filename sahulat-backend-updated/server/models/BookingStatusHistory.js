const mongoose = require("mongoose");

const bookingStatusHistorySchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true
    },
    previousStatus: {
      type: String,
      required: true,
      enum: [
        "Requested",
        "Accepted",
        "On the way",
        "In Progress",
        "Completed",
        "Cancelled"
      ]
    },
    newStatus: {
      type: String,
      required: true,
      enum: [
        "Requested",
        "Accepted",
        "On the way",
        "In Progress",
        "Completed",
        "Cancelled"
      ]
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500
    },
    changedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
      index: true
    }
  },
  {
    collection: "bookingStatusHistory",
    timestamps: false
  }
);

bookingStatusHistorySchema.index({ bookingId: 1, changedAt: 1 });

const rejectHistoryMutation = function () {
  throw new Error("Booking status history is immutable");
};

bookingStatusHistorySchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete", "findOneAndReplace"],
  rejectHistoryMutation
);

module.exports =
  mongoose.models.BookingStatusHistory ||
  mongoose.model("BookingStatusHistory", bookingStatusHistorySchema);
