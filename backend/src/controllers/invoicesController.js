// src/controllers/invoicesController.js
// -----------------------------------------------------------------------------
// CRUD for the "invoices" table, backing the Partner Finances & Invoices page.
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

const VALID_PAID_BY = ["Ahmad", "Partner"];
const VALID_STATUSES = ["Paid", "Pending"];

function validateInvoiceBody(body) {
  const { invoice_number, total_cost, paid_by, invoice_date, status } = body;

  if (!invoice_number || !String(invoice_number).trim()) {
    return "Invoice number is required.";
  }
  if (
    total_cost === undefined ||
    total_cost === null ||
    isNaN(Number(total_cost)) ||
    Number(total_cost) < 0
  ) {
    return "A valid, non-negative total cost is required.";
  }
  if (!paid_by || !VALID_PAID_BY.includes(paid_by)) {
    return `Paid By must be one of: ${VALID_PAID_BY.join(", ")}.`;
  }
  if (!invoice_date) {
    return "Invoice date is required.";
  }
  if (status && !VALID_STATUSES.includes(status)) {
    return `Status must be one of: ${VALID_STATUSES.join(", ")}.`;
  }
  return null;
}

// GET /api/invoices
async function getInvoices(req, res) {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM invoices ORDER BY invoice_date DESC, created_at DESC"
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    console.error("Error fetching invoices:", error);
    return res.status(500).json({ success: false, message: "Failed to load invoices." });
  }
}

// POST /api/invoices
async function createInvoice(req, res) {
  const validationError = validateInvoiceBody(req.body);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  const { invoice_number, supplier_name, total_cost, paid_by, invoice_date, status } = req.body;

  try {
    const [result] = await pool.query(
      `INSERT INTO invoices (invoice_number, supplier_name, total_cost, paid_by, status, invoice_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        String(invoice_number).trim(),
        supplier_name || null,
        total_cost,
        paid_by,
        status || "Pending",
        invoice_date,
      ]
    );

    const [rows] = await pool.query("SELECT * FROM invoices WHERE id = ?", [result.insertId]);
    return res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("Error creating invoice:", error);
    return res.status(500).json({ success: false, message: "Failed to create invoice." });
  }
}

// PUT /api/invoices/:id
async function updateInvoice(req, res) {
  const { id } = req.params;

  const validationError = validateInvoiceBody(req.body);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  const { invoice_number, supplier_name, total_cost, paid_by, invoice_date, status } = req.body;

  try {
    const [result] = await pool.query(
      `UPDATE invoices
       SET invoice_number = ?, supplier_name = ?, total_cost = ?, paid_by = ?, status = ?, invoice_date = ?
       WHERE id = ?`,
      [
        String(invoice_number).trim(),
        supplier_name || null,
        total_cost,
        paid_by,
        status || "Pending",
        invoice_date,
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found." });
    }

    const [rows] = await pool.query("SELECT * FROM invoices WHERE id = ?", [id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("Error updating invoice:", error);
    return res.status(500).json({ success: false, message: "Failed to update invoice." });
  }
}

// PATCH /api/invoices/:id/status
async function updateInvoiceStatus(req, res) {
  const { id } = req.params;
  const { status } = req.body;

  if (!status || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Status must be one of: ${VALID_STATUSES.join(", ")}.`,
    });
  }

  try {
    const [result] = await pool.query("UPDATE invoices SET status = ? WHERE id = ?", [status, id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found." });
    }

    const [rows] = await pool.query("SELECT * FROM invoices WHERE id = ?", [id]);
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("Error updating invoice status:", error);
    return res.status(500).json({ success: false, message: "Failed to update invoice status." });
  }
}

module.exports = { getInvoices, createInvoice, updateInvoice, updateInvoiceStatus };
