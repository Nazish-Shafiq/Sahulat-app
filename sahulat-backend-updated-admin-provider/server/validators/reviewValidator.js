const { requiredText, validObjectId } = require("../middleware/validate");

const validateReview = (body) => {
  const errors = [];
  if (!validObjectId(body.bookingId)) errors.push("Valid bookingId is required");
  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    errors.push("Rating must be a whole number from 1 to 5");
  }
  if (body.comment && String(body.comment).length > 1000) {
    errors.push("Comment cannot exceed 1000 characters");
  }
  return { valid: errors.length === 0, errors };
};

module.exports = { validateReview };
