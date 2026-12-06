const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const upload = require("../middleware/uploadMiddleware");
const controller = require("../controllers/providerController");

const router = express.Router();

router.get("/verified", controller.getVerifiedProviders);
router.get("/me", authenticate, authorizeRoles("Provider"), controller.getMyProfile);
router.patch("/me", authenticate, authorizeRoles("Provider"), controller.updateMyProfile);
router.post("/me/documents", authenticate, authorizeRoles("Provider"), upload.array("documents", 5), controller.uploadDocuments);
router.get("/admin/pending", authenticate, authorizeRoles("Admin"), controller.listPending);
router.patch("/:providerId/verify", authenticate, authorizeRoles("Admin"), controller.verifyProvider);
router.patch("/:providerId/reject", authenticate, authorizeRoles("Admin"), controller.rejectProvider);

module.exports = router;
