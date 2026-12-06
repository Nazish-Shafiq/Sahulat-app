const asyncHandler = require("../utils/asyncHandler");
const Customer = require("../models/Customer");
const AppError = require("../utils/AppError");

const getProfile = asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({ userId: req.user._id });
  if (!customer) throw new AppError("Customer profile not found", 404);
  res.status(200).json({ success: true, message: "Customer profile retrieved", data: customer });
});

const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ["phone", "gender", "area", "city", "preferredLanguage"];
  const update = {};
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) update[key] = req.body[key];
  });
  const customer = await Customer.findOneAndUpdate(
    { userId: req.user._id },
    { $set: update },
    { new: true, runValidators: true }
  );
  if (!customer) throw new AppError("Customer profile not found", 404);
  res.status(200).json({ success: true, message: "Customer profile updated", data: customer });
});

module.exports = { getProfile, updateProfile };
