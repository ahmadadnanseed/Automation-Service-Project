// src/utils/usersRepo.js
// -----------------------------------------------------------------------------
// Shared read helper for the single-admin `users` table — used by both the
// Settings page (account management) and the auth endpoints (signup/login).
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

async function getAdminUser() {
  const [rows] = await pool.query("SELECT id, username, password FROM users LIMIT 1");
  return rows[0] || null;
}

module.exports = { getAdminUser };
