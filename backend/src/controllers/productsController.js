// src/controllers/productsController.js
// -----------------------------------------------------------------------------
// CRUD for the "products" table, backing the Inventory Management page.
// -----------------------------------------------------------------------------

const QRCode = require("qrcode");
const { pool } = require("../config/db");
const { buildPublicUrl, deleteProductImage } = require("../utils/imageStorageService");

const VALID_CONDITIONS = ["New", "Used"];

function validateProductBody(body) {
  const { name, cost_price, sale_price, item_condition } = body;

  if (!name || !String(name).trim()) {
    return "Product name is required.";
  }
  if (cost_price === undefined || cost_price === null || isNaN(Number(cost_price)) || Number(cost_price) < 0) {
    return "A valid, non-negative cost price is required.";
  }
  if (sale_price === undefined || sale_price === null || isNaN(Number(sale_price)) || Number(sale_price) < 0) {
    return "A valid, non-negative sale price is required.";
  }
  if (item_condition && !VALID_CONDITIONS.includes(item_condition)) {
    return `Condition must be one of: ${VALID_CONDITIONS.join(", ")}.`;
  }
  return null;
}

// Encodes the SKU as a scannable QR data URL (PNG). Returns null when there's
// no SKU to encode yet — the product card falls back to a "no QR" state.
async function generateQrCodeData(skuCode) {
  if (!skuCode) return null;
  try {
    return await QRCode.toDataURL(skuCode, { width: 240, margin: 1 });
  } catch (error) {
    console.error("Error generating QR code for SKU", skuCode, error);
    return null;
  }
}

// GET /api/products
async function getProducts(req, res) {
  try {
    const [rows] = await pool.query("SELECT * FROM products ORDER BY created_at DESC");
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    console.error("Error fetching products:", error);
    return res.status(500).json({ success: false, message: "Failed to load products." });
  }
}

// POST /api/products
// Image arrives as a multipart file (see productImageUpload middleware on
// the route) — req.file is set when one was uploaded, never req.body.image_url.
async function createProduct(req, res) {
  const validationError = validateProductBody(req.body);
  if (validationError) {
    if (req.file) deleteProductImage(buildPublicUrl(req.file));
    return res.status(400).json({ success: false, message: validationError });
  }

  const {
    sku_code,
    name,
    category,
    item_condition,
    car_model,
    cost_price,
    sale_price,
    stock_quantity,
    min_stock_level,
  } = req.body;

  const trimmedSku = sku_code ? String(sku_code).trim() : null;
  const qrCodeData = await generateQrCodeData(trimmedSku);
  const imageUrl = req.file ? buildPublicUrl(req.file) : null;

  try {
    const [result] = await pool.query(
      `INSERT INTO products
         (sku_code, name, category, item_condition, car_model, cost_price, sale_price, stock_quantity, min_stock_level, qr_code_data, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trimmedSku,
        String(name).trim(),
        category || null,
        item_condition || "New",
        car_model ? String(car_model).trim() : null,
        cost_price,
        sale_price,
        stock_quantity ?? 0,
        min_stock_level ?? 5,
        qrCodeData,
        imageUrl,
      ]
    );

    const [rows] = await pool.query("SELECT * FROM products WHERE id = ?", [result.insertId]);
    return res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    if (req.file) deleteProductImage(imageUrl);
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "A product with that SKU code already exists." });
    }
    console.error("Error creating product:", error);
    return res.status(500).json({ success: false, message: "Failed to create product." });
  }
}

// PUT /api/products/:id
// Image update contract (mirrors the Inventory form's 3 states):
//   - a new file uploaded  -> req.file is set: replace, delete the old file
//   - "remove image" clicked, no new file -> req.body.remove_image === "true": clear it
//   - neither -> keep whatever image_url the product already has
async function updateProduct(req, res) {
  const { id } = req.params;

  const validationError = validateProductBody(req.body);
  if (validationError) {
    if (req.file) deleteProductImage(buildPublicUrl(req.file));
    return res.status(400).json({ success: false, message: validationError });
  }

  const {
    sku_code,
    name,
    category,
    item_condition,
    car_model,
    cost_price,
    sale_price,
    stock_quantity,
    min_stock_level,
    remove_image,
  } = req.body;

  try {
    const [existingRows] = await pool.query("SELECT image_url FROM products WHERE id = ?", [id]);
    if (existingRows.length === 0) {
      if (req.file) deleteProductImage(buildPublicUrl(req.file));
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    const previousImageUrl = existingRows[0].image_url;
    let imageUrl = previousImageUrl;
    if (req.file) {
      imageUrl = buildPublicUrl(req.file);
      deleteProductImage(previousImageUrl);
    } else if (remove_image === "true") {
      imageUrl = null;
      deleteProductImage(previousImageUrl);
    }

    const trimmedSku = sku_code ? String(sku_code).trim() : null;
    // Regenerated on every save so the QR always matches the current SKU,
    // including when a SKU is edited after the product was first created.
    const qrCodeData = await generateQrCodeData(trimmedSku);

    const [result] = await pool.query(
      `UPDATE products
       SET sku_code = ?, name = ?, category = ?, item_condition = ?, car_model = ?,
           cost_price = ?, sale_price = ?, stock_quantity = ?, min_stock_level = ?, qr_code_data = ?,
           image_url = ?
       WHERE id = ?`,
      [
        trimmedSku,
        String(name).trim(),
        category || null,
        item_condition || "New",
        car_model ? String(car_model).trim() : null,
        cost_price,
        sale_price,
        stock_quantity ?? 0,
        min_stock_level ?? 5,
        qrCodeData,
        imageUrl,
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    const [rows] = await pool.query("SELECT * FROM products WHERE id = ?", [id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "A product with that SKU code already exists." });
    }
    console.error("Error updating product:", error);
    return res.status(500).json({ success: false, message: "Failed to update product." });
  }
}

// DELETE /api/products/:id
async function deleteProduct(req, res) {
  const { id } = req.params;

  try {
    const [existingRows] = await pool.query("SELECT image_url FROM products WHERE id = ?", [id]);
    const [result] = await pool.query("DELETE FROM products WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    if (existingRows.length > 0) {
      deleteProductImage(existingRows[0].image_url);
    }

    return res.status(200).json({ success: true, message: "Product deleted." });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({
        success: false,
        message: "This product can't be deleted because it has recorded sales.",
      });
    }
    console.error("Error deleting product:", error);
    return res.status(500).json({ success: false, message: "Failed to delete product." });
  }
}

// POST /api/products/:id/damage  { qty_damaged, note? } — permanently writes
// off damaged/wasted stock unrelated to any sale (e.g. a warehouse accident).
// Deducts stock_quantity and logs the entry to product_damages.
async function markProductDamaged(req, res) {
  const { id } = req.params;
  const { qty_damaged, note } = req.body;

  const qtyDamaged = Number(qty_damaged);
  if (!Number.isInteger(qtyDamaged) || qtyDamaged <= 0) {
    return res.status(400).json({ success: false, message: "qty_damaged must be a positive integer." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT id, name, stock_quantity FROM products WHERE id = ? FOR UPDATE",
      [id]
    );
    const product = rows[0];

    if (!product) {
      throw Object.assign(new Error("Product not found."), { status: 404 });
    }
    if (qtyDamaged > product.stock_quantity) {
      throw Object.assign(
        new Error(`Can't mark ${qtyDamaged} units damaged — only ${product.stock_quantity} of "${product.name}" in stock.`),
        { status: 409 }
      );
    }

    await connection.query(
      "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?",
      [qtyDamaged, id]
    );

    const [damageResult] = await connection.query(
      "INSERT INTO product_damages (product_id, qty_damaged, note) VALUES (?, ?, ?)",
      [id, qtyDamaged, note ? String(note).trim() || null : null]
    );

    await connection.commit();

    const [productRows] = await pool.query("SELECT * FROM products WHERE id = ?", [id]);
    const [damageRows] = await pool.query("SELECT * FROM product_damages WHERE id = ?", [damageResult.insertId]);

    return res.status(201).json({
      success: true,
      data: { product: productRows[0], damage: damageRows[0] },
    });
  } catch (error) {
    await connection.rollback();
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error recording product damage:", error);
    return res.status(500).json({ success: false, message: "Failed to record damage." });
  } finally {
    connection.release();
  }
}

module.exports = {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  markProductDamaged,
};
