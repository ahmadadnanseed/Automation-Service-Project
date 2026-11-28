// src/routes/productsRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/products.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  markProductDamaged,
} = require("../controllers/productsController");
const { productImageUpload } = require("../utils/imageStorageService");

// GET    /api/products
// POST   /api/products
// `productImageUpload.single("image")` parses the multipart/form-data body,
// saves the uploaded file (if any) to disk, and attaches it as req.file —
// the rest of the fields land in req.body just like a normal form post.
router.route("/").get(getProducts).post(productImageUpload.single("image"), createProduct);

// PUT    /api/products/:id
// DELETE /api/products/:id
router
  .route("/:id")
  .put(productImageUpload.single("image"), updateProduct)
  .delete(deleteProduct);

// POST /api/products/:id/damage
router.post("/:id/damage", markProductDamaged);

module.exports = router;
