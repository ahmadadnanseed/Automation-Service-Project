// src/routes/authRoutes.js
// -----------------------------------------------------------------------------
// Route definitions for everything under /api/auth.
// -----------------------------------------------------------------------------

const express = require("express");
const router = express.Router();
const { signup, login } = require("../controllers/authController");

// POST /api/auth/signup
router.post("/signup", signup);

// POST /api/auth/login
router.post("/login", login);

module.exports = router;
