// src/routes/invoicesRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/invoices.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const {
  getInvoices,
  createInvoice,
  updateInvoice,
  updateInvoiceStatus,
} = require("../controllers/invoicesController");

// GET  /api/invoices
// POST /api/invoices
router.route("/").get(getInvoices).post(createInvoice);

// PUT /api/invoices/:id
router.route("/:id").put(updateInvoice);

// PATCH /api/invoices/:id/status
router.patch("/:id/status", updateInvoiceStatus);

module.exports = router;
