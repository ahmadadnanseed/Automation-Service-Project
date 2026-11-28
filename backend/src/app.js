// src/app.js
// -----------------------------------------------------------------------------
// Configures the Express app: global middleware + route mounting.
// Exported (not started) so server.js controls when/how it listens —
// this separation also makes the app easy to import in tests later.
// -----------------------------------------------------------------------------

const path = require("path");
const express = require("express");
const cors = require("cors");

const dashboardRoutes = require("./routes/dashboardRoutes");
const productsRoutes = require("./routes/productsRoutes");
const reportsRoutes = require("./routes/reportsRoutes");
const invoicesRoutes = require("./routes/invoicesRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const authRoutes = require("./routes/authRoutes");
const salesRoutes = require("./routes/salesRoutes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// --- Global middleware ------------------------------------------------------

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "*", // restrict to your React app's origin in production
  })
);
app.use(express.json());

// Serves backend/public statically, so files saved under
// public/uploads/products (see imageStorageService.js) are reachable at
// clean URLs like /uploads/products/<file>.jpg.
app.use(express.static(path.join(__dirname, "..", "public")));

// --- Health check (handy for uptime checks / load balancers) ---------------
app.get("/api/health", (req, res) => {
  res.status(200).json({ success: true, message: "API is running" });
});

// --- Feature routes ----------------------------------------------------------
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/invoices", invoicesRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/sales", salesRoutes);

// --- 404 + error handling (must be registered last) -------------------------
app.use(notFound);
app.use(errorHandler);

module.exports = app;