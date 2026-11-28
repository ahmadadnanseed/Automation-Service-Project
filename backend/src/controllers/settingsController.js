// src/controllers/settingsController.js
// -----------------------------------------------------------------------------
// Powers the Settings page: the single admin account (in `users`) and global
// shop configuration (in the `settings` singleton row). This is a single-admin
// system — there is at most one row in `users`, and no account exists until
// the admin sets one up for the first time via PUT /api/settings/password.
// -----------------------------------------------------------------------------

const bcrypt = require("bcryptjs");
const { pool } = require("../config/db");
const { getAdminUser } = require("../utils/usersRepo");

const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 6;

// GET /api/settings
async function getSettings(req, res) {
  try {
    const admin = await getAdminUser();

    const [settingsRows] = await pool.query(
      "SELECT shop_name, low_stock_threshold FROM settings WHERE id = 1"
    );
    const config = settingsRows[0] || { shop_name: null, low_stock_threshold: 5 };

    return res.status(200).json({
      success: true,
      data: {
        hasAccount: Boolean(admin),
        profile: admin ? { id: admin.id, username: admin.username } : null,
        shopConfig: {
          shopName: config.shop_name || "",
          lowStockThreshold: Number(config.low_stock_threshold),
        },
      },
    });
  } catch (error) {
    console.error("Error loading settings:", error);
    return res.status(500).json({ success: false, message: "Failed to load settings." });
  }
}

// PUT /api/settings/profile  { username }
// Renames the existing admin account. Requires an account to already exist —
// the very first account is created via /password (username + initial password
// must be set together, since `users.password` is NOT NULL).
async function updateProfile(req, res) {
  const { username } = req.body;

  if (!username || !String(username).trim()) {
    return res.status(400).json({ success: false, message: "Username is required." });
  }

  try {
    const admin = await getAdminUser();
    if (!admin) {
      return res.status(400).json({
        success: false,
        message: "No admin account exists yet. Set one up in the Change Password section first.",
      });
    }

    await pool.query("UPDATE users SET username = ? WHERE id = ?", [
      String(username).trim(),
      admin.id,
    ]);

    return res.status(200).json({
      success: true,
      data: { id: admin.id, username: String(username).trim() },
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "That username is already taken." });
    }
    console.error("Error updating profile:", error);
    return res.status(500).json({ success: false, message: "Failed to update profile." });
  }
}

// PUT /api/settings/password  { username?, currentPassword?, newPassword, confirmNewPassword }
// - No admin account yet: creates it. Requires `username` + matching new/confirm passwords.
// - Admin account exists: requires a correct `currentPassword` before setting the new one.
async function updatePassword(req, res) {
  const { username, currentPassword, newPassword, confirmNewPassword } = req.body;

  if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
  }
  if (newPassword !== confirmNewPassword) {
    return res.status(400).json({ success: false, message: "New passwords do not match." });
  }

  try {
    const admin = await getAdminUser();
    const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    if (!admin) {
      if (!username || !String(username).trim()) {
        return res.status(400).json({
          success: false,
          message: "Username is required to set up your admin account.",
        });
      }

      const [result] = await pool.query(
        "INSERT INTO users (username, password) VALUES (?, ?)",
        [String(username).trim(), newHash]
      );

      return res.status(201).json({
        success: true,
        message: "Admin account created.",
        data: { id: result.insertId, username: String(username).trim() },
      });
    }

    if (!currentPassword) {
      return res.status(400).json({ success: false, message: "Current password is required." });
    }

    const isMatch = await bcrypt.compare(currentPassword, admin.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect." });
    }

    await pool.query("UPDATE users SET password = ? WHERE id = ?", [newHash, admin.id]);

    return res.status(200).json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "That username is already taken." });
    }
    console.error("Error updating password:", error);
    return res.status(500).json({ success: false, message: "Failed to update password." });
  }
}

// PUT /api/settings/config  { shopName, lowStockThreshold }
async function updateConfig(req, res) {
  const { shopName, lowStockThreshold } = req.body;

  if (
    lowStockThreshold === undefined ||
    lowStockThreshold === null ||
    isNaN(Number(lowStockThreshold)) ||
    Number(lowStockThreshold) < 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Low stock threshold must be a valid, non-negative number.",
    });
  }

  try {
    await pool.query(
      "UPDATE settings SET shop_name = ?, low_stock_threshold = ? WHERE id = 1",
      [shopName ? String(shopName).trim() : null, Number(lowStockThreshold)]
    );

    return res.status(200).json({
      success: true,
      data: {
        shopName: shopName ? String(shopName).trim() : "",
        lowStockThreshold: Number(lowStockThreshold),
      },
    });
  } catch (error) {
    console.error("Error updating shop config:", error);
    return res.status(500).json({ success: false, message: "Failed to update shop configuration." });
  }
}

module.exports = { getSettings, updateProfile, updatePassword, updateConfig };
