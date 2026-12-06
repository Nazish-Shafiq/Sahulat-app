const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const BookingStatusHistoryModel = require("../models/BookingStatusHistory");
const Customer = require("../models/Customer");
const Provider = require("../models/Provider");
const Service = require("../models/Service");
const ProviderAvailability = require("../models/ProviderAvailability");
const AppError = require("../utils/AppError");
const { createNotification, emitNotification } = require("./notificationService");
const { emitToUser } = require("../sockets/socketServer");
const { calculateEndTime } = require("../utils/scheduling");

const activeBookingStatuses = ["Requested", "Accepted", "On the way", "In Progress"];
const MAX_TRACKING_NUMBER_RETRIES = 5;

const validTransitions = {
  Requested: ["Accepted", "Cancelled"],
  Accepted: ["On the way", "Cancelled"],
  "On the way": ["In Progress", "Cancelled"],
  "In Progress": ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: []
};

const allowedStatusesByRole = {
  Customer: ["Cancelled"],
  Provider: ["Accepted", "On the way", "In Progress", "Completed", "Cancelled"],
  Admin: Object.values(validTransitions).flat()
};

const assertStatusTransition = (role, currentStatus, newStatus) => {
  if (!validTransitions[currentStatus]?.includes(newStatus)) {
    throw new AppError(`Cannot change status from ${currentStatus} to ${newStatus}`, 409);
  }
  if (!allowedStatusesByRole[role]?.includes(newStatus)) {
    throw new AppError("You are not allowed to perform this status update", 403);
  }
};

const toPublicTrackingDetails = (booking) => ({
  trackingNumber: booking.trackingNumber,
  status: booking.status
});

const generateTrackingNumber = async (session) => {
  const year = new Date().getFullYear();
  const prefix = `SH-${year}-`;
  const latest = await Booking.findOne({ trackingNumber: { $regex: `^${prefix}` } })
    .sort({ trackingNumber: -1 })
    .session(session);
  const nextNumber = latest
    ? Number(latest.trackingNumber.slice(prefix.length)) + 1
    : 1;
  if (nextNumber > 9999) {
    throw new AppError("Tracking number capacity reached for this year", 409);
  }
  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
};

const createBooking = async (userId, body) => {
  for (let attempt = 1; attempt <= MAX_TRACKING_NUMBER_RETRIES; attempt += 1) {
    const session = await mongoose.startSession();
    let booking;
    let providerUserId;
    let providerNotification;
    try {
      await session.withTransaction(async () => {
        const customer = await Customer.findOne({ userId }).session(session);
        if (!customer) throw new AppError("Customer profile not found", 404);

        const [provider, service] = await Promise.all([
          Provider.findOne({
            _id: body.providerId,
            verified: true,
            verificationStatus: "Approved"
          }).session(session),
          Service.findOne({ _id: body.serviceId, isActive: true }).session(session)
        ]);
        if (!provider) throw new AppError("Verified provider not found", 404);
        if (!service) throw new AppError("Active service not found", 404);
        const serviceBelongsToProvider = service.providerId
          ? String(service.providerId) === String(provider._id)
          : provider.serviceIds.some((serviceId) => String(serviceId) === String(service._id));
        if (!serviceBelongsToProvider) {
          throw new AppError("The selected service is not offered by this provider", 400);
        }
        if (!Number.isInteger(service.durationMinutes) || service.durationMinutes < 1) {
          throw new AppError("Service duration is not configured", 409);
        }

        const scheduledFor = new Date(body.scheduledFor);
        if (scheduledFor.getTime() <= Date.now()) {
          throw new AppError("Scheduled time must be in the future", 400);
        }
        const scheduledEndAt = calculateEndTime(scheduledFor, service.durationMinutes);

        const price = body.confirmedPricePKR ?? body.quotedPricePKR ?? service.minPricePKR;
        if (!Number.isFinite(price) || price < service.minPricePKR || price > service.maxPricePKR) {
          throw new AppError("Price must be within the service price range", 400);
        }

        const availability = await ProviderAvailability.findOneAndUpdate(
          {
            _id: body.availabilityId,
            providerId: provider._id,
            isBooked: false,
            startsAt: { $lte: scheduledFor },
            endsAt: { $gte: scheduledEndAt }
          },
          { $set: { isBooked: true } },
          { new: true, session, runValidators: true }
        );
        if (!availability) {
          throw new AppError("Availability slot is unavailable or has no valid time range", 409);
        }

        await Provider.updateOne(
          { _id: provider._id, verified: true, verificationStatus: "Approved" },
          { $inc: { __v: 1 } },
          { session }
        );

        const unresolvedBooking = await Booking.exists({
          providerId: provider._id,
          status: { $in: activeBookingStatuses },
          scheduledEndAt: { $exists: false }
        }).session(session);
        if (unresolvedBooking) {
          throw new AppError(
            "Provider has an existing booking without an end time; resolve it before scheduling",
            409
          );
        }

        const overlappingBooking = await Booking.exists({
          providerId: provider._id,
          status: { $in: activeBookingStatuses },
          scheduledFor: { $lt: scheduledEndAt },
          scheduledEndAt: { $gt: scheduledFor }
        }).session(session);
        if (overlappingBooking) {
          throw new AppError("Provider already has a booking during that time", 409);
        }

        const trackingNumber = await generateTrackingNumber(session);
        [booking] = await Booking.create(
          [{
            trackingNumber,
            customerId: customer._id,
            providerId: provider._id,
            availabilityId: availability._id,
            serviceId: service._id,
            area: body.area,
            scheduledFor,
            scheduledEndAt,
            status: "Requested",
            quotedPricePKR: price,
            confirmedPricePKR: body.confirmedPricePKR,
            channel: body.channel || "App"
          }],
          { session }
        );

        await BookingStatusHistoryModel.create(
          [{
            bookingId: booking._id,
            previousStatus: "Requested",
            newStatus: "Requested",
            changedBy: userId,
            note: "Booking created"
          }],
          { session }
        );

        providerNotification = await createNotification(
          {
            userId: provider.userId,
            bookingId: booking._id,
            title: "New booking request",
            message: `New booking ${trackingNumber} is awaiting your response`,
            type: "Booking"
          },
          session
        );
        providerUserId = provider.userId;
      });

      emitNotification(providerNotification);
      emitToUser(providerUserId, "booking:new", {
        bookingId: booking._id,
        trackingNumber: booking.trackingNumber
      });
      return booking;
    } catch (error) {
      const trackingCollision =
        error.code === 11000 &&
        (error.keyPattern?.trackingNumber ||
          String(error.message).includes("trackingNumber_1"));
      if (!trackingCollision || attempt === MAX_TRACKING_NUMBER_RETRIES) {
        throw error;
      }
    } finally {
      await session.endSession();
    }
  }
  throw new AppError("Unable to allocate a unique tracking number", 503);
};

const getOwnedBooking = async (bookingId, user, session) => {
  if (!mongoose.isValidObjectId(bookingId)) {
    throw new AppError("Invalid booking identifier", 400);
  }
  let bookingQuery = Booking.findById(bookingId);
  if (session) bookingQuery = bookingQuery.session(session);
  const booking = await bookingQuery;
  if (!booking) throw new AppError("Booking not found", 404);
  if (user.role === "Admin") return booking;

  if (user.role === "Customer") {
    let customerQuery = Customer.findOne({ userId: user._id });
    if (session) customerQuery = customerQuery.session(session);
    const customer = await customerQuery;
    if (!customer || String(booking.customerId) !== String(customer._id)) {
      throw new AppError("You cannot access this booking", 403);
    }
  }
  if (user.role === "Provider") {
    let providerQuery = Provider.findOne({ userId: user._id });
    if (session) providerQuery = providerQuery.session(session);
    const provider = await providerQuery;
    if (!provider || String(booking.providerId) !== String(provider._id)) {
      throw new AppError("You cannot access this booking", 403);
    }
  }
  if (!["Customer", "Provider", "Admin"].includes(user.role)) {
    throw new AppError("You cannot access this booking", 403);
  }
  return booking;
};

const updateStatus = async (bookingId, user, newStatus, note) => {
  const session = await mongoose.startSession();
  let updatedBooking;
  let customerUserId;
  let customerNotification;
  try {
    await session.withTransaction(async () => {
      const booking = await getOwnedBooking(bookingId, user, session);
      assertStatusTransition(user.role, booking.status, newStatus);

      const previousStatus = booking.status;
      updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, status: previousStatus },
        { $set: { status: newStatus } },
        { new: true, runValidators: true, session }
      );
      if (!updatedBooking) {
        throw new AppError("Booking status changed; reload and try again", 409);
      }

      if (newStatus === "Cancelled" && booking.availabilityId) {
        const releaseResult = await ProviderAvailability.updateOne(
          { _id: booking.availabilityId, providerId: booking.providerId },
          { $set: { isBooked: false } },
          { session }
        );
        if (releaseResult.matchedCount !== 1) {
          throw new AppError("Reserved availability slot could not be released", 409);
        }
      }

      await BookingStatusHistoryModel.create(
        [{
          bookingId: booking._id,
          previousStatus,
          newStatus,
          changedBy: user._id,
          note
        }],
        { session }
      );

      const customer = await Customer.findById(booking.customerId).session(session);
      if (!customer) throw new AppError("Customer profile not found", 409);
      customerNotification = await createNotification(
        {
          userId: customer.userId,
          bookingId: booking._id,
          title: "Booking status updated",
          message: `Booking ${booking.trackingNumber} changed to ${newStatus}`,
          type: "Status"
        },
        session
      );
      customerUserId = customer.userId;
    });
    emitNotification(customerNotification);
    emitToUser(customerUserId, "booking:status", {
      bookingId: updatedBooking._id,
      trackingNumber: updatedBooking.trackingNumber,
      status: newStatus
    });
    return updatedBooking;
  } finally {
    await session.endSession();
  }
};

const trackBooking = async (trackingNumber) => {
  if (typeof trackingNumber !== "string" || !/^SH-\d{4}-\d{4}$/i.test(trackingNumber)) {
    throw new AppError("Invalid tracking number", 400);
  }
  return Booking.findOne({ trackingNumber: trackingNumber.toUpperCase() });
};

module.exports = {
  createBooking,
  getOwnedBooking,
  updateStatus,
  trackBooking,
  validTransitions,
  assertStatusTransition,
  toPublicTrackingDetails
};
