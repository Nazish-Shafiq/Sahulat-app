const AppError = require("../utils/AppError");

const validateBody = (validator) => (req, res, next) => {
  const result = validator(req.body || {});
  if (!result.valid) {
    return next(new AppError("Validation failed", 400, result.errors));
  }
  next();
};

const requiredText = (value) =>
  typeof value === "string" && value.trim().length > 0;

const validEmail = (value) =>
  typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const validObjectId = (value) =>
  /^[a-f\d]{24}$/i.test(String(value || ""));

module.exports = {
  validateBody,
  requiredText,
  validEmail,
  validObjectId
};
