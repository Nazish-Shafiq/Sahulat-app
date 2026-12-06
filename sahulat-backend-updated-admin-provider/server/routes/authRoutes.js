const express = require("express");
const authController = require("../controllers/authController");
const AppError = require("../utils/AppError");
const { validateBody } = require("../middleware/validate");
const { validateRegistration, validateLogin } = require("../validators/authValidators");

const router = express.Router();

// Customer and Provider accounts are created only by authenticated Admin APIs.
router.post("/register/customer", (req, res, next) => next(new AppError("Public Customer registration is disabled. Contact an Admin.", 403)));
router.post("/register/provider", (req, res, next) => next(new AppError("Public Provider registration is disabled. Contact an Admin.", 403)));
router.post("/register/admin", validateBody(validateRegistration), authController.registerAdmin);
router.post("/login", validateBody(validateLogin), authController.login);

module.exports = router;
