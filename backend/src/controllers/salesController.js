// src/controllers/salesController.js
// -----------------------------------------------------------------------------
// Powers the POS counter: multi-item checkout (with stock deduction) and the
// end-of-day closeout summary. Checkout runs inside a single DB transaction
// with row locks (SELECT ... FOR UPDATE) so two simultaneous sales can't both
// oversell the same unit of stock.
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

// POST /api/sales   { items: [{ product_id, quantity }, ...] }
async function createSale(req, res) {
  const { items } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: "At least one cart item is required." });
  }

  for (const item of items) {
    if (!item.product_id || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Each item needs a valid product_id and a positive integer quantity.",
      });
    }
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const lineItems = [];
    let totalAmount = 0;
    let totalProfit = 0;

    for (const item of items) {
      const quantity = Number(item.quantity);

      // Row lock: prevents a second concurrent checkout from also reading
      // (and overselling) the same stock before this transaction commits.
      const [rows] = await connection.query(
        "SELECT id, name, sale_price, cost_price, stock_quantity FROM products WHERE id = ? FOR UPDATE",
        [item.product_id]
      );
      const product = rows[0];

      if (!product) {
        throw Object.assign(new Error(`Product #${item.product_id} was not found.`), { status: 404 });
      }
      if (product.stock_quantity < quantity) {
        throw Object.assign(
          new Error(`Not enough stock for "${product.name}" — only ${product.stock_quantity} left.`),
          { status: 409 }
        );
      }

      const salePrice = Number(product.sale_price);
      const costPrice = Number(product.cost_price);
      const lineTotal = salePrice * quantity;
      const lineProfit = lineTotal - costPrice * quantity;

      totalAmount += lineTotal;
      totalProfit += lineProfit;

      lineItems.push({
        productId: product.id,
        name: product.name,
        quantity,
        salePrice,
        lineTotal,
        lineProfit,
      });
    }

    const [transactionResult] = await connection.query(
      "INSERT INTO pos_transactions (total_amount, total_profit, item_count) VALUES (?, ?, ?)",
      [totalAmount, totalProfit, lineItems.length]
    );
    const transactionId = transactionResult.insertId;

    for (const line of lineItems) {
      await connection.query(
        `INSERT INTO sales (product_id, quantity, sale_price_at_time, total_amount, calculated_profit, sale_date, status, transaction_id)
         VALUES (?, ?, ?, ?, ?, NOW(), 'Completed', ?)`,
        [line.productId, line.quantity, line.salePrice, line.lineTotal, line.lineProfit, transactionId]
      );

      await connection.query(
        "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?",
        [line.quantity, line.productId]
      );
    }

    await connection.commit();

    return res.status(201).json({
      success: true,
      data: {
        transactionId,
        totalAmount,
        totalProfit,
        items: lineItems,
      },
    });
  } catch (error) {
    await connection.rollback();

    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error creating POS sale:", error);
    return res.status(500).json({ success: false, message: "Failed to complete sale." });
  } finally {
    connection.release();
  }
}

// Shared row-lock + guard: loads a sale row FOR UPDATE inside the caller's
// transaction and rejects if it's already in a terminal state (a sale can
// only be returned/edited/marked-damaged once).
async function lockActiveSale(connection, saleId) {
  const [rows] = await connection.query("SELECT * FROM sales WHERE id = ? FOR UPDATE", [saleId]);
  const sale = rows[0];

  if (!sale) {
    throw Object.assign(new Error("Sale not found."), { status: 404 });
  }
  if (sale.status !== "Completed") {
    throw Object.assign(
      new Error(`This sale is already marked "${sale.status}" and can't be modified again.`),
      { status: 409 }
    );
  }
  return sale;
}

// POST /api/sales/return  { sale_id } — cancels a completed sale: restores
// the sold quantity to stock and reverses its contribution to revenue/profit
// (by flagging it Returned, which every reporting query now excludes).
async function returnSale(req, res) {
  const { sale_id } = req.body;
  if (!sale_id) {
    return res.status(400).json({ success: false, message: "sale_id is required." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const sale = await lockActiveSale(connection, sale_id);

    await connection.query(
      "UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?",
      [sale.quantity, sale.product_id]
    );

    await connection.query("UPDATE sales SET status = 'Returned' WHERE id = ?", [sale_id]);

    if (sale.transaction_id) {
      await connection.query(
        `UPDATE pos_transactions
         SET total_amount = total_amount - ?,
             total_profit = total_profit - ?,
             item_count = GREATEST(item_count - 1, 0)
         WHERE id = ?`,
        [sale.total_amount, sale.calculated_profit, sale.transaction_id]
      );
    }

    await connection.commit();

    const [rows] = await pool.query("SELECT * FROM sales WHERE id = ?", [sale_id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    await connection.rollback();
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error returning sale:", error);
    return res.status(500).json({ success: false, message: "Failed to return this sale." });
  } finally {
    connection.release();
  }
}

// POST /api/sales/edit  { sale_id, quantity?, sale_price? } — corrects an
// entry error on a completed sale. Adjusts stock by the quantity delta
// (validating there's enough stock if the quantity increased) and recomputes
// total_amount/calculated_profit from the product's current cost_price.
async function editSale(req, res) {
  const { sale_id, quantity, sale_price } = req.body;

  if (!sale_id) {
    return res.status(400).json({ success: false, message: "sale_id is required." });
  }
  if (quantity !== undefined && (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0)) {
    return res.status(400).json({ success: false, message: "quantity must be a positive integer." });
  }
  if (sale_price !== undefined && (isNaN(Number(sale_price)) || Number(sale_price) < 0)) {
    return res.status(400).json({ success: false, message: "sale_price must be a non-negative number." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const sale = await lockActiveSale(connection, sale_id);

    const [productRows] = await connection.query(
      "SELECT id, name, cost_price, stock_quantity FROM products WHERE id = ? FOR UPDATE",
      [sale.product_id]
    );
    const product = productRows[0];
    if (!product) {
      throw Object.assign(new Error("The product for this sale no longer exists."), { status: 404 });
    }

    const newQuantity = quantity !== undefined ? Number(quantity) : Number(sale.quantity);
    const newSalePrice = sale_price !== undefined ? Number(sale_price) : Number(sale.sale_price_at_time);
    const quantityDelta = newQuantity - Number(sale.quantity);

    if (quantityDelta > 0 && product.stock_quantity < quantityDelta) {
      throw Object.assign(
        new Error(`Not enough stock to increase this sale — only ${product.stock_quantity} of "${product.name}" left.`),
        { status: 409 }
      );
    }

    const newTotalAmount = newSalePrice * newQuantity;
    const newProfit = newTotalAmount - Number(product.cost_price) * newQuantity;

    if (quantityDelta !== 0) {
      await connection.query(
        "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?",
        [quantityDelta, product.id]
      );
    }

    await connection.query(
      `UPDATE sales
       SET quantity = ?, sale_price_at_time = ?, total_amount = ?, calculated_profit = ?
       WHERE id = ?`,
      [newQuantity, newSalePrice, newTotalAmount, newProfit, sale_id]
    );

    if (sale.transaction_id) {
      await connection.query(
        `UPDATE pos_transactions
         SET total_amount = total_amount + ?,
             total_profit = total_profit + ?
         WHERE id = ?`,
        [newTotalAmount - Number(sale.total_amount), newProfit - Number(sale.calculated_profit), sale.transaction_id]
      );
    }

    await connection.commit();

    const [rows] = await pool.query("SELECT * FROM sales WHERE id = ?", [sale_id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    await connection.rollback();
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error editing sale:", error);
    return res.status(500).json({ success: false, message: "Failed to update this sale." });
  } finally {
    connection.release();
  }
}

// POST /api/sales/damage  { sale_id } — flags an already-completed sale as
// damaged (e.g. discovered defective after the sale). Deliberately does NOT
// touch stock_quantity (the unit is already gone) or revenue/profit (per
// spec, this doesn't reverse the sale — it's a tracking flag, not a refund).
async function markSaleDamaged(req, res) {
  const { sale_id } = req.body;
  if (!sale_id) {
    return res.status(400).json({ success: false, message: "sale_id is required." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await lockActiveSale(connection, sale_id);
    await connection.query("UPDATE sales SET status = 'Damaged' WHERE id = ?", [sale_id]);
    await connection.commit();

    const [rows] = await pool.query("SELECT * FROM sales WHERE id = ?", [sale_id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    await connection.rollback();
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error marking sale damaged:", error);
    return res.status(500).json({ success: false, message: "Failed to mark this sale as damaged." });
  } finally {
    connection.release();
  }
}

async function getTodayTotals() {
  const [rows] = await pool.query(
    `SELECT
       COUNT(*) AS salesCount,
       COALESCE(SUM(total_amount), 0) AS totalCash,
       COALESCE(SUM(total_profit), 0) AS totalProfit
     FROM pos_transactions
     WHERE DATE(created_at) = CURDATE()`
  );
  return {
    salesCount: Number(rows[0].salesCount),
    totalCash: Number(rows[0].totalCash),
    totalProfit: Number(rows[0].totalProfit),
  };
}

// GET /api/sales/today — read-only preview for the closeout modal.
async function getTodaySummary(req, res) {
  try {
    const totals = await getTodayTotals();
    return res.status(200).json({ success: true, data: totals });
  } catch (error) {
    console.error("Error loading today's sales summary:", error);
    return res.status(500).json({ success: false, message: "Failed to load today's summary." });
  }
}

// POST /api/sales/closeout — records today's Z-report. Sales data itself is
// never touched; this only writes a summary row to pos_closeouts. Safe to
// call more than once in a day — it just updates today's totals.
async function closeout(req, res) {
  try {
    const totals = await getTodayTotals();

    await pool.query(
      `INSERT INTO pos_closeouts (closeout_date, total_sales_count, total_cash, total_profit)
       VALUES (CURDATE(), ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         total_sales_count = VALUES(total_sales_count),
         total_cash = VALUES(total_cash),
         total_profit = VALUES(total_profit)`,
      [totals.salesCount, totals.totalCash, totals.totalProfit]
    );

    return res.status(200).json({ success: true, data: totals });
  } catch (error) {
    console.error("Error closing out the day:", error);
    return res.status(500).json({ success: false, message: "Failed to complete closeout." });
  }
}

module.exports = {
  createSale,
  getTodaySummary,
  closeout,
  returnSale,
  editSale,
  markSaleDamaged,
};
