// src/controllers/dashboardController.js
// -----------------------------------------------------------------------------
// All business logic for the "/api/dashboard/stats" endpoint lives here.
// Each stat is its own small, focused query. They run concurrently via
// Promise.all so the total response time is roughly the slowest single
// query, not the sum of all of them.
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

/**
 * GET /api/dashboard/stats
 * Returns all figures the Dashboard "First Page" needs in a single call:
 * todaySales, monthlyProfit, stockStatus, pendingInvoices, recentSales,
 * weeklyChartData.
 */
async function getDashboardStats(req, res) {
  try {
    const [
      todaySalesResult,
      monthlyProfitResult,
      stockStatusResult,
      pendingInvoicesResult,
      recentSalesResult,
      weeklyChartResult,
    ] = await Promise.all([
      getTodaySales(),
      getMonthlyProfit(),
      getStockStatus(),
      getPendingInvoices(),
      getRecentSales(),
      getWeeklyChartData(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        todaySales: todaySalesResult,
        monthlyProfit: monthlyProfitResult,
        stockStatus: stockStatusResult,
        pendingInvoices: pendingInvoicesResult,
        recentSales: recentSalesResult,
        weeklyChartData: weeklyChartResult,
      },
    });
  } catch (error) {
    // Centralized shape for any query failure above.
    console.error("Error building dashboard stats:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load dashboard statistics.",
    });
  }
}

// ---------------------------------------------------------------------------
// Individual query helpers
// ---------------------------------------------------------------------------

// Total sales amount for today.
async function getTodaySales() {
  const [rows] = await pool.query(
    `SELECT COALESCE(SUM(total_amount), 0) AS todaySales
     FROM sales
     WHERE DATE(sale_date) = CURDATE()
       AND status != 'Returned'`
  );
  return Number(rows[0].todaySales);
}

// Total profit for the current calendar month.
async function getMonthlyProfit() {
  const [rows] = await pool.query(
    `SELECT COALESCE(SUM(calculated_profit), 0) AS monthlyProfit
     FROM sales
     WHERE MONTH(sale_date) = MONTH(CURDATE())
       AND YEAR(sale_date) = YEAR(CURDATE())
       AND status != 'Returned'`
  );
  return Number(rows[0].monthlyProfit);
}

// Total product count + how many are at/below their minimum stock level.
// A single conditional-aggregation query avoids two round trips.
async function getStockStatus() {
  const [rows] = await pool.query(
    `SELECT
       COUNT(*) AS totalItems,
       SUM(CASE WHEN stock_quantity <= min_stock_level THEN 1 ELSE 0 END) AS lowStockItems
     FROM products`
  );
  return {
    totalItems: Number(rows[0].totalItems),
    lowStockItems: Number(rows[0].lowStockItems || 0),
  };
}

// Count of invoices still awaiting review.
async function getPendingInvoices() {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS pendingInvoices
     FROM invoices
     WHERE status = 'Pending'`
  );
  return Number(rows[0].pendingInvoices);
}

// Latest 5 sales, joined with products to show the product name.
async function getRecentSales() {
  const [rows] = await pool.query(
    `SELECT
       s.id AS saleId,
       p.name AS productName,
       s.quantity,
       s.total_amount AS totalAmount,
       s.sale_date AS saleDate,
       s.status
     FROM sales s
     INNER JOIN products p ON p.id = s.product_id
     ORDER BY s.sale_date DESC
     LIMIT 5`
  );
  return rows;
}

// Sales + profit grouped by day for the last 7 days (including today),
// used to render the weekly chart. Days with no sales are simply absent
// from the result — the frontend can zero-fill any missing day if needed.
async function getWeeklyChartData() {
  const [rows] = await pool.query(
    `SELECT
       DATE(sale_date) AS date,
       COALESCE(SUM(total_amount), 0) AS totalSales,
       COALESCE(SUM(calculated_profit), 0) AS totalProfit
     FROM sales
     WHERE sale_date >= CURDATE() - INTERVAL 6 DAY
       AND status != 'Returned'
     GROUP BY DATE(sale_date)
     ORDER BY date ASC`
  );
  return rows.map((row) => ({
    date: row.date,
    totalSales: Number(row.totalSales),
    totalProfit: Number(row.totalProfit),
  }));
}

module.exports = { getDashboardStats };