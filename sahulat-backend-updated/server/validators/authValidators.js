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

module.exports = { validateRegistration, validateLogin };
