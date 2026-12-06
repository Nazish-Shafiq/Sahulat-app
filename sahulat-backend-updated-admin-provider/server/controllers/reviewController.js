const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const Customer = require("../models/Customer");
const Provider = require("../models/Provider");
const Review = require("../models/Review");
const AppError = require("../utils/AppError");
const { getPagination, getSort, setPaginationHeaders } = require("../utils/queryParams");

const createReview = asyncHandler(async (req, res) => {
  const [customer, booking] = await Promise.all([
    Customer.findOne({ userId: req.user._id }),
    Booking.findById(req.body.bookingId)
  ]);
  if (!customer) throw new AppError("Customer profile not found", 404);
  if (!booking) throw new AppError("Booking not found", 404);
  if (String(booking.customerId) !== String(customer._id)) {
    throw new AppError("You cannot review this booking", 403);
  }
  if (booking.status !== "Completed") {
    throw new AppError("Only completed bookings can be reviewed", 409);
  }
  const existing = await Review.findOne({ bookingId: booking._id });
  if (existing) throw new AppError("A review already exists for this booking", 409);

  const review = await Review.create({
    bookingId: booking._id,
    customerId: customer._id,
    providerId: booking.providerId,
    rating: req.body.rating,
    comment: req.body.comment
  });

  const stats = await Review.aggregate([
    { $match: { providerId: booking.providerId } },
    { $group: { _id: "$providerId", ratingAvg: { $avg: "$rating" } } }
  ]);
  await Provider.findByIdAndUpdate(booking.providerId, {
    $set: { ratingAvg: stats[0]?.ratingAvg || 0 }
  });

  res.status(201).json({ success: true, message: "Review submitted", data: review });
});

const getProviderReviews = asyncHandler(async (req, res) => {
  const provider = await Provider.findById(req.params.providerId);
  if (!provider) throw new AppError("Provider not found", 404);
  const { page, limit, skip } = getPagination(req.query);
  const sort = getSort(req.query, ["reviewedAt", "rating"], { reviewedAt: -1 });
  const filter = { providerId: provider._id };
  const [reviews, total] = await Promise.all([
    Review.find(filter).sort(sort).skip(skip).limit(limit),
    Review.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Provider reviews retrieved", data: reviews });
});

module.exports = { createReview, getProviderReviews };
