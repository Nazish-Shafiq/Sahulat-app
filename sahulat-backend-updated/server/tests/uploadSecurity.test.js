const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const providerService = require("../services/providerService");
const Provider = require("../models/Provider");
const { cloudinary } = require("../config/cloudinary");

const makeTempDirectory = async (t) => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "sahulat-upload-"));
  t.after(() => fs.promises.rm(directory, { recursive: true, force: true }));
  return directory;
};

const makePngFile = async (directory, name) => {
  const filePath = path.join(directory, name);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await fs.promises.writeFile(filePath, signature);
  return {
    path: filePath,
    originalname: name,
    mimetype: "image/png",
    size: signature.length
  };
};

test("valid PNG content is accepted and a mismatched declared type is rejected", async (t) => {
  const directory = await makeTempDirectory(t);
  const file = await makePngFile(directory, "document.png");
  await providerService.validateDocumentFile(file);

  await assert.rejects(
    providerService.validateDocumentFile({ ...file, mimetype: "application/pdf" }),
    { statusCode: 400 }
  );
});

test("oversized files are rejected before content is read", async (t) => {
  const directory = await makeTempDirectory(t);
  const file = await makePngFile(directory, "large.png");
  await assert.rejects(
    providerService.validateDocumentFile({ ...file, size: 5 * 1024 * 1024 + 1 }),
    { statusCode: 413 }
  );
});

test("partial Cloudinary upload failure destroys orphaned assets and temp files", async (t) => {
  const directory = await makeTempDirectory(t);
  const firstFile = await makePngFile(directory, "first.png");
  const secondFile = await makePngFile(directory, "second.png");
  const originals = {
    findOne: Provider.findOne,
    upload: cloudinary.uploader.upload,
    destroy: cloudinary.uploader.destroy,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET
  };
  const provider = {
    _id: "provider-id",
    documents: [],
    save: async () => {}
  };
  const destroyed = [];
  let uploadCount = 0;
  Provider.findOne = async () => provider;
  cloudinary.uploader.upload = async () => {
    uploadCount += 1;
    if (uploadCount === 2) throw new Error("simulated Cloudinary failure");
    return {
      secure_url: "https://res.cloudinary.com/demo/image/authenticated/upload/document.png",
      public_id: "sahulat/provider-documents/document_1",
      resource_type: "image",
      format: "png",
      bytes: 8
    };
  };
  cloudinary.uploader.destroy = async (publicId, options) => {
    destroyed.push({ publicId, options });
    return { result: "ok" };
  };
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
  t.after(() => {
    Provider.findOne = originals.findOne;
    cloudinary.uploader.upload = originals.upload;
    cloudinary.uploader.destroy = originals.destroy;
    if (originals.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = originals.cloudName;
    if (originals.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = originals.apiKey;
    if (originals.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = originals.apiSecret;
  });

  await assert.rejects(
    providerService.uploadDocuments("provider-user", [firstFile, secondFile]),
    /simulated Cloudinary failure/
  );
  assert.equal(destroyed.length, 1);
  assert.equal(destroyed[0].options.type, "authenticated");
  await assert.rejects(fs.promises.access(firstFile.path), { code: "ENOENT" });
  await assert.rejects(fs.promises.access(secondFile.path), { code: "ENOENT" });
});
