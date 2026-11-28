// src/routes/dashboardRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/dashboard.
// Kept separate from the controller so routing concerns (paths, HTTP verbs)
// stay decoupled from business logic (queries, data shaping).
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const { getDashboardStats } = require("../controllers/dashboardController");

// GET /api/dashboard/stats
router.get("/stats", getDashboardStats);

module.exports = router;