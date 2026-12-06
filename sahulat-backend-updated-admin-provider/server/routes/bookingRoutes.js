const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { validateBody } = require("../middleware/validate");
const { validateCreateBooking, validateStatus } = require("../validators/bookingValidators");
const controller = require("../controllers/bookingController");

const router = express.Router();

router.get("/track/:trackingNumber", controller.trackBooking);
router.post("/", authenticate, authorizeRoles("Customer"), validateBody(validateCreateBooking), controller.createBooking);
router.get("/customer/me", authenticate, authorizeRoles("Customer"), controller.getCustomerBookings);
router.get("/provider/me", authenticate, authorizeRoles("Provider"), controller.getProviderBookings);
router.get("/:bookingId", authenticate, controller.getBooking);
router.patch("/:bookingId/accept", authenticate, authorizeRoles("Provider"), controller.acceptBooking);
router.patch("/:bookingId/status", authenticate, authorizeRoles("Provider", "Admin"), validateBody(validateStatus), controller.updateStatus);
router.patch("/:bookingId/cancel", authenticate, authorizeRoles("Customer", "Provider", "Admin"), controller.cancelBooking);
router.get("/:bookingId/history", authenticate, controller.getHistory);

module.exports = router;
