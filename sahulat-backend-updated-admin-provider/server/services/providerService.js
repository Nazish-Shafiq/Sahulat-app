const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Provider = require("../models/Provider");
const AppError = require("../utils/AppError");
const { cloudinary } = require("../config/cloudinary");

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const documentTypes = {
  ".pdf": {
    mimeType: "application/pdf",
    resourceType: "raw",
    signature: (buffer, bytesRead) =>
      bytesRead >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  },
  ".jpg": {
    mimeType: "image/jpeg",
    resourceType: "image",
    signature: (buffer, bytesRead) =>
      bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  },
  ".jpeg": {
    mimeType: "image/jpeg",
    resourceType: "image",
    signature: (buffer, bytesRead) =>
      bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  },
  ".png": {
    mimeType: "image/png",
    resourceType: "image",
    signature: (buffer, bytesRead) =>
      bytesRead >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  }
};

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

const validateDocumentFile = async (file) => {
  const extension = path.extname(path.basename(file.originalname || "")).toLowerCase();
  const definition = documentTypes[extension];
  if (!definition || file.mimetype !== definition.mimeType) {
    throw new AppError("File extension and MIME type must match an allowed PDF, JPG, or PNG", 400);
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) {
    throw new AppError("Document must be between 1 byte and 5 MB", 413);
  }

  const handle = await fs.promises.open(file.path, "r");
  let buffer;
  let bytesRead;
  try {
    buffer = Buffer.alloc(8);
    ({ bytesRead } = await handle.read(buffer, 0, buffer.length, 0));
  } finally {
    await handle.close();
  }
  if (!definition.signature(buffer, bytesRead)) {
    throw new AppError("File content does not match its declared type", 400);
  }
  return definition;
};

const removeTemporaryFiles = async (files) => {
  const errors = [];
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") errors.push(error);
      }
    })
  );
  if (errors.length > 0) {
    throw new AggregateError(errors, "Failed to clean temporary provider documents");
  }
};

const toPublicProvider = (provider) => ({
  _id: provider._id,
  providerName: provider.providerName,
  serviceIds: provider.serviceIds,
  category: provider.category,
  areasServed: provider.areasServed,
  ratingAvg: provider.ratingAvg,
  yearsExperience: provider.yearsExperience,
  verified: provider.verified,
  verificationStatus: provider.verificationStatus,
  minPrice: provider.minPrice,
  maxPrice: provider.maxPrice,
  user: provider.userId
    ? { _id: provider.userId._id, name: provider.userId.name }
    : undefined
});

const toPrivateProvider = (provider) => {
  const data = typeof provider.toObject === "function" ? provider.toObject() : { ...provider };
  data.documents = (data.documents || []).map((document) => {
    const storedDocument =
      typeof document.toObject === "function" ? document.toObject() : { ...document };
    if (!storedDocument.url?.includes("/authenticated/")) return storedDocument;
    if (!isCloudinaryConfigured()) {
      throw new AppError("Cloudinary is required to access private documents", 503);
    }
    return {
      ...storedDocument,
      url: cloudinary.utils.private_download_url(
        storedDocument.publicId,
        storedDocument.format,
        {
          resource_type: storedDocument.resourceType,
          type: "authenticated",
          expires_at: Math.floor(Date.now() / 1000) + 300,
          secure: true
        }
      )
    };
  });
  return data;
};

const getMyProvider = async (userId) => {
  const provider = await Provider.findOne({ userId });
  if (!provider) throw new AppError("Provider profile not found", 404);
  return provider;
};

const uploadDocuments = async (userId, files) => {
  if (!files || files.length === 0) {
    throw new AppError("At least one document is required", 400);
  }
  const uploadedDocuments = [];
  let provider;
  let saveAttempted = false;
  let savedProvider;
  let operationError;

  try {
    if (!isCloudinaryConfigured()) throw new AppError("Cloudinary is not configured", 503);
    provider = await getMyProvider(userId);

    for (const file of files) {
      const definition = await validateDocumentFile(file);
      const result = await cloudinary.uploader.upload(file.path, {
        folder: "sahulat/provider-documents",
        resource_type: definition.resourceType,
        type: "authenticated",
        public_id: `document_${crypto.randomBytes(16).toString("hex")}`,
        overwrite: false
      });
      uploadedDocuments.push({
        name: file.originalname,
        url: result.secure_url,
        publicId: result.public_id,
        resourceType: result.resource_type,
        format: result.format,
        bytes: result.bytes
      });
    }

    provider.documents.push(...uploadedDocuments);
    provider.verificationStatus = "Pending";
    provider.verified = false;
    saveAttempted = true;
    await provider.save();
    savedProvider = provider;
  } catch (error) {
    operationError = error;
    let referencedPublicIds = new Set();
    const cleanupErrors = [];

    if (saveAttempted && provider && uploadedDocuments.length > 0) {
      try {
        const saved = await Provider.findOne({
          _id: provider._id,
          "documents.publicId": { $in: uploadedDocuments.map((document) => document.publicId) }
        }).select("documents.publicId");
        referencedPublicIds = new Set(
          (saved?.documents || []).map((document) => document.publicId)
        );
      } catch (verificationError) {
        cleanupErrors.push(verificationError);
      }
    }

    for (const document of uploadedDocuments) {
      if (referencedPublicIds.has(document.publicId)) continue;
      if (saveAttempted && cleanupErrors.length > 0) break;
      try {
        await cloudinary.uploader.destroy(document.publicId, {
          resource_type: document.resourceType,
          type: "authenticated",
          invalidate: true
        });
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    if (cleanupErrors.length > 0) {
      operationError = new AggregateError(
        [error, ...cleanupErrors],
        "Document upload failed and cleanup was incomplete"
      );
    }
  }

  let fileCleanupError;
  try {
    await removeTemporaryFiles(files);
  } catch (error) {
    fileCleanupError = error;
  }

  if (operationError && fileCleanupError) {
    throw new AggregateError(
      [operationError, fileCleanupError],
      "Document upload failed and temporary-file cleanup was incomplete"
    );
  }
  if (operationError) throw operationError;
  if (fileCleanupError) throw fileCleanupError;
  return savedProvider;
};

const setVerification = async (providerId, status, note) => {
  const provider = await Provider.findById(providerId);
  if (!provider) throw new AppError("Provider not found", 404);
  if (!["Approved", "Rejected"].includes(status)) {
    throw new AppError("Verification status must be Approved or Rejected", 400);
  }
  provider.verificationStatus = status;
  provider.verified = status === "Approved";
  await provider.save();
  return provider;
};

module.exports = {
  getMyProvider,
  uploadDocuments,
  setVerification,
  toPublicProvider,
  toPrivateProvider,
  validateDocumentFile
};
