const { rateLimit } = require("express-rate-limit");

const createLimiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({
        success: false,
        message: "Too many requests. Please try again later.",
        errors: []
      })
  });

module.exports = {
  apiRateLimiter: createLimiter(300),
  authRateLimiter: createLimiter(10)
};
