// src/controllers/authController.js
// -----------------------------------------------------------------------------
// Handles first-time admin registration and login. This is a single-admin
// system — signup is only valid while `users` is empty; once an account
// exists, further signup attempts are rejected in favor of login.
// -----------------------------------------------------------------------------

const bcrypt = require("bcryptjs");
const { pool } = require("../config/db");
const { getAdminUser } = require("../utils/usersRepo");

const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 6;
const GENERIC_LOGIN_ERROR = "Invalid username or password.";

// POST /api/auth/signup  { username, password, confirmPassword }
async function signup(req, res) {
  const { username, password, confirmPassword } = req.body;

  if (!username || !String(username).trim()) {
    return res.status(400).json({ success: false, message: "Username is required." });
  }
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: "Passwords do not match." });
  }

  try {
    const existingAdmin = await getAdminUser();
    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "An admin account already exists. Please log in instead.",
      });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await pool.query(
      "INSERT INTO users (username, password) VALUES (?, ?)",
      [String(username).trim(), passwordHash]
    );

    return res.status(201).json({
      success: true,
      data: { id: result.insertId, username: String(username).trim() },
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "That username is already taken." });
    }
    console.error("Error during signup:", error);
    return res.status(500).json({ success: false, message: "Failed to create account." });
  }
}

// POST /api/auth/login  { username, password }
async function login(req, res) {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: "Username and password are required." });
  }

  try {
    const admin = await getAdminUser();

    // Same generic message whether the username doesn't exist or the
    // password is wrong — avoids confirming which part was incorrect.
    if (!admin || admin.username !== String(username).trim()) {
      return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    return res.status(200).json({
      success: true,
      data: { id: admin.id, username: admin.username },
    });
  } catch (error) {
    console.error("Error during login:", error);
    return res.status(500).json({ success: false, message: "Failed to log in." });
  }
}

module.exports = { signup, login };
