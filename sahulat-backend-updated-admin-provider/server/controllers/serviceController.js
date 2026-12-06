const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const Service = require("../models/Service");
const Booking = require("../models/Booking");
const Provider = require("../models/Provider");
const AppError = require("../utils/AppError");
const { isValidDurationMinutes } = require("../utils/scheduling");
const {
  getPagination,
  getStringFilter,
  getSort,
  escapeRegex,
  setPaginationHeaders
} = require("../utils/queryParams");

const SERVICE_FIELDS = ["category", "serviceName", "minPricePKR", "maxPricePKR", "durationMinutes", "isActive"];
const pickFields = (body, allowed) => Object.fromEntries(
  Object.entries(body || {}).filter(([key]) => allowed.includes(key))
);

const validateServiceInput = (input, existing = {}) => {
  const value = { ...existing, ...input };
  if (typeof value.category !== "string" || !value.category.trim() || value.category.trim().length > 80) {
    throw new AppError("category is required and must be at most 80 characters", 400);
  }
  if (typeof value.serviceName !== "string" || !value.serviceName.trim() || value.serviceName.trim().length > 150) {
    throw new AppError("serviceName is required and must be at most 150 characters", 400);
  }
  if (!Number.isFinite(value.minPricePKR) || value.minPricePKR < 0 ||
      !Number.isFinite(value.maxPricePKR) || value.maxPricePKR < value.minPricePKR) {
    throw new AppError("Provide valid minimum and maximum service prices", 400);
  }
  if (value.isActive !== false && !isValidDurationMinutes(value.durationMinutes)) {
    throw new AppError("An active service must have durationMinutes as a whole number between 1 and 1440", 400);
  }
  if (value.isActive !== undefined && typeof value.isActive !== "boolean") {
    throw new AppError("isActive must be a boolean", 400);
  }
};

const getVerifiedProviderForUser = async (userId) => {
  const provider = await Provider.findOne({ userId });
  if (!provider) throw new AppError("Provider profile not found", 404);
  if (!provider.verified || provider.verificationStatus !== "Approved") {
    throw new AppError("Your provider account must be approved before publishing services", 403);
  }
  return provider;
};

const listServices = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const category = getStringFilter(req.query, "category", { maxLength: 80 });
  const search = getStringFilter(req.query, "search", { maxLength: 80 });
  const sort = getSort(req.query, ["category", "serviceName", "minPricePKR", "maxPricePKR", "durationMinutes", "createdAt"], { category: 1, serviceName: 1 });
  const filter = { isActive: true };
  if (category) filter.category = category;
  if (search) filter.serviceName = { $regex: escapeRegex(search), $options: "i" };
  const [items, total] = await Promise.all([
    Service.find(filter)
      .populate("providerId", "providerName verified verificationStatus ratingAvg areasServed")
      .skip(skip).limit(limit).sort(sort),
    Service.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Services retrieved", data: { items, total, page, limit } });
});

const listMyServices = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) throw new AppError("Provider profile not found", 404);
  const { page, limit, skip } = getPagination(req.query);
  const filter = { providerId: provider._id };
  if (req.query.isActive !== undefined) {
    if (!["true", "false"].includes(String(req.query.isActive))) throw new AppError("isActive must be true or false", 400);
    filter.isActive = String(req.query.isActive) === "true";
  }
  const [items, total] = await Promise.all([
    Service.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Service.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Your services retrieved", data: { items, total, page, limit } });
});

const createService = asyncHandler(async (req, res) => {
  const input = pickFields(req.body, SERVICE_FIELDS);
  validateServiceInput(input);

  if (req.user.role === "Admin") {
    const service = await Service.create({
      ...input,
      category: input.category.trim(),
      serviceName: input.serviceName.trim()
    });
    return res.status(201).json({ success: true, message: "Service created", data: service });
  }

  const provider = await getVerifiedProviderForUser(req.user._id);
  const session = await mongoose.startSession();
  let service;
  try {
    await session.withTransaction(async () => {
      [service] = await Service.create([{
        ...input,
        providerId: provider._id,
        category: input.category.trim(),
        serviceName: input.serviceName.trim()
      }], { session });
      await Provider.updateOne(
        { _id: provider._id },
        { $addToSet: { serviceIds: service._id } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json({ success: true, message: "Your service was created", data: service });
});

const updateService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) throw new AppError("Invalid service identifier", 400);
  const service = await Service.findById(req.params.serviceId);
  if (!service) throw new AppError("Service not found", 404);

  if (req.user.role === "Provider") {
    const provider = await Provider.findOne({ userId: req.user._id });
    if (!provider || !service.providerId || String(service.providerId) !== String(provider._id)) {
      throw new AppError("You can only update services created by your account", 403);
    }
    if (!provider.verified || provider.verificationStatus !== "Approved") {
      throw new AppError("Your provider account must be approved to manage published services", 403);
    }
  }

  const input = pickFields(req.body, SERVICE_FIELDS);
  if (Object.keys(input).length === 0) throw new AppError("No supported service fields were provided", 400);
  validateServiceInput(input, service.toObject());

  if (input.durationMinutes !== undefined && input.durationMinutes !== service.durationMinutes) {
    const activeBooking = await Booking.exists({
      serviceId: service._id,
      status: { $in: ["Requested", "Accepted", "On the way", "In Progress"] },
      scheduledFor: { $gte: new Date() }
    });
    if (activeBooking) throw new AppError("Service duration cannot be changed while future active bookings exist", 409);
  }

  Object.assign(service, input);
  service.category = service.category.trim();
  service.serviceName = service.serviceName.trim();
  await service.save();
  res.status(200).json({ success: true, message: "Service updated", data: service });
});

const deactivateService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) throw new AppError("Invalid service identifier", 400);
  const filter = { _id: req.params.serviceId };
  if (req.user.role === "Provider") {
    const provider = await Provider.findOne({ userId: req.user._id });
    if (!provider) throw new AppError("Provider profile not found", 404);
    const ownedService = await Service.exists({ _id: req.params.serviceId, providerId: provider._id });
    if (!ownedService) throw new AppError("You can only deactivate services created by your account", 403);
  }
  const service = await Service.findOneAndUpdate(filter, { $set: { isActive: false } }, { new: true });
  if (!service) throw new AppError("Service not found or you do not own it", 404);
  res.status(200).json({ success: true, message: "Service deactivated", data: service });
});

module.exports = { listServices, listMyServices, createService, updateService, deactivateService };
