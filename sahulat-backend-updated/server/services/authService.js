const mongoose = require("mongoose");
const User = require("../models/User");
const Customer = require("../models/Customer");
const Provider = require("../models/Provider");
const Wallet = require("../models/Wallet");
const AppError = require("../utils/AppError");
const { signToken } = require("../utils/token");

const registerUser = async (body, role, extraProfile = {}) => {
  if (role === "Admin") {
    if (!process.env.ADMIN_INVITE_CODE || body.inviteCode !== process.env.ADMIN_INVITE_CODE) {
      throw new AppError("Invalid admin invite code", 403);
    }
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const existing = await User.findOne({ email: body.email.toLowerCase() }).session(session);
    if (existing) {
      throw new AppError("Email is already registered", 409);
    }

    const [user] = await User.create(
      [{ name: body.name.trim(), email: body.email.toLowerCase().trim(), password: body.password, role }],
      { session }
    );

    if (role === "Customer") {
      const [customer] = await Customer.create(
        [{
          userId: user._id,
          phone: extraProfile.phone,
          gender: extraProfile.gender,
          area: extraProfile.area,
          city: extraProfile.city,
          preferredLanguage: extraProfile.preferredLanguage,
          signupDate: new Date()
        }],
        { session }
      );
      await Wallet.create([{ customerId: customer._id, balancePKR: 0, currency: "PKR" }], { session });
    }

    if (role === "Provider") {
      await Provider.create(
        [{
          userId: user._id,
          providerName: extraProfile.providerName || body.name,
          category: extraProfile.category,
          areasServed: extraProfile.areasServed || [],
          yearsExperience: extraProfile.yearsExperience || 0,
          minPrice: extraProfile.minPrice,
          maxPrice: extraProfile.maxPrice
        }],
        { session }
      );
    }

    await session.commitTransaction();
    return { user, token: signToken(user) };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
};

const login = async (body) => {
  const user = await User.findOne({ email: body.email.toLowerCase().trim() }).select("+password");
  if (!user || !(await user.comparePassword(body.password))) {
    throw new AppError("Invalid email or password", 401);
  }
  if (!user.isActive) {
    throw new AppError("User account is unavailable", 401);
  }
  return { user, token: signToken(user) };
};

module.exports = { registerUser, login };
