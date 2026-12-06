const { requiredText, validObjectId } = require("../middleware/validate");

const validateCreateBooking = (body) => {
  const errors = [];
  if (!validObjectId(body.availabilityId)) errors.push("Valid availabilityId is required");
  if (!validObjectId(body.providerId)) errors.push("Valid providerId is required");
  if (!validObjectId(body.serviceId)) errors.push("Valid serviceId is required");
  if (!requiredText(body.area)) errors.push("Area is required");
  if (!body.scheduledFor || Number.isNaN(new Date(body.scheduledFor).getTime())) {
    errors.push("Valid scheduledFor date is required");
  }
  if (
    body.confirmedPricePKR === undefined &&
    body.quotedPricePKR === undefined
  ) {
    errors.push("A price is required");
  }
  if (
    body.confirmedPricePKR !== undefined &&
    (!Number.isFinite(Number(body.confirmedPricePKR)) || Number(body.confirmedPricePKR) < 0)
  ) {
    errors.push("confirmedPricePKR must be a non-negative number");
  }
  if (
    body.quotedPricePKR !== undefined &&
    (!Number.isFinite(Number(body.quotedPricePKR)) || Number(body.quotedPricePKR) < 0)
  ) {
    errors.push("quotedPricePKR must be a non-negative number");
  }
  return { valid: errors.length === 0, errors };
};

const validateStatus = (body) => {
  const errors = [];
  if (!requiredText(body.status)) errors.push("Status is required");
  if (body.note && String(body.note).length > 500) {
    errors.push("Status note cannot exceed 500 characters");
  }
  return { valid: errors.length === 0, errors };
};

module.exports = { validateCreateBooking, validateStatus };
