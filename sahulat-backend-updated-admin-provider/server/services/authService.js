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


// Admin-managed account creation. Unlike public registration, this does not
// issue a session token to the newly created account.
const createManagedUser = async (body, role) => {
  if (!["Customer", "Provider"].includes(role)) {
    throw new AppError("Only Customer and Provider accounts can be created here", 400);
  }

  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  if (!name || name.length > 100) throw new AppError("Name is required and must be at most 100 characters", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("A valid email address is required", 400);
  if (typeof body.password !== "string" || body.password.length < 8) throw new AppError("Password must contain at least 8 characters", 400);

  if (role === "Customer" && body.phone !== undefined &&
      (typeof body.phone !== "string" || !/^[0-9+\-\s]{7,20}$/.test(body.phone))) {
    throw new AppError("Phone number must contain 7 to 20 valid characters", 400);
  }
  if (role === "Provider") {
    if (typeof body.providerName !== "string" ||
        !body.providerName.trim() ||
        body.providerName.trim().length > 150) {
      throw new AppError("Provider name must contain 1 to 150 characters", 400);
    }
    if (typeof body.category !== "string" || !body.category.trim() || body.category.length > 80) {
      throw new AppError("Provider category is required and must be at most 80 characters", 400);
    }
    if (!Array.isArray(body.areasServed) ||
        body.areasServed.length === 0 ||
        body.areasServed.some((area) => typeof area !== "string" || !area.trim() || area.length > 100)) {
      throw new AppError("areasServed must contain at least one valid area", 400);
    }
    if (body.yearsExperience !== undefined &&
        (!Number.isInteger(body.yearsExperience) || body.yearsExperience < 0 || body.yearsExperience > 80)) {
      throw new AppError("yearsExperience must be a whole number between 0 and 80", 400);
    }
    if (body.areasServed !== undefined &&
        (!Array.isArray(body.areasServed) || body.areasServed.some((area) => typeof area !== "string" || !area.trim() || area.length > 100))) {
      throw new AppError("areasServed must be an array of valid area names", 400);
    }
    if (body.minPrice !== undefined && (!Number.isFinite(body.minPrice) || body.minPrice < 0)) {
      throw new AppError("minPrice must be a non-negative number", 400);
    }
    if (body.maxPrice !== undefined && (!Number.isFinite(body.maxPrice) || body.maxPrice < 0 ||
        (body.minPrice !== undefined && body.maxPrice < body.minPrice))) {
      throw new AppError("maxPrice must be a non-negative number not lower than minPrice", 400);
    }
  }

  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const existing = await User.findOne({ email }).session(session);
      if (existing) throw new AppError("Email is already registered", 409);

      const [user] = await User.create([{
        name,
        email,
        password: body.password,
        role
      }], { session });

      let profile;
      if (role === "Customer") {
        [profile] = await Customer.create([{
          userId: user._id,
          phone: body.phone,
          gender: body.gender,
          area: body.area,
          city: body.city,
          preferredLanguage: body.preferredLanguage,
          signupDate: new Date()
        }], { session });

        await Wallet.create([{
          customerId: profile._id,
          balancePKR: 0,
          currency: "PKR"
        }], { session });
      } else {
        [profile] = await Provider.create([{
          userId: user._id,
          providerName: body.providerName || name,
          category: body.category,
          areasServed: Array.isArray(body.areasServed) ? body.areasServed : [],
          yearsExperience: Number.isInteger(body.yearsExperience) ? body.yearsExperience : 0,
          minPrice: body.minPrice,
          maxPrice: body.maxPrice,
          verified: false,
          verificationStatus: "Pending",
          serviceIds: [],
          documents: []
        }], { session });
      }

      created = { user, profile };
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError("Email or profile is already registered", 409);
    throw error;
  } finally {
    await session.endSession();
  }

  return created;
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

module.exports = { registerUser, createManagedUser, login };
