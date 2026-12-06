const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const controller = require("../controllers/serviceController");

const router = express.Router();

router.get("/", controller.listServices);
router.get("/mine", authenticate, authorizeRoles("Provider"), controller.listMyServices);
router.post("/", authenticate, authorizeRoles("Admin", "Provider"), controller.createService);
router.patch("/:serviceId", authenticate, authorizeRoles("Admin", "Provider"), controller.updateService);
router.delete("/:serviceId", authenticate, authorizeRoles("Admin", "Provider"), controller.deactivateService);

module.exports = router;
