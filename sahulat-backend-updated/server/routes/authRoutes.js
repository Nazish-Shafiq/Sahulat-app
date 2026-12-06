const express = require("express");
const authController = require("../controllers/authController");
const { validateBody } = require("../middleware/validate");
const { validateRegistration, validateLogin } = require("../validators/authValidators");

const router = express.Router();

router.post("/register/customer", validateBody(validateRegistration), authController.registerCustomer);
router.post("/register/provider", validateBody(validateRegistration), authController.registerProvider);
router.post("/register/admin", validateBody(validateRegistration), authController.registerAdmin);
router.post("/login", validateBody(validateLogin), authController.login);

module.exports = router;
