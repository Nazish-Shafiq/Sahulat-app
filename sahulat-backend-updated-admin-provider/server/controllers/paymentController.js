const asyncHandler = require("../utils/asyncHandler");
const paymentService = require("../services/paymentService");

const payBooking = asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers["idempotency-key"] || req.body.idempotencyKey;
  const payment = await paymentService.payBooking(req.user._id, req.params.bookingId, idempotencyKey);
  res.status(200).json({ success: true, message: "Payment completed", data: payment });
});

const verifyPayment = asyncHandler(async (req, res) => {
  const payment = await paymentService.verifyPayment(req.user._id, req.params.paymentId);
  res.status(200).json({ success: true, message: "Payment verified", data: payment });
});

module.exports = { payBooking, verifyPayment };
