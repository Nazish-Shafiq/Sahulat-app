const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/availabilityController");

const router = express.Router();

router.get("/provider/:providerId", controller.listAvailability);
router.post("/", authenticate, authorizeRoles("Provider"), controller.createAvailability);

module.exports = router;
