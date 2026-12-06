const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/customerController");

const router = express.Router();

router.use(authenticate, authorizeRoles("Customer"));
router.get("/me", controller.getProfile);
router.patch("/me", controller.updateProfile);

module.exports = router;
