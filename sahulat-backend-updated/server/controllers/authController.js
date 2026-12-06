const asyncHandler = require("../utils/asyncHandler");
const authService = require("../services/authService");

const registrationResponse = (res, user, token, statusCode = 201) =>
  res.status(statusCode).json({
    success: true,
    message: "Registration completed successfully",
    data: { user, token }
  });

const registerCustomer = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body, "Customer", req.body);
  registrationResponse(res, result.user, result.token);
});

const registerProvider = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body, "Provider", req.body);
  registrationResponse(res, result.user, result.token);
});

const registerAdmin = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body, "Admin");
  registrationResponse(res, result.user, result.token);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  res.status(200).json({
    success: true,
    message: "Login successful",
    data: { user: result.user, token: result.token }
  });
});

module.exports = { registerCustomer, registerProvider, registerAdmin, login };
