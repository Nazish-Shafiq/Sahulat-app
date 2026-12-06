const AppError = require("../utils/AppError");

const authorizeRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError("You are not authorized for this action", 403));
    }
    next();
  };

module.exports = authorizeRoles;
