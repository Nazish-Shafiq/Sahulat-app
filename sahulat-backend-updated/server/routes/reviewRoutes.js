const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { validateBody } = require("../middleware/validate");
const { validateReview } = require("../validators/reviewValidator");
const controller = require("../controllers/reviewController");

const router = express.Router();

router.get("/provider/:providerId", controller.getProviderReviews);
router.post("/", authenticate, authorizeRoles("Customer"), validateBody(validateReview), controller.createReview);

module.exports = router;
