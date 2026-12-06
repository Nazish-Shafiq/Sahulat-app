const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const Provider = require("../models/Provider");
const ProviderAvailability = require("../models/ProviderAvailability");
const AppError = require("../utils/AppError");
const {
  getPagination,
  getDateRange,
  applyDateRange,
  getSort,
  setPaginationHeaders
} = require("../utils/queryParams");

const parseTimestamp = (value, fieldName) => {
  if (
    typeof value !== "string" ||
    !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  ) {
    throw new AppError(`${fieldName} must be an ISO-8601 timestamp with a timezone`, 400);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`${fieldName} must be a valid timestamp`, 400);
  }
  return parsed;
};

const listAvailability = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.providerId)) {
    throw new AppError("Invalid provider identifier", 400);
  }
  const provider = await Provider.findById(req.params.providerId);
  if (!provider) throw new AppError("Provider not found", 404);
  const filter = { providerId: provider._id, isBooked: false };
  if (req.query.date !== undefined && (req.query.from !== undefined || req.query.to !== undefined)) {
    throw new AppError("Use either date or from/to filters, not both", 400);
  }
  const dateRange = req.query.date === undefined
    ? getDateRange(req.query)
    : getDateRange({ from: req.query.date, to: req.query.date });
  applyDateRange(filter, "date", dateRange);
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 100 });
  const sort = getSort(req.query, ["date", "slot", "startsAt", "endsAt"], {
    date: 1,
    startsAt: 1,
    slot: 1
  });
  const [slots, total] = await Promise.all([
    ProviderAvailability.find(filter).sort(sort).skip(skip).limit(limit),
    ProviderAvailability.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Availability retrieved", data: slots });
});

const createAvailability = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) throw new AppError("Provider profile not found", 404);
  if (typeof req.body.date !== "string" || !req.body.date || typeof req.body.slot !== "string" || !req.body.slot.trim()) {
    throw new AppError("Date and slot are required", 400);
  }

  // Time intervals are required so the API can detect partial overlaps.
  if (req.body.startsAt === undefined || req.body.endsAt === undefined) {
    throw new AppError("Both startsAt and endsAt are required to prevent overlapping availability", 400);
  }
  const startsAt = parseTimestamp(req.body.startsAt, "startsAt");
  const endsAt = parseTimestamp(req.body.endsAt, "endsAt");
  if (endsAt <= startsAt) throw new AppError("endsAt must be after startsAt", 400);

  const date = new Date(req.body.date);
  if (Number.isNaN(date.getTime())) throw new AppError("Valid date is required", 400);
  const slotName = req.body.slot.trim();
  if (slotName.length > 120) throw new AppError("slot must contain at most 120 characters", 400);

  const session = await mongoose.startSession();
  let availability;
  try {
    await session.withTransaction(async () => {
      // Touch the provider document in the transaction. Concurrent availability
      // writes for the same provider conflict and are retried by MongoDB.
      const lockedProvider = await Provider.findOneAndUpdate(
        { _id: provider._id },
        { $inc: { __v: 1 } },
        { new: true, session }
      );
      if (!lockedProvider) throw new AppError("Provider profile not found", 404);

      const overlap = await ProviderAvailability.findOne({
        providerId: provider._id,
        startsAt: { $lt: endsAt },
        endsAt: { $gt: startsAt }
      }).session(session);
      if (overlap) {
        throw new AppError("This availability overlaps an existing provider slot", 409);
      }

      [availability] = await ProviderAvailability.create([{
        providerId: provider._id,
        date,
        slot: slotName,
        startsAt,
        endsAt,
        isBooked: false
      }], { session });
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError("An availability slot with this label already exists for this date", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }

  res.status(201).json({ success: true, message: "Availability saved", data: availability });
});

module.exports = { listAvailability, createAvailability };
