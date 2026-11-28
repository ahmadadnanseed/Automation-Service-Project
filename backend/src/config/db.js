// src/config/db.js
// -----------------------------------------------------------------------------
// Creates a single, shared MySQL connection pool for the whole app.
// Using a pool (instead of a single connection) lets multiple requests run
// concurrent queries without waiting on each other, and automatically
// re-establishes connections that drop.
// -----------------------------------------------------------------------------

const mysql = require("mysql2/promise");
const QRCode = require("qrcode");

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10, // max simultaneous connections held in the pool
  queueLimit: 0, // unlimited queued requests once the pool is busy
  dateStrings: true, // return DATE/DATETIME columns as strings, not JS Date objects
});

// Quick sanity check on boot so a bad .env fails fast and loud instead of
// surfacing as a cryptic error on the first API call.
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("✅ MySQL pool connected successfully");
    connection.release();
  } catch (error) {
    console.error("❌ Failed to connect to MySQL:", error.message);
    process.exit(1); // stop the server — there's no point running without a DB
  }
}

// The Settings page needs a single row to hold global app configuration
// (shop name, low stock threshold). This table doesn't exist in the original
// schema, so create it — and its one row — on boot if missing. Idempotent.
async function ensureSettingsTable() {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS settings (
       id INT NOT NULL PRIMARY KEY,
       shop_name VARCHAR(150) DEFAULT NULL,
       low_stock_threshold INT NOT NULL DEFAULT 5,
       updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
     )`
  );
  await pool.query(
    `INSERT IGNORE INTO settings (id, shop_name, low_stock_threshold) VALUES (1, NULL, 5)`
  );
}

// Adds the auto-parts-specific columns (condition, car model, QR payload) to
// `products` if they're missing. Written against information_schema instead
// of "ADD COLUMN IF NOT EXISTS" because that syntax needs MySQL 8.0.29+ and
// this project runs on MySQL 5.7 (MAMP) — so existence has to be checked by
// hand for portability. Idempotent: safe to run on every boot.
async function ensureProductColumns() {
  const [existingColumns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products'`
  );
  const existingNames = new Set(existingColumns.map((c) => c.COLUMN_NAME));

  const columnsToAdd = [];
  if (!existingNames.has("item_condition")) {
    columnsToAdd.push("ADD COLUMN item_condition ENUM('New', 'Used') NOT NULL DEFAULT 'New'");
  }
  if (!existingNames.has("car_model")) {
    columnsToAdd.push("ADD COLUMN car_model VARCHAR(150) DEFAULT NULL");
  }
  if (!existingNames.has("qr_code_data")) {
    columnsToAdd.push("ADD COLUMN qr_code_data TEXT DEFAULT NULL");
  }
  if (!existingNames.has("image_url")) {
    // Stores only a short file path / public URL (e.g. "/uploads/products/xyz.jpg"),
    // never image bytes — see imageStorageService.js for where the actual file lives.
    columnsToAdd.push("ADD COLUMN image_url VARCHAR(255) DEFAULT NULL");
  }

  if (columnsToAdd.length > 0) {
    await pool.query(`ALTER TABLE products ${columnsToAdd.join(", ")}`);
    console.log(`✅ products table updated: ${columnsToAdd.length} column(s) added`);
  }

  await migrateImageUrlColumnToVarchar();
  await backfillMissingQrCodes();
}

// Older deployments created `image_url` as LONGTEXT and used it to store
// base64 data: URLs directly in MySQL — exactly the Blob-in-a-row anti-pattern
// the file-storage refactor replaces. This narrows the column to a clean
// VARCHAR(255) path/URL, blanking out any oversized legacy values first so
// the ALTER can't fail (or silently truncate a value) on data too long to fit.
// Idempotent: no-ops once the column is already VARCHAR(255).
async function migrateImageUrlColumnToVarchar() {
  const [columns] = await pool.query(
    `SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'image_url'`
  );
  if (columns.length === 0) return;

  const { DATA_TYPE: dataType, CHARACTER_MAXIMUM_LENGTH: maxLength } = columns[0];
  if (dataType === "varchar" && maxLength === 255) return;

  const [{ affectedRows }] = await pool.query(
    `UPDATE products SET image_url = NULL
     WHERE image_url IS NOT NULL AND (LENGTH(image_url) > 255 OR image_url LIKE 'data:%')`
  );
  if (affectedRows > 0) {
    console.log(`✅ Cleared ${affectedRows} legacy base64 image_url value(s) before column migration`);
  }

  await pool.query("ALTER TABLE products MODIFY COLUMN image_url VARCHAR(255) DEFAULT NULL");
  console.log("✅ products.image_url column migrated to VARCHAR(255)");
}

// Products created before the QR feature existed have a SKU but no
// qr_code_data yet. Generate and store it for them once, so the Inventory
// page shows a QR code immediately instead of requiring a manual re-save.
async function backfillMissingQrCodes() {
  const [rows] = await pool.query(
    `SELECT id, sku_code FROM products WHERE qr_code_data IS NULL AND sku_code IS NOT NULL AND sku_code != ''`
  );

  if (rows.length === 0) return;

  for (const row of rows) {
    try {
      const qrCodeData = await QRCode.toDataURL(row.sku_code, { width: 240, margin: 1 });
      await pool.query("UPDATE products SET qr_code_data = ? WHERE id = ?", [qrCodeData, row.id]);
    } catch (error) {
      console.error(`Failed to backfill QR code for product ${row.id}:`, error.message);
    }
  }

  console.log(`✅ Backfilled QR codes for ${rows.length} existing product(s)`);
}

// POS support:
//  - pos_transactions: one row per checkout (so "sales count" means actual
//    checkouts, not individual cart line items).
//  - sales.transaction_id: links each line-item row back to its checkout.
//    No FK constraint — kept as a plain indexed nullable column so this
//    migration can't fail against existing `sales` rows, which stay NULL.
//  - pos_closeouts: a permanent, append/update log of each day's Z-report.
//    Sales data itself is never deleted; this is just a closeout record.
async function ensurePosTables() {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS pos_transactions (
       id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       total_amount DECIMAL(10,2) NOT NULL,
       total_profit DECIMAL(10,2) NOT NULL,
       item_count INT NOT NULL,
       created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`
  );

  await pool.query(
    `CREATE TABLE IF NOT EXISTS pos_closeouts (
       id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       closeout_date DATE NOT NULL UNIQUE,
       total_sales_count INT NOT NULL,
       total_cash DECIMAL(10,2) NOT NULL,
       total_profit DECIMAL(10,2) NOT NULL,
       closed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
     )`
  );

  const [existingColumns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales'`
  );
  const existingNames = new Set(existingColumns.map((c) => c.COLUMN_NAME));

  if (!existingNames.has("transaction_id")) {
    await pool.query(`ALTER TABLE sales ADD COLUMN transaction_id INT DEFAULT NULL, ADD INDEX (transaction_id)`);
    console.log("✅ sales table updated: transaction_id column added");
  }
}

// Logs permanent inventory write-offs (damaged/wasted stock unrelated to any
// sale — e.g. a shelf accident). FK to products so a damage history blocks
// product deletion the same way sales already do (see the ER_ROW_IS_REFERENCED
// handling in productsController.deleteProduct).
async function ensureProductDamagesTable() {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS product_damages (
       id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       product_id INT NOT NULL,
       qty_damaged INT NOT NULL,
       note VARCHAR(500) DEFAULT NULL,
       damaged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
       INDEX (product_id),
       CONSTRAINT product_damages_ibfk_1 FOREIGN KEY (product_id) REFERENCES products(id)
     )`
  );
}

module.exports = {
  pool,
  testConnection,
  ensureSettingsTable,
  ensureProductColumns,
  ensurePosTables,
  ensureProductDamagesTable,
};