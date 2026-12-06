const { requiredText, validEmail } = require("../middleware/validate");

const validateRegistration = (body) => {
  const errors = [];
  if (!requiredText(body.name)) errors.push("Name is required");
  if (!validEmail(body.email)) errors.push("Valid email is required");
  if (
    typeof body.password !== "string" ||
    body.password.length < 8
  ) {
    errors.push("Password must be at least 8 characters");
  }
  return { valid: errors.length === 0, errors };
};

const validateLogin = (body) => {
  const errors = [];
  if (!validEmail(body.email)) errors.push("Valid email is required");
  if (!requiredText(body.password)) errors.push("Password is required");
  return { valid: errors.length === 0, errors };
};

const validateManagedCustomer = (body) => {
  const result = validateRegistration(body);
  const errors = [...result.errors];
  if (body.phone !== undefined &&
      (typeof body.phone !== "string" || !/^[0-9+\-\s]{7,20}$/.test(body.phone))) {
    errors.push("Phone number must contain 7 to 20 valid characters");
  }
  return { valid: errors.length === 0, errors };
};

const validateManagedProvider = (body) => {
  const result = validateRegistration(body);
  const errors = [...result.errors];
  if (!requiredText(body.providerName)) errors.push("Provider name is required");
  if (!requiredText(body.category)) errors.push("Provider category is required");
  if (!Array.isArray(body.areasServed) ||
      body.areasServed.length === 0 ||
      body.areasServed.some((area) => !requiredText(area) || area.length > 100)) {
    errors.push("areasServed must contain at least one valid area");
  }
  if (body.yearsExperience !== undefined &&
      (!Number.isInteger(body.yearsExperience) || body.yearsExperience < 0 || body.yearsExperience > 80)) {
    errors.push("yearsExperience must be a whole number between 0 and 80");
  }
  return { valid: errors.length === 0, errors };
};

module.exports = {
  validateRegistration,
  validateManagedCustomer,
  validateManagedProvider,
  validateLogin
};
