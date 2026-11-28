// src/routes/settingsRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/settings.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const {
  getSettings,
  updateProfile,
  updatePassword,
  updateConfig,
} = require("../controllers/settingsController");

// GET /api/settings
router.get("/", getSettings);

// PUT /api/settings/profile
router.put("/profile", updateProfile);

// PUT /api/settings/password
router.put("/password", updatePassword);

// PUT /api/settings/config
router.put("/config", updateConfig);

module.exports = router;
