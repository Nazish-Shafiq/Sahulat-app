const AppError = require("../utils/AppError");

const parseAllowedOrigins = () => {
  const configuredOrigins =
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://localhost:5174";
  const origins = configuredOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0 || origins.includes("*")) {
    throw new Error("CORS_ORIGINS must contain explicit origins");
  }
  for (const origin of origins) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGINS contains an invalid origin");
    }
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.origin !== origin
    ) {
      throw new Error("CORS_ORIGINS entries must be exact origins without paths");
    }
  }
  return origins;
};

const allowedOrigins = parseAllowedOrigins();

const originCallback = (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin)) {
    callback(null, true);
    return;
  }
  callback(new AppError("Origin is not allowed", 403));
};

const getCorsOptions = () => ({
  origin: originCallback,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
  exposedHeaders: ["X-Total-Count", "X-Page", "X-Page-Size"],
  credentials: false
});

module.exports = { allowedOrigins, getCorsOptions };
