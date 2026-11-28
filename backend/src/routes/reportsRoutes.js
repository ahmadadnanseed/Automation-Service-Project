// src/routes/reportsRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/reports.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const { getReports } = require("../controllers/reportsController");

// GET /api/reports?period=daily|weekly|monthly|annual
router.get("/", getReports);

module.exports = router;
