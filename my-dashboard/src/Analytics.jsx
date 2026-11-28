import { useState, useEffect, useMemo } from "react";
import {
  DollarSign,
  ShoppingBag,
  Receipt,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Loader2,
  AlertTriangle,
  PieChart,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";

// ============================================================
// CONFIG
// ============================================================

const ANALYTICS_ENDPOINT = `${API_BASE_URL}/api/analytics/summary`;

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit",
});

// ============================================================
// SUMMARY RIBBON
// ============================================================

function SummaryRibbon({ summary }) {
  const { t } = useLanguage();
  const isProfitable = summary.netProfit >= 0;

  const cards = [
    {
      id: "revenue",
      label: t("analytics.totalRevenueGross"),
      value: currencyFormatter.format(summary.totalRevenue),
      icon: DollarSign,
      accent: "emerald",
    },
    {
      id: "cogs",
      label: t("analytics.totalCostOfGoods"),
      value: currencyFormatter.format(summary.totalCostOfGoods),
      icon: ShoppingBag,
      accent: "navy",
    },
    {
      id: "invoices",
      label: t("analytics.totalPartnerInvoiceExpenses"),
      value: currencyFormatter.format(summary.totalInvoiceExpenses),
      icon: Receipt,
      accent: "amber",
    },
    {
      id: "net",
      label: t("analytics.finalNetProfit"),
      value: currencyFormatter.format(summary.netProfit),
      icon: isProfitable ? TrendingUp : TrendingDown,
      accent: isProfitable ? "emerald" : "rose",
    },
  ];

  const accentStyles = {
    emerald: "bg-emerald-50 text-emerald-600",
    navy: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-600",
    rose: "bg-rose-50 text-rose-600",
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.id}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                {card.value}
              </p>
            </div>
            <div className={`rounded-lg p-2.5 ${accentStyles[card.accent]}`}>
              <card.icon className="h-5 w-5" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// PROFIT DISTRIBUTION (Revenue vs COGS vs Invoice Expenses vs Net Profit)
// ============================================================

function ProfitDistribution({ summary }) {
  const { t } = useLanguage();
  const bars = [
    { label: t("analytics.revenue"), value: summary.totalRevenue, color: "bg-emerald-500" },
    { label: t("analytics.costOfGoods"), value: summary.totalCostOfGoods, color: "bg-slate-500" },
    { label: t("analytics.invoiceExpenses"), value: summary.totalInvoiceExpenses, color: "bg-amber-500" },
    {
      label: t("analytics.netProfitBar"),
      value: Math.max(summary.netProfit, 0),
      color: summary.netProfit >= 0 ? "bg-emerald-700" : "bg-rose-500",
    },
  ];

  const max = Math.max(...bars.map((b) => b.value), 1);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{t("analytics.profitDistribution")}</h3>
          <p className="text-sm text-slate-500">{t("analytics.revenueVsCost")}</p>
        </div>
        <div className="hidden items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500 sm:flex">
          <PieChart className="h-4 w-4 text-slate-400" />
          {t("analytics.allTime")}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-600">{bar.label}</span>
              <span className="font-semibold text-slate-900">
                {currencyFormatter.format(bar.value)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${bar.color} transition-all`}
                style={{ width: `${(bar.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// MONTHLY PERFORMANCE TREND
// ============================================================

function MonthlyTrend({ trend }) {
  const { t } = useLanguage();
  const hasData = trend && trend.length > 0;
  const max = hasData
    ? Math.max(...trend.map((t) => Math.max(t.revenue, t.profit)), 1)
    : 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{t("analytics.performanceTrend")}</h3>
          <p className="text-sm text-slate-500">{t("analytics.revenueVsProfit12mo")}</p>
        </div>
        <div className="hidden items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500 sm:flex">
          <BarChart3 className="h-4 w-4 text-slate-400" />
          {t("analytics.monthlyLabel")}
        </div>
      </div>

      {hasData ? (
        <>
          <div className="mt-8 flex h-52 items-end justify-between gap-2 sm:gap-4">
            {trend.map((t) => {
              const label = monthFormatter.format(new Date(t.year, t.month - 1, 1));
              return (
                <div
                  key={`${t.year}-${t.month}`}
                  className="flex flex-1 flex-col items-center gap-2"
                >
                  <div className="flex h-40 w-full items-end justify-center gap-1">
                    <div
                      className="w-full max-w-[14px] rounded-t-md bg-slate-300"
                      style={{ height: `${(t.revenue / max) * 100}%` }}
                      title={`Revenue: ${currencyFormatter.format(t.revenue)}`}
                    />
                    <div
                      className="w-full max-w-[14px] rounded-t-md bg-emerald-500"
                      style={{ height: `${(t.profit / max) * 100}%` }}
                      title={`Profit: ${currencyFormatter.format(t.profit)}`}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">{label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-300" /> {t("analytics.revenue")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> {t("analytics.profit")}
            </span>
          </div>
        </>
      ) : (
        <div className="mt-8 flex h-52 items-center justify-center text-sm text-slate-400">
          {t("analytics.noSalesLast12Months")}
        </div>
      )}
    </div>
  );
}

// ============================================================
// CATEGORY PERFORMANCE BREAKDOWN
// ============================================================

function CategoryBreakdown({ categories }) {
  const { t } = useLanguage();
  const hasData = categories && categories.length > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-base font-semibold text-slate-900">
          {t("analytics.performanceByCategory")}
        </h3>
        <p className="text-sm text-slate-500">{t("analytics.unitsRevenueProfit")}</p>
      </div>

      {hasData ? (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden sm:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">{t("analytics.category")}</th>
                  <th className="px-5 py-3">{t("analytics.unitsSold")}</th>
                  <th className="px-5 py-3">{t("analytics.revenue")}</th>
                  <th className="px-5 py-3">{t("analytics.profit")}</th>
                  <th className="px-5 py-3">{t("analytics.margin")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => {
                  const margin =
                    cat.revenue > 0 ? ((cat.profit / cat.revenue) * 100).toFixed(0) : "—";
                  return (
                    <tr key={cat.category} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {cat.category}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{cat.unitsSold} {t("analytics.units")}</td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {currencyFormatter.format(cat.revenue)}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-emerald-700">
                        {currencyFormatter.format(cat.profit)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {margin === "—" ? margin : `${margin}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="flex flex-col gap-3 p-4 sm:hidden">
            {categories.map((cat) => (
              <div
                key={cat.category}
                className="rounded-lg border border-slate-100 p-3"
              >
                <p className="text-sm font-semibold text-slate-900">{cat.category}</p>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-xs text-slate-400">{t("analytics.units")}</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {cat.unitsSold}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{t("analytics.revenue")}</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {currencyFormatter.format(cat.revenue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{t("analytics.profit")}</p>
                    <p className="mt-0.5 text-sm font-semibold text-emerald-700">
                      {currencyFormatter.format(cat.profit)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="px-5 py-10 text-center text-sm text-slate-400">
          {t("analytics.noCategoryData")}
        </p>
      )}
    </div>
  );
}

// ============================================================
// MAIN ANALYTICS PAGE
// ============================================================

const EMPTY_SUMMARY = {
  totalRevenue: 0,
  totalCostOfGoods: 0,
  totalInvoiceExpenses: 0,
  netProfit: 0,
  monthlyTrend: [],
  categoryBreakdown: [],
};

export default function Analytics() {
  const { t } = useLanguage();
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function fetchAnalytics() {
      try {
        setIsLoading(true);
        setError(null);

        const response = await apiFetch(ANALYTICS_ENDPOINT);
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const json = await response.json();
        if (!json.success || !json.data || typeof json.data !== "object") {
          throw new Error(json.message || "API returned an unexpected response.");
        }

        if (!isCancelled) {
          setSummary({
            ...json.data,
            monthlyTrend: Array.isArray(json.data.monthlyTrend) ? json.data.monthlyTrend : [],
            categoryBreakdown: Array.isArray(json.data.categoryBreakdown)
              ? json.data.categoryBreakdown
              : [],
          });
        }
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch analytics summary:", err);
          setError(
            `Couldn't load analytics data. Make sure the backend is reachable at ${API_BASE_URL}.`
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchAnalytics();

    return () => {
      isCancelled = true;
    };
  }, []);

  const displaySummary = useMemo(() => summary || EMPTY_SUMMARY, [summary]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-1 sm:mb-8">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          {t("analytics.title")}
        </h1>
        <p className="text-sm text-slate-500">{t("analytics.subtitle")}</p>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading state */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center gap-2 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">{t("analytics.loadingAnalytics")}</span>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <SummaryRibbon summary={displaySummary} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ProfitDistribution summary={displaySummary} />
            <MonthlyTrend trend={displaySummary.monthlyTrend} />
          </div>

          <CategoryBreakdown categories={displaySummary.categoryBreakdown} />
        </div>
      )}
    </main>
  );
}
