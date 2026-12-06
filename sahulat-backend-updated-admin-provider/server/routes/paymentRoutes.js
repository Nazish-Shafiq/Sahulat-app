const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/paymentController");

const router = express.Router();

router.use(authenticate, authorizeRoles("Customer"));
router.post("/bookings/:bookingId", controller.payBooking);
router.get("/:paymentId/verify", controller.verifyPayment);

module.exports = router;
