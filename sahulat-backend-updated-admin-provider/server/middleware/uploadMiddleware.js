const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const AppError = require("../utils/AppError");

const allowedTypesByExtension = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png"
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, path.join(__dirname, "..", "uploads")),
  filename: (req, file, callback) => {
    const extension = path.extname(path.basename(file.originalname)).toLowerCase();
    callback(null, `${crypto.randomBytes(16).toString("hex")}${extension}`);
  }
});

const fileFilter = (req, file, callback) => {
  const extension = path.extname(path.basename(file.originalname)).toLowerCase();
  if (allowedTypesByExtension[extension] !== file.mimetype) {
    return callback(new AppError("File extension and MIME type must match an allowed PDF, JPG, or PNG", 400));
  }
  callback(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5
  }
});

upload.allowedTypesByExtension = allowedTypesByExtension;

module.exports = upload;
