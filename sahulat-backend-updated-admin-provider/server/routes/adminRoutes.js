const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { validateBody } = require("../middleware/validate");
const controller = require("../controllers/adminController");
const walletController = require("../controllers/walletController");
const { validateWalletCredit } = require("../validators/walletValidators");
const {
  validateManagedCustomer,
  validateManagedProvider
} = require("../validators/authValidators");

const router = express.Router();

router.use(authenticate, authorizeRoles("Admin"));
router.post(
  "/customers/:customerId/wallet/credits",
  validateBody(validateWalletCredit),
  walletController.creditCustomerWallet
);
router.post("/users/customers", validateBody(validateManagedCustomer), controller.createCustomerAccount);
router.post("/users/providers", validateBody(validateManagedProvider), controller.createProviderAccount);
router.get("/users", controller.listUsers);
router.get("/dashboard", controller.getDashboard);
router.get("/providers", controller.searchProviders);
router.get("/bookings", controller.searchBookings);

module.exports = router;
