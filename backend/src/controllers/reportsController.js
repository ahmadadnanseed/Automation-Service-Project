// src/controllers/reportsController.js
// -----------------------------------------------------------------------------
// Powers the Reports page. GET /api/reports?period=daily|weekly|monthly|yearly
// &date=YYYY-MM-DD returns the itemized list of individual sales (never
// grouped/bucketed) plus aggregated stats, filtered either by the current
// day/week/month/year for the given period, or by an exact date when one is
// supplied — a custom date always overrides the period's range.
// -----------------------------------------------------------------------------

const { pool } = require("../config/db");

const VALID_PERIODS = ["daily", "weekly", "monthly", "yearly"];

async function getReports(req, res) {
  const period = String(req.query.period || "daily").toLowerCase();
  const date = req.query.date ? String(req.query.date).trim() : null;

  if (!VALID_PERIODS.includes(period)) {
    return res.status(400).json({
      success: false,
      message: `Invalid period. Must be one of: ${VALID_PERIODS.join(", ")}.`,
    });
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ success: false, message: "date must be in YYYY-MM-DD format." });
  }

  try {
    const { whereClause, params } = buildDateFilter(period, date);

    const [items] = await pool.query(
      `SELECT
         s.id,
         s.product_id,
         p.name AS productName,
         p.sku_code AS skuCode,
         s.quantity,
         s.sale_price_at_time AS salePrice,
         s.total_amount AS totalAmount,
         s.calculated_profit AS calculatedProfit,
         s.sale_date AS saleDate,
         s.status
       FROM sales s
       INNER JOIN products p ON p.id = s.product_id
       WHERE ${whereClause}
       ORDER BY s.sale_date DESC`,
      params
    );

    // A returned sale is a cancelled sale — excluded from the totals (but
    // still listed, so its row shows up with a "Returned" badge). A damaged
    // sale keeps counting: marking it damaged doesn't reverse the sale.
    const stats = items.reduce(
      (acc, item) => {
        if (item.status === "Returned") return acc;
        return {
          unitsSold: acc.unitsSold + Number(item.quantity),
          revenue: acc.revenue + Number(item.totalAmount),
          profit: acc.profit + Number(item.calculatedProfit),
        };
      },
      { unitsSold: 0, revenue: 0, profit: 0 }
    );

    return res.status(200).json({ success: true, data: { period, date, stats, items } });
  } catch (error) {
    console.error(`Error building "${period}" report:`, error);
    return res.status(500).json({ success: false, message: "Failed to load report data." });
  }
}

// A custom date always wins (filters to that exact day); otherwise the period
// defines the current day/week/month/year range, computed live off CURDATE().
function buildDateFilter(period, date) {
  if (date) {
    return { whereClause: "DATE(s.sale_date) = ?", params: [date] };
  }

  switch (period) {
    case "daily":
      return { whereClause: "DATE(s.sale_date) = CURDATE()", params: [] };
    case "weekly":
      // ISO week (Monday-start), mode 3 — matches "the current week".
      return { whereClause: "YEARWEEK(s.sale_date, 3) = YEARWEEK(CURDATE(), 3)", params: [] };
    case "monthly":
      return {
        whereClause: "YEAR(s.sale_date) = YEAR(CURDATE()) AND MONTH(s.sale_date) = MONTH(CURDATE())",
        params: [],
      };
    case "yearly":
      return { whereClause: "YEAR(s.sale_date) = YEAR(CURDATE())", params: [] };
    default:
      return { whereClause: "DATE(s.sale_date) = CURDATE()", params: [] };
  }
}

module.exports = { getReports };
