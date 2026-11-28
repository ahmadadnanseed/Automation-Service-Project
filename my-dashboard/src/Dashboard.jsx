import { useState, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  PiggyBank,
  Package,
  FileClock,
  CheckCircle2,
  Clock3,
  XCircle,
  RotateCcw,
  AlertOctagon,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";

// ============================================================
// CONFIG
// ============================================================

// NOTE: your backend only exposes ONE endpoint that already returns
// everything the dashboard needs — todaySales, monthlyProfit, stockStatus,
// pendingInvoices, recentSales, and weeklyChartData — all in a single
// payload from GET /api/dashboard/stats. There is no separate
// "/api/dashboard/recent-sales" route in the backend we built, so this
// file fetches the one endpoint and reads recentSales off that response.
// If you add a dedicated recent-sales endpoint later, add a second fetch
// call the same way the stats call is done below.
const STATS_ENDPOINT = `${API_BASE_URL}/api/dashboard/stats`;

const TODAY_DATE = new Date().toLocaleDateString("en-US", {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
});

// Static presentation metadata (icon/color) for each summary card.
// Only the "value" side comes from the API — icons/accents stay in the UI.
const CARD_META = {
  sales: { labelKey: "dashboard.salesLabel", icon: DollarSign, accent: "emerald", route: "analytics" },
  profit: { labelKey: "dashboard.profitLabel", icon: PiggyBank, accent: "navy", route: "reports" },
  inventory: { labelKey: "dashboard.inventoryLabel", icon: Package, accent: "navy", route: "inventory" },
  invoices: { labelKey: "dashboard.invoicesLabel", icon: FileClock, accent: "amber", route: "invoices" },
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

// ============================================================
// STATUS BADGE
// ============================================================

function StatusBadge({ status }) {
  const { t } = useLanguage();
  const normalized = (status || "").toLowerCase();

  const config =
    {
      completed: {
        label: t("dashboard.completed"),
        classes: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
        Icon: CheckCircle2,
      },
      pending: {
        label: t("dashboard.pending"),
        classes: "bg-amber-50 text-amber-700 ring-amber-600/20",
        Icon: Clock3,
      },
      cancelled: {
        label: t("dashboard.cancelled"),
        classes: "bg-rose-50 text-rose-700 ring-rose-600/20",
        Icon: XCircle,
      },
      returned: {
        label: t("dashboard.returned"),
        classes: "bg-slate-100 text-slate-700 ring-slate-500/20",
        Icon: RotateCcw,
      },
      damaged: {
        label: t("dashboard.damaged"),
        classes: "bg-amber-50 text-amber-700 ring-amber-600/20",
        Icon: AlertOctagon,
      },
    }[normalized] || {
      label: status || t("dashboard.unknown"),
      classes: "bg-slate-50 text-slate-600 ring-slate-500/20",
      Icon: Clock3,
    };

  const { label, classes, Icon } = config;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

// ============================================================
// SUMMARY CARD
// ============================================================

function SummaryCard({ card, onNavigate }) {
  const { label, value, change, trend, icon: Icon, accent, route } = card;

  const accentStyles = {
    emerald: "bg-emerald-50 text-emerald-600",
    navy: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-600",
  }[accent];

  const trendStyles =
    trend === "up"
      ? "text-emerald-600"
      : trend === "down"
      ? "text-rose-600"
      : "text-slate-500";

  return (
    <button
      type="button"
      onClick={() => onNavigate(route)}
      className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        <div className={`rounded-lg p-2.5 ${accentStyles}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>

      {change && (
        <div className={`mt-4 flex items-center gap-1 text-sm font-medium ${trendStyles}`}>
          {trend === "up" && <TrendingUp className="h-4 w-4" />}
          {trend === "down" && <TrendingDown className="h-4 w-4" />}
          <span>{change}</span>
        </div>
      )}
    </button>
  );
}

// ============================================================
// RECENT TRANSACTIONS TABLE (driven by recentSales from the API)
// ============================================================

function RecentTransactions({ transactions }) {
  const { t } = useLanguage();
  const hasData = transactions && transactions.length > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {t("dashboard.latestTransactions")}
          </h3>
          <p className="text-sm text-slate-500">{t("dashboard.mostRecent5")}</p>
        </div>
        <button className="text-xs font-medium text-slate-500 hover:text-slate-700">
          {t("dashboard.viewAll")}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-3">
        {hasData ? (
          transactions.map((tx) => {
            const time = tx.saleDate
              ? new Date(tx.saleDate).toLocaleTimeString("en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : "—";

            return (
              <div
                key={tx.saleId}
                className="flex items-center justify-between border-b border-slate-100 py-3 sm:border-b-0 sm:py-4"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {tx.productName}
                    {tx.quantity ? (
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        × {tx.quantity}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">{time}</p>
                </div>
                <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
                  <span className="text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(Number(tx.totalAmount) || 0)}
                  </span>
                  <StatusBadge status={tx.status} />
                </div>
              </div>
            );
          })
        ) : (
          <p className="col-span-full py-6 text-center text-sm text-slate-400">
            {t("dashboard.noRecentTransactions")}
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================
// MAIN DASHBOARD PAGE
// ============================================================

export default function Dashboard({ user, onNavigate }) {
  const { t } = useLanguage();
  const [dashboardData, setDashboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function fetchDashboardStats() {
      try {
        setIsLoading(true);
        setError(null);

        const response = await apiFetch(STATS_ENDPOINT);

        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const json = await response.json();

        if (!json.success || !json.data || typeof json.data !== "object") {
          throw new Error(json.message || "API returned an unexpected response");
        }

        if (!isCancelled) {
          setDashboardData(json.data);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch dashboard stats:", err);
          setError(
            `Couldn't load live dashboard data. Make sure the backend is reachable at ${API_BASE_URL}.`
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchDashboardStats();

    // Optional: refresh the dashboard every 60s so numbers stay current
    // without requiring a manual page reload.
    const intervalId = setInterval(fetchDashboardStats, 60000);

    return () => {
      isCancelled = true;
      clearInterval(intervalId);
    };
  }, []);

  // Build the 4 summary cards from live data once it arrives.
  const summaryCards = dashboardData
    ? [
        {
          id: "sales",
          ...CARD_META.sales,
          label: t(CARD_META.sales.labelKey),
          value: currencyFormatter.format(dashboardData.todaySales || 0),
          trend: "neutral",
        },
        {
          id: "profit",
          ...CARD_META.profit,
          label: t(CARD_META.profit.labelKey),
          value: currencyFormatter.format(dashboardData.monthlyProfit || 0),
          trend: "neutral",
        },
        {
          id: "inventory",
          ...CARD_META.inventory,
          label: t(CARD_META.inventory.labelKey),
          value: `${dashboardData.stockStatus?.totalItems ?? 0} ${t("dashboard.itemsSuffix")}`,
          change:
            dashboardData.stockStatus?.lowStockItems > 0
              ? `${dashboardData.stockStatus.lowStockItems} ${t("dashboard.lowOnStock")}`
              : t("dashboard.stockHealthy"),
          trend: dashboardData.stockStatus?.lowStockItems > 0 ? "down" : "up",
        },
        {
          id: "invoices",
          ...CARD_META.invoices,
          label: t(CARD_META.invoices.labelKey),
          value: `${dashboardData.pendingInvoices ?? 0} ${t("dashboard.invoicesSuffix")}`,
          change: dashboardData.pendingInvoices > 0 ? t("dashboard.needsReview") : t("dashboard.allClear"),
          trend: "neutral",
        },
      ]
    : [];

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header / welcome section */}
      <div className="mb-6 flex flex-col gap-1 sm:mb-8">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          {t("dashboard.welcomeBack")}, {user?.username} 👋
        </h1>
        <p className="text-sm text-slate-500">{TODAY_DATE}</p>
      </div>

      {/* Error banner if the API call failed */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading state */}
      {isLoading && !dashboardData ? (
        <div className="flex h-40 items-center justify-center gap-2 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">{t("dashboard.loadingDashboard")}</span>
        </div>
      ) : (
        <>
          {/* Summary cards grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.id} card={card} onNavigate={onNavigate} />
            ))}
          </div>

          {/* Recent transactions */}
          <div className="mt-6 lg:mt-8">
            <RecentTransactions transactions={dashboardData?.recentSales} />
          </div>
        </>
      )}
    </main>
  );
}