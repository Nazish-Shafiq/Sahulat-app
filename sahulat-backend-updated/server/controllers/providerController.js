const asyncHandler = require("../utils/asyncHandler");
const Provider = require("../models/Provider");
const providerService = require("../services/providerService");
const AppError = require("../utils/AppError");
const { getPagination, getStringFilter, getSort } = require("../utils/queryParams");

const getVerifiedProviders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const category = getStringFilter(req.query, "category", { maxLength: 80 });
  const area = getStringFilter(req.query, "area", { maxLength: 100 });
  const sort = getSort(
    req.query,
    ["ratingAvg", "yearsExperience", "createdAt", "providerName"],
    { ratingAvg: -1 }
  );
  const filter = { verified: true, verificationStatus: "Approved" };
  if (category) filter.category = category;
  if (area) filter.areasServed = area;
  const [items, total] = await Promise.all([
    Provider.find(filter)
      .select("providerName serviceIds category areasServed ratingAvg yearsExperience verified verificationStatus minPrice maxPrice userId")
      .populate("userId", "name")
      .skip(skip)
      .limit(limit)
      .sort(sort),
    Provider.countDocuments(filter)
  ]);
  res.status(200).json({
    success: true,
    message: "Verified providers retrieved",
    data: {
      items: items.map(providerService.toPublicProvider),
      total,
      page,
      limit
    }
  });
});

const getMyProfile = asyncHandler(async (req, res) => {
  const provider = await providerService.getMyProvider(req.user._id);
  res.status(200).json({
    success: true,
    message: "Provider profile retrieved",
    data: providerService.toPrivateProvider(provider)
  });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const provider = await providerService.getMyProvider(req.user._id);
  const allowed = ["providerName", "category", "areasServed", "yearsExperience", "minPrice", "maxPrice", "serviceIds"];
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) provider[key] = req.body[key];
  });
  await provider.save();
  res.status(200).json({
    success: true,
    message: "Provider profile updated",
    data: providerService.toPrivateProvider(provider)
  });
});

const uploadDocuments = asyncHandler(async (req, res) => {
  const provider = await providerService.uploadDocuments(req.user._id, req.files);
  res.status(200).json({
    success: true,
    message: "Documents uploaded",
    data: providerService.toPrivateProvider(provider)
  });
});

const listPending = asyncHandler(async (req, res) => {
  const providers = await Provider.find({ verificationStatus: "Pending" }).populate("userId", "name email");
  res.status(200).json({
    success: true,
    message: "Pending provider applications retrieved",
    data: providers.map(providerService.toPrivateProvider)
  });
});

const verifyProvider = asyncHandler(async (req, res) => {
  const provider = await providerService.setVerification(req.params.providerId, "Approved");
  res.status(200).json({
    success: true,
    message: "Provider approved",
    data: providerService.toPrivateProvider(provider)
  });
});

const rejectProvider = asyncHandler(async (req, res) => {
  const provider = await providerService.setVerification(req.params.providerId, "Rejected", req.body.note);
  res.status(200).json({
    success: true,
    message: "Provider rejected",
    data: providerService.toPrivateProvider(provider)
  });
});

module.exports = { getVerifiedProviders, getMyProfile, updateMyProfile, uploadDocuments, listPending, verifyProvider, rejectProvider };
