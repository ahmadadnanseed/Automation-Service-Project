// src/routes/salesRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/sales.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const {
  createSale,
  getTodaySummary,
  closeout,
  returnSale,
  editSale,
  markSaleDamaged,
} = require("../controllers/salesController");

// POST /api/sales
router.post("/", createSale);

// GET  /api/sales/today
router.get("/today", getTodaySummary);

// POST /api/sales/closeout
router.post("/closeout", closeout);

// POST /api/sales/return  { sale_id }
router.post("/return", returnSale);

// POST /api/sales/edit  { sale_id, quantity?, sale_price? }
router.post("/edit", editSale);

// POST /api/sales/damage  { sale_id }
router.post("/damage", markSaleDamaged);

module.exports = router;
