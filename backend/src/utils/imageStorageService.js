// src/utils/imageStorageService.js
// -----------------------------------------------------------------------------
// Single seam between the product routes and wherever image *bytes* actually
// live. Routes/controllers never touch the filesystem (or S3/R2) directly —
// they call saveProductImage()/deleteProductImage() and store the returned
// public URL string in `products.image_url`. Swapping the local disk for an
// object storage provider in production means adding a provider branch here
// (e.g. STORAGE_PROVIDER=s3, backed by @aws-sdk/client-s3) and nothing else
// in the codebase has to change.
// -----------------------------------------------------------------------------

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");

const STORAGE_PROVIDER = process.env.STORAGE_PROVIDER || "local";

if (STORAGE_PROVIDER !== "local") {
  // Fail fast and loud rather than silently falling back to disk storage —
  // add the real provider implementation below before enabling this.
  throw new Error(
    `Unsupported STORAGE_PROVIDER "${STORAGE_PROVIDER}". Only "local" is implemented; ` +
      `add an S3/R2 branch in imageStorageService.js before setting this env var.`
  );
}

// Public prefix the files are served under (see express.static in app.js).
// Kept relative (no host) so the same DB row works behind any domain,
// ngrok tunnel, or CDN — the frontend resolves it against its own API base URL.
const PUBLIC_URL_PREFIX = process.env.PRODUCT_IMAGE_PUBLIC_PREFIX || "/uploads/products";

const UPLOAD_ROOT = path.join(__dirname, "..", "..", "public", "uploads", "products");
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const diskStorage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, UPLOAD_ROOT);
  },
  filename(req, file, cb) {
    // timestamp-uniqueid.ext — sortable by upload time, collision-proof,
    // and never trusts the client-supplied original filename.
    const uniqueId = crypto.randomBytes(8).toString("hex");
    const ext = (path.extname(file.originalname) || ".jpg").toLowerCase();
    cb(null, `${Date.now()}-${uniqueId}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error("Only JPEG, PNG, WEBP, or GIF images are allowed.");
    err.statusCode = 400;
    return cb(err);
  }
  cb(null, true);
}

// Route middleware: `productImageUpload.single("image")`. On success it
// attaches the saved file's metadata to `req.file`.
const productImageUpload = multer({
  storage: diskStorage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

// Builds the public-facing path stored in `products.image_url` from a
// multer file object.
function buildPublicUrl(file) {
  return `${PUBLIC_URL_PREFIX}/${file.filename}`;
}

// Deletes a previously stored image given its public URL, e.g. when a
// product's photo is replaced or removed. No-ops for anything that isn't one
// of our own local upload paths (external URLs, already-missing files, null),
// so callers can call this unconditionally without checking first.
function deleteProductImage(publicUrl) {
  if (!publicUrl || !publicUrl.startsWith(`${PUBLIC_URL_PREFIX}/`)) return;

  const filename = path.basename(publicUrl);
  const filePath = path.join(UPLOAD_ROOT, filename);

  fs.unlink(filePath, (err) => {
    if (err && err.code !== "ENOENT") {
      console.error("Failed to delete product image:", filePath, err.message);
    }
  });
}

module.exports = {
  productImageUpload,
  buildPublicUrl,
  deleteProductImage,
};
