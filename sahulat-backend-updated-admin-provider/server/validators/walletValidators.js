const { requiredText } = require("../middleware/validate");

const validateWalletCredit = (body) => {
  const errors = [];
  const amount = Number(body.amountPKR);
  if (
    body.amountPKR === undefined ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(Math.round(amount * 100))
  ) {
    errors.push("amountPKR must be a positive amount with up to two decimals");
  }
  if (!requiredText(body.reason) || body.reason.trim().length > 500) {
    errors.push("A reason of 1 to 500 characters is required");
  }
  return { valid: errors.length === 0, errors };
};

module.exports = { validateWalletCredit };
