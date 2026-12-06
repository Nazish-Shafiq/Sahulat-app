const jwt = require("jsonwebtoken");
const AppError = require("../utils/AppError");
const User = require("../models/User");

let ioInstance = null;

const initializeSockets = (io) => {
  ioInstance = io;
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) return next(new Error("Unavailable user"));
      socket.user = user;
      next();
    } catch (error) {
      next(new Error("Invalid authentication token"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.user._id}`);
    if (socket.user.role === "Provider") socket.join(`provider:${socket.user._id}`);
    if (socket.user.role === "Customer") socket.join(`customer:${socket.user._id}`);
  });
};

const emitToUser = (userId, event, payload) => {
  if (ioInstance) ioInstance.to(`user:${userId}`).emit(event, payload);
};

module.exports = { initializeSockets, emitToUser };
