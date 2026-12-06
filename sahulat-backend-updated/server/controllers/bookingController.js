const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const BookingStatusHistory = require("../models/BookingStatusHistory");
const Customer = require("../models/Customer");
const Provider = require("../models/Provider");
const AppError = require("../utils/AppError");
const bookingService = require("../services/bookingService");
const {
  getPagination,
  getEnumFilter,
  getSort,
  setPaginationHeaders
} = require("../utils/queryParams");

const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking(req.user._id, req.body);
  res.status(201).json({ success: true, message: "Booking created successfully", data: booking });
});

const getCustomerBookings = asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({ userId: req.user._id });
  if (!customer) throw new AppError("Customer profile not found", 404);
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 100 });
  const sort = getSort(
    req.query,
    ["createdAt", "scheduledFor", "status"],
    { createdAt: -1 }
  );
  const filter = { customerId: customer._id };
  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate(
        "providerId",
        "providerName serviceIds category areasServed ratingAvg yearsExperience verified verificationStatus minPrice maxPrice"
      )
      .populate("serviceId")
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Customer bookings retrieved", data: bookings });
});

const getProviderBookings = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) throw new AppError("Provider profile not found", 404);
  const filter = { providerId: provider._id };
  const status = getEnumFilter(req.query, "status", Booking.BOOKING_STATUSES);
  if (status) filter.status = status;
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 100 });
  const sort = getSort(
    req.query,
    ["scheduledFor", "createdAt", "status"],
    { scheduledFor: 1 }
  );
  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate("customerId serviceId")
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Provider bookings retrieved", data: bookings });
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.getOwnedBooking(req.params.bookingId, req.user);
  res.status(200).json({ success: true, message: "Booking retrieved", data: booking });
});

const trackBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.trackBooking(req.params.trackingNumber);
  if (!booking) throw new AppError("Booking not found", 404);
  res.status(200).json({
    success: true,
    message: "Booking tracking information retrieved",
    data: bookingService.toPublicTrackingDetails(booking)
  });
});

const acceptBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.updateStatus(req.params.bookingId, req.user, "Accepted", req.body.note);
  res.status(200).json({ success: true, message: "Booking accepted", data: booking });
});

const updateStatus = asyncHandler(async (req, res) => {
  const booking = await bookingService.updateStatus(req.params.bookingId, req.user, req.body.status, req.body.note);
  res.status(200).json({ success: true, message: "Booking status updated", data: booking });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.updateStatus(req.params.bookingId, req.user, "Cancelled", req.body.note);
  res.status(200).json({ success: true, message: "Booking cancelled", data: booking });
});

const getHistory = asyncHandler(async (req, res) => {
  await bookingService.getOwnedBooking(req.params.bookingId, req.user);
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 100, maxLimit: 500 });
  const sort = getSort(req.query, ["changedAt"], { changedAt: 1 });
  const filter = { bookingId: req.params.bookingId };
  const [history, total] = await Promise.all([
    BookingStatusHistory.find(filter).sort(sort).skip(skip).limit(limit),
    BookingStatusHistory.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Booking status history retrieved", data: history });
});

module.exports = { createBooking, getCustomerBookings, getProviderBookings, getBooking, trackBooking, acceptBooking, updateStatus, cancelBooking, getHistory };
