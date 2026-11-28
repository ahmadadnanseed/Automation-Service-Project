// src/middleware/errorHandler.js
// -----------------------------------------------------------------------------
// Two pieces of middleware mounted at the end of the app:
// 1. notFound     -> catches any request that didn't match a route (404).
// 2. errorHandler -> catches anything passed to next(err) or thrown inside
//                     an async route (500, or a custom status if set).
// -----------------------------------------------------------------------------

function notFound(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error("Unhandled error:", err);

  // Multer's own errors (file too large, too many files, ...) are client
  // mistakes, not server failures — surface them as 400s instead of 500s.
  const isMulterError = err.name === "MulterError";
  const statusCode = err.statusCode && err.statusCode >= 400
    ? err.statusCode
    : isMulterError
    ? 400
    : 500;

  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal server error",
  });
}

module.exports = { notFound, errorHandler };