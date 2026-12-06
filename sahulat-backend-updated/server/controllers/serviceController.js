const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const Service = require("../models/Service");
const Booking = require("../models/Booking");
const AppError = require("../utils/AppError");
const { isValidDurationMinutes } = require("../utils/scheduling");
const {
  getPagination,
  getStringFilter,
  getSort,
  escapeRegex
} = require("../utils/queryParams");

const CREATE_SERVICE_FIELDS = ["serviceId", "category", "serviceName", "minPricePKR", "maxPricePKR", "durationMinutes", "isActive"];
const UPDATE_SERVICE_FIELDS = ["category", "serviceName", "minPricePKR", "maxPricePKR", "durationMinutes", "isActive"];
const pickServiceFields = (body, allowedFields) => Object.fromEntries(
  Object.entries(body || {}).filter(([key]) => allowedFields.includes(key))
);

const validateServiceInput = (input, existing = {}) => {
  const value = { ...existing, ...input };
  if (typeof value.category !== "string" || !value.category.trim() || value.category.trim().length > 80) {
    throw new AppError("category is required and must be at most 80 characters", 400);
  }
  if (typeof value.serviceName !== "string" || !value.serviceName.trim() || value.serviceName.trim().length > 150) {
    throw new AppError("serviceName is required and must be at most 150 characters", 400);
  }
  if (!Number.isFinite(value.minPricePKR) || value.minPricePKR < 0 || !Number.isFinite(value.maxPricePKR) || value.maxPricePKR < value.minPricePKR) {
    throw new AppError("Provide valid minimum and maximum service prices", 400);
  }
  if (value.isActive !== false && !isValidDurationMinutes(value.durationMinutes)) {
    throw new AppError("An active service must have durationMinutes as a whole number between 1 and 1440", 400);
  }
  if (value.isActive !== undefined && typeof value.isActive !== "boolean") {
    throw new AppError("isActive must be a boolean", 400);
  }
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
    Service.find(filter).skip(skip).limit(limit).sort(sort),
    Service.countDocuments(filter)
  ]);
  res.status(200).json({ success: true, message: "Services retrieved", data: { items, total, page, limit } });
});

const createService = asyncHandler(async (req, res) => {
  const input = pickServiceFields(req.body, CREATE_SERVICE_FIELDS);
  validateServiceInput(input);
  const service = await Service.create({ ...input, category: input.category.trim(), serviceName: input.serviceName.trim() });
  res.status(201).json({ success: true, message: "Service created", data: service });
});

const updateService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) throw new AppError("Invalid service identifier", 400);
  const service = await Service.findById(req.params.serviceId);
  if (!service) throw new AppError("Service not found", 404);
  const input = pickServiceFields(req.body, UPDATE_SERVICE_FIELDS);
  if (Object.keys(input).length === 0) throw new AppError("No supported service fields were provided", 400);
  const merged = { ...service.toObject(), ...input };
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
  if (merged.category) service.category = merged.category.trim();
  if (merged.serviceName) service.serviceName = merged.serviceName.trim();
  await service.save();
  res.status(200).json({ success: true, message: "Service updated", data: service });
});

const deactivateService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) throw new AppError("Invalid service identifier", 400);
  const service = await Service.findByIdAndUpdate(req.params.serviceId, { $set: { isActive: false } }, { new: true });
  if (!service) throw new AppError("Service not found", 404);
  res.status(200).json({ success: true, message: "Service deactivated", data: service });
});

module.exports = { listServices, createService, updateService, deactivateService };
