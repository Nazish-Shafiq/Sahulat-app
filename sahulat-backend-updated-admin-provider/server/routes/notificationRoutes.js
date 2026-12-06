const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const controller = require("../controllers/notificationController");

const router = express.Router();

router.use(authenticate);
router.get("/", controller.listNotifications);
router.get("/unread/count", controller.getUnreadCount);
router.patch("/:notificationId/read", controller.markRead);

module.exports = router;
