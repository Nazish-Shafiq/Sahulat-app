const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { validateBody } = require("../middleware/validate");
const controller = require("../controllers/adminController");
const walletController = require("../controllers/walletController");
const { validateWalletCredit } = require("../validators/walletValidators");

const router = express.Router();

router.use(authenticate, authorizeRoles("Admin"));
router.post(
  "/customers/:customerId/wallet/credits",
  validateBody(validateWalletCredit),
  walletController.creditCustomerWallet
);
router.get("/dashboard", controller.getDashboard);
router.get("/providers", controller.searchProviders);
router.get("/bookings", controller.searchBookings);

module.exports = router;
