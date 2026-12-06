const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const Provider = require("../models/Provider");
const Customer = require("../models/Customer");
const Payment = require("../models/Payment");
const Service = require("../models/Service");
const AppError = require("../utils/AppError");
const providerService = require("../services/providerService");
const {
  getPagination,
  getStringFilter,
  getEnumFilter,
  getSort,
  getDateRange,
  applyDateRange
} = require("../utils/queryParams");

const getDashboard = asyncHandler(async (req, res) => {
  const dateRange = getDateRange(req.query);
  const bookingFilter = {};
  const paymentFilter = { status: "Paid" };
  applyDateRange(bookingFilter, "bookedAt", dateRange);
  applyDateRange(paymentFilter, "paidAt", dateRange);
  const [
    totalBookings,
    byStatus,
    byArea,
    byServiceCategory,
    paidPayments,
    providers,
    verifiedProviders,
    pendingProviders,
    customers
  ] = await Promise.all([
    Booking.countDocuments(bookingFilter),
    Booking.aggregate([
      { $match: bookingFilter },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Booking.aggregate([
      { $match: bookingFilter },
      { $group: { _id: "$area", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Booking.aggregate([
      { $match: bookingFilter },
      { $lookup: { from: "services", localField: "serviceId", foreignField: "_id", as: "service" } },
      { $unwind: "$service" },
      { $group: { _id: "$service.category", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Payment.aggregate([
      { $match: paymentFilter },
      { $group: { _id: null, revenuePKR: { $sum: "$amountPKR" }, count: { $sum: 1 } } }
    ]),
    Provider.countDocuments(),
    Provider.countDocuments({ verified: true, verificationStatus: "Approved" }),
    Provider.countDocuments({ verificationStatus: "Pending" }),
    Customer.countDocuments()
  ]);

  res.status(200).json({
    success: true,
    message: "Admin dashboard retrieved",
    data: {
      totalBookings,
      byStatus,
      byArea,
      byServiceCategory,
      simulatedRevenuePKR: paidPayments[0]?.revenuePKR || 0,
      paidPaymentCount: paidPayments[0]?.count || 0,
      totalProviders: providers,
      verifiedProviders,
      pendingProviders,
      totalCustomers: customers
    }
  });
});

const searchProviders = asyncHandler(async (req, res) => {
  const filter = {};
  const status = getEnumFilter(req.query, "status", ["Pending", "Approved", "Rejected"]);
  const category = getStringFilter(req.query, "category", { maxLength: 80 });
  const area = getStringFilter(req.query, "area", { maxLength: 100 });
  const { page, limit, skip } = getPagination(req.query);
  const sort = getSort(req.query, ["createdAt", "providerName", "ratingAvg"], { createdAt: -1 });
  const dateRange = getDateRange(req.query);
  if (status) filter.verificationStatus = status;
  if (category) filter.category = category;
  if (area) filter.areasServed = area;
  applyDateRange(filter, "createdAt", dateRange);
  const [items, total] = await Promise.all([
    Provider.find(filter)
      .populate("userId", "name email")
      .skip(skip)
      .limit(limit)
      .sort(sort),
    Provider.countDocuments(filter)
  ]);
  res.status(200).json({
    success: true,
    message: "Providers retrieved",
    data: { items: items.map(providerService.toPrivateProvider), total, page, limit }
  });
});

const searchBookings = asyncHandler(async (req, res) => {
  const filter = {};
  const status = getEnumFilter(req.query, "status", Booking.BOOKING_STATUSES);
  const area = getStringFilter(req.query, "area", { maxLength: 100 });
  const trackingNumber = getStringFilter(req.query, "trackingNumber", { maxLength: 12 });
  const { page, limit, skip } = getPagination(req.query);
  const sort = getSort(
    req.query,
    ["createdAt", "scheduledFor", "status", "trackingNumber"],
    { createdAt: -1 }
  );
  const dateRange = getDateRange(req.query);
  if (status) filter.status = status;
  if (area) filter.area = area;
  if (trackingNumber) {
    if (!/^SH-\d{4}-\d{4}$/i.test(trackingNumber)) {
      throw new AppError("Invalid trackingNumber filter", 400);
    }
    filter.trackingNumber = trackingNumber.toUpperCase();
  }
  applyDateRange(filter, "scheduledFor", dateRange);
  const [items, total] = await Promise.all([
    Booking.find(filter)
      .populate("customerId")
      .populate("providerId", "providerName serviceIds category areasServed ratingAvg yearsExperience verified verificationStatus minPrice maxPrice")
      .populate("serviceId")
      .skip(skip)
      .limit(limit)
      .sort(sort),
    Booking.countDocuments(filter)
  ]);
  res.status(200).json({
    success: true,
    message: "Bookings retrieved",
    data: { items, total, page, limit }
  });
});

module.exports = { getDashboard, searchProviders, searchBookings };
