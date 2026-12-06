const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/walletController");

const router = express.Router();

router.use(authenticate, authorizeRoles("Customer"));
router.get("/balance", controller.getBalance);
router.get("/transactions", controller.getTransactions);

module.exports = router;
