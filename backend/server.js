// server.js
// -----------------------------------------------------------------------------
// Entry point. Loads environment variables first (before anything else needs
// them), verifies the database is reachable, then starts listening.
// -----------------------------------------------------------------------------

require("dotenv").config();

const app = require("./src/app");
const {
  testConnection,
  ensureSettingsTable,
  ensureProductColumns,
  ensurePosTables,
  ensureProductDamagesTable,
} = require("./src/config/db");

const PORT = process.env.PORT || 5000;

async function startServer() {
  await testConnection(); // exits process if the DB is unreachable
  await ensureSettingsTable(); // creates the settings singleton row if missing
  await ensureProductColumns(); // adds condition/car_model/qr_code_data columns if missing
  await ensurePosTables(); // creates pos_transactions/pos_closeouts and sales.transaction_id if missing
  await ensureProductDamagesTable(); // creates product_damages if missing

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 Dashboard stats: http://localhost:${PORT}/api/dashboard/stats`);
  });
}

startServer();