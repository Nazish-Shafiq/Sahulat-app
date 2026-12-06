const asyncHandler = require("../utils/asyncHandler");
const Notification = require("../models/Notification");
const AppError = require("../utils/AppError");
const { getPagination, setPaginationHeaders } = require("../utils/queryParams");

const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 100 });
  const filter = { userId: req.user._id };
  const [notifications, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter)
  ]);
  setPaginationHeaders(res, { page, limit, total });
  res.status(200).json({ success: true, message: "Notifications retrieved", data: notifications });
});

const getUnreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ userId: req.user._id, isRead: false });
  res.status(200).json({ success: true, message: "Unread notification count retrieved", data: { unreadCount: count } });
});

const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, userId: req.user._id },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!notification) throw new AppError("Notification not found", 404);
  res.status(200).json({ success: true, message: "Notification marked as read", data: notification });
});

module.exports = { listNotifications, getUnreadCount, markRead };
