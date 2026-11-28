// src/controllers/analyticsController.js
// -----------------------------------------------------------------------------
// Powers the Analytics & Net Profits page. Joins figures derived from `sales`
// (revenue, cost of goods sold, gross profit) with `invoices` (partner-funded
// procurement expenses) to produce a true final net profit view:
//   netProfit = totalRevenue - totalCostOfGoods - totalInvoiceExpenses
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

/**
 * GET /api/analytics/summary
 * Returns overall totals, a 12-month trend, and a per-category breakdown.
 */
async function getAnalyticsSummary(req, res) {
  try {
    const [salesTotalsResult, invoiceTotalsResult, monthlyTrendResult, categoryBreakdownResult] =
      await Promise.all([
        getSalesTotals(),
        getInvoiceTotals(),
        getMonthlyTrend(),
        getCategoryBreakdown(),
      ]);

    const totalRevenue = salesTotalsResult.totalRevenue;
    const totalCostOfGoods = salesTotalsResult.totalCostOfGoods;
    const totalInvoiceExpenses = invoiceTotalsResult.totalInvoiceExpenses;
    const netProfit = totalRevenue - totalCostOfGoods - totalInvoiceExpenses;

    return res.status(200).json({
      success: true,
      data: {
        totalRevenue,
        totalCostOfGoods,
        totalInvoiceExpenses,
        netProfit,
        monthlyTrend: monthlyTrendResult,
        categoryBreakdown: categoryBreakdownResult,
      },
    });
  } catch (error) {
    console.error("Error building analytics summary:", error);
    return res.status(500).json({ success: false, message: "Failed to load analytics summary." });
  }
}

// Gross sales revenue and the cost of goods behind it (total_amount - calculated_profit).
async function getSalesTotals() {
  const [rows] = await pool.query(
    `SELECT
       COALESCE(SUM(total_amount), 0) AS totalRevenue,
       COALESCE(SUM(total_amount - calculated_profit), 0) AS totalCostOfGoods
     FROM sales`
  );
  return {
    totalRevenue: Number(rows[0].totalRevenue),
    totalCostOfGoods: Number(rows[0].totalCostOfGoods),
  };
}

// All partner invoice costs (Paid + Pending) — accrual basis: counted as soon
// as they're invoiced, regardless of whether they've been settled yet.
async function getInvoiceTotals() {
  const [rows] = await pool.query(
    `SELECT COALESCE(SUM(total_cost), 0) AS totalInvoiceExpenses FROM invoices`
  );
  return { totalInvoiceExpenses: Number(rows[0].totalInvoiceExpenses) };
}

// Revenue / cost of goods / profit grouped by month for the last 12 months.
async function getMonthlyTrend() {
  const [rows] = await pool.query(
    `SELECT
       YEAR(sale_date) AS yearNum,
       MONTH(sale_date) AS monthNum,
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(total_amount - calculated_profit), 0) AS costOfGoods,
       COALESCE(SUM(calculated_profit), 0) AS profit
     FROM sales
     WHERE sale_date >= CURDATE() - INTERVAL 12 MONTH
     GROUP BY yearNum, monthNum
     ORDER BY yearNum ASC, monthNum ASC`
  );
  return rows.map((row) => ({
    year: Number(row.yearNum),
    month: Number(row.monthNum),
    revenue: Number(row.revenue),
    costOfGoods: Number(row.costOfGoods),
    profit: Number(row.profit),
  }));
}

// Units sold / revenue / profit grouped by product category.
async function getCategoryBreakdown() {
  const [rows] = await pool.query(
    `SELECT
       COALESCE(p.category, 'Uncategorized') AS category,
       COALESCE(SUM(s.quantity), 0) AS unitsSold,
       COALESCE(SUM(s.total_amount), 0) AS revenue,
       COALESCE(SUM(s.calculated_profit), 0) AS profit
     FROM sales s
     INNER JOIN products p ON p.id = s.product_id
     GROUP BY category
     ORDER BY revenue DESC`
  );
  return rows.map((row) => ({
    category: row.category,
    unitsSold: Number(row.unitsSold),
    revenue: Number(row.revenue),
    profit: Number(row.profit),
  }));
}

module.exports = { getAnalyticsSummary };
