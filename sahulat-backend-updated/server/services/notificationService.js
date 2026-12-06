const Notification = require("../models/Notification");
const { emitToUser } = require("../sockets/socketServer");

const emitNotification = (notification) => {
  if (!notification) return;
  const data =
    typeof notification.toObject === "function"
      ? notification.toObject()
      : notification;
  emitToUser(data.userId, "notification:new", {
    _id: data._id,
    bookingId: data.bookingId,
    title: data.title,
    message: data.message,
    type: data.type,
    isRead: data.isRead,
    createdAt: data.createdAt
  });
};

const createNotification = async (data, session) => {
  const [notification] = await Notification.create([data], session ? { session } : {});
  if (!session) emitNotification(notification);
  return notification;
};

module.exports = { createNotification, emitNotification };
