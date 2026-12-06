const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/serviceController");

const router = express.Router();

router.get("/", controller.listServices);
router.post("/", authenticate, authorizeRoles("Admin"), controller.createService);
router.patch("/:serviceId", authenticate, authorizeRoles("Admin"), controller.updateService);
router.delete("/:serviceId", authenticate, authorizeRoles("Admin"), controller.deactivateService);

module.exports = router;
