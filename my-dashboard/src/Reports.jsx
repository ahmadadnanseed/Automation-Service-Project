import { useState, useEffect } from "react";
import {
  Boxes,
  DollarSign,
  TrendingUp,
  Loader2,
  AlertTriangle,
  ClipboardList,
  Calendar,
  X,
  RotateCcw,
  Pencil,
  AlertOctagon,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";

// ============================================================
// CONFIG
// ============================================================

const REPORTS_ENDPOINT = `${API_BASE_URL}/api/reports`;
const SALES_ENDPOINT = `${API_BASE_URL}/api/sales`;

const PERIOD_TABS = [
  { key: "daily", labelKey: "reports.daily" },
  { key: "weekly", labelKey: "reports.weekly" },
  { key: "monthly", labelKey: "reports.monthly" },
  { key: "yearly", labelKey: "reports.yearly" },
];

// Human-friendly subtitle for whichever range is currently active — "Today",
// "This Week", etc. — swapped out for the exact picked date when set.
const PERIOD_LABEL_KEYS = {
  daily: "reports.todayLabel",
  weekly: "reports.thisWeekLabel",
  monthly: "reports.thisMonthLabel",
  yearly: "reports.thisYearLabel",
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

// Local (not UTC) YYYY-MM-DD — matters for the date picker's max attribute so
// it matches the browser's own calendar day, not a UTC-shifted one.
function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ============================================================
// SUMMARY STRIP (3 stat cards for the active period/date)
// ============================================================

function SummaryStrip({ totals }) {
  const { t } = useLanguage();

  const cards = [
    {
      id: "units",
      label: t("reports.stockMovement"),
      value: `${totals.unitsSold} ${t("reports.units")}`,
      icon: Boxes,
      accent: "navy",
    },
    {
      id: "revenue",
      label: t("reports.totalRevenue"),
      value: currencyFormatter.format(totals.totalRevenue),
      icon: DollarSign,
      accent: "emerald",
    },
    {
      id: "profit",
      label: t("reports.totalProfit"),
      value: currencyFormatter.format(totals.totalProfit),
      icon: TrendingUp,
      accent: "amber",
    },
  ];

  const accentStyles = {
    emerald: "bg-emerald-50 text-emerald-600",
    navy: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
// SALE STATUS BADGE
// ============================================================

function SaleStatusBadge({ status }) {
  const { t } = useLanguage();
  const normalized = (status || "").toLowerCase();

  const config =
    {
      completed: {
        label: t("reports.statusCompleted"),
        classes: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
      },
      returned: {
        label: t("reports.statusReturned"),
        classes: "bg-slate-100 text-slate-700 ring-slate-500/20",
      },
      damaged: {
        label: t("reports.statusDamaged"),
        classes: "bg-amber-50 text-amber-700 ring-amber-600/20",
      },
    }[normalized] || { label: status, classes: "bg-slate-50 text-slate-600 ring-slate-500/20" };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${config.classes}`}
    >
      {config.label}
    </span>
  );
}

// ============================================================
// ITEMIZED SALES TABLE (individual sold items, never grouped)
// ============================================================

function TransactionsTable({ items, busySaleId, onReturn, onEdit, onDamage }) {
  const { t } = useLanguage();

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">{t("common.date")}</th>
              <th className="px-5 py-3">{t("reports.product")}</th>
              <th className="px-5 py-3">{t("reports.quantity")}</th>
              <th className="px-5 py-3">{t("reports.unitPrice")}</th>
              <th className="px-5 py-3">{t("reports.total")}</th>
              <th className="px-5 py-3">{t("reports.profit")}</th>
              <th className="px-5 py-3">{t("common.status")}</th>
              <th className="px-5 py-3 text-right">{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const isActive = item.status === "Completed";
              const isBusy = busySaleId === item.id;
              const dateTime = item.saleDate
                ? new Date(item.saleDate).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : "—";

              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 whitespace-nowrap text-slate-500">{dateTime}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-900">
                    {item.productName}
                    {item.skuCode && (
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        ({item.skuCode})
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{item.quantity}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-slate-600">
                    {currencyFormatter.format(Number(item.salePrice))}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-900">
                    {currencyFormatter.format(Number(item.totalAmount))}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap font-medium text-emerald-700">
                    {currencyFormatter.format(Number(item.calculatedProfit))}
                  </td>
                  <td className="px-5 py-3.5">
                    <SaleStatusBadge status={item.status} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      {!isActive ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onReturn(item)}
                            title={t("reports.returnAction")}
                            aria-label={`${t("reports.returnAction")} ${item.productName}`}
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            title={t("reports.editAction")}
                            aria-label={`${t("reports.editAction")} ${item.productName}`}
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDamage(item)}
                            title={t("reports.damageAction")}
                            aria-label={`${t("reports.damageAction")} ${item.productName}`}
                            className="rounded-md p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                          >
                            <AlertOctagon className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================
// EDIT TRANSACTION MODAL
// ============================================================

function EditSaleModal({ sale, onClose, onSubmit, isSubmitting, formError }) {
  const { t } = useLanguage();
  const [quantity, setQuantity] = useState(String(sale.quantity));
  const [salePrice, setSalePrice] = useState(String(sale.salePrice));

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ quantity: Number(quantity), sale_price: Number(salePrice) });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {t("reports.editSaleModalTitle")}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t("common.close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4">
            {formError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <p className="mb-3 text-sm font-medium text-slate-900">{sale.productName}</p>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("reports.editQuantityField")}
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("reports.editSalePriceField")}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("common.saveChanges")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// MAIN REPORTS PAGE
// ============================================================

export default function Reports() {
  const { t } = useLanguage();

  const [activePeriod, setActivePeriod] = useState("daily");
  const [customDate, setCustomDate] = useState("");
  const [reportData, setReportData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  // Bumped after a row action succeeds to re-run the fetch effect below.
  const [refreshToken, setRefreshToken] = useState(0);

  const [busySaleId, setBusySaleId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [editingSale, setEditingSale] = useState(null);
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);
  const [editError, setEditError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function loadReport() {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ period: activePeriod });
        if (customDate) params.set("date", customDate);

        const response = await apiFetch(`${REPORTS_ENDPOINT}?${params.toString()}`);
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }
        const json = await response.json();
        if (!json.success || !json.data) {
          throw new Error(json.message || "API returned an unexpected response.");
        }
        if (!isCancelled) setReportData(json.data);
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch report:", err);
          setError(`Couldn't load report data. Make sure the backend is reachable at ${API_BASE_URL}.`);
          setReportData(null);
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    loadReport();
    return () => {
      isCancelled = true;
    };
  }, [activePeriod, customDate, refreshToken]);

  function selectPeriod(period) {
    setActivePeriod(period);
    setCustomDate("");
  }

  async function handleReturn(item) {
    if (!window.confirm(t("reports.confirmReturn"))) return;

    setBusySaleId(item.id);
    setActionError(null);
    try {
      const response = await apiFetch(`${SALES_ENDPOINT}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sale_id: item.id }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Failed to return this sale.");
      }
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusySaleId(null);
    }
  }

  async function handleDamage(item) {
    if (!window.confirm(t("reports.confirmDamage"))) return;

    setBusySaleId(item.id);
    setActionError(null);
    try {
      const response = await apiFetch(`${SALES_ENDPOINT}/damage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sale_id: item.id }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Failed to mark this sale as damaged.");
      }
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusySaleId(null);
    }
  }

  function openEditModal(item) {
    setEditingSale(item);
    setEditError(null);
  }

  function closeEditModal() {
    setEditingSale(null);
    setEditError(null);
  }

  async function handleEditSubmit(payload) {
    setIsEditSubmitting(true);
    setEditError(null);
    try {
      const response = await apiFetch(`${SALES_ENDPOINT}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sale_id: editingSale.id, ...payload }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Failed to update this sale.");
      }
      closeEditModal();
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setIsEditSubmitting(false);
    }
  }

  const todayValue = toDateInputValue(new Date());
  const activeFilterLabel = customDate
    ? dayFormatter.format(new Date(`${customDate}T00:00:00`))
    : t(PERIOD_LABEL_KEYS[activePeriod]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-1 sm:mb-8">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          {t("reports.title")}
        </h1>
        <p className="text-sm text-slate-500">{t("reports.subtitle")}</p>
      </div>

      {/* Period tabs + custom date picker */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm sm:w-fit">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => selectPeriod(tab.key)}
              className={`flex flex-1 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors sm:flex-none ${
                activePeriod === tab.key && !customDate
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <Calendar className="h-4 w-4 text-slate-400" />
            {t("reports.customDateLabel")}
          </label>
          <input
            type="date"
            value={customDate}
            max={todayValue}
            onChange={(e) => setCustomDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
          />
          {customDate && (
            <button
              type="button"
              onClick={() => setCustomDate("")}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              {t("reports.clearDate")}
            </button>
          )}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionError && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Loading state */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center gap-2 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">{t("reports.loadingReport")}</span>
        </div>
      ) : reportData ? (
        <div className="flex flex-col gap-6">
          <SummaryStrip
            totals={{
              unitsSold: reportData.stats.unitsSold,
              totalRevenue: reportData.stats.revenue,
              totalProfit: reportData.stats.profit,
            }}
          />

          <div>
            <p className="mb-3 text-sm text-slate-500">
              {t("reports.transactionsForDate")} {activeFilterLabel}
            </p>

            {reportData.items.length > 0 ? (
              <TransactionsTable
                items={reportData.items}
                busySaleId={busySaleId}
                onReturn={handleReturn}
                onEdit={openEditModal}
                onDamage={handleDamage}
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-16 text-slate-400">
                <ClipboardList className="h-8 w-8" />
                <p className="text-sm font-medium">{t("reports.noSalesThisPeriod")}</p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {editingSale && (
        <EditSaleModal
          sale={editingSale}
          onClose={closeEditModal}
          onSubmit={handleEditSubmit}
          isSubmitting={isEditSubmitting}
          formError={editError}
        />
      )}
    </main>
  );
}
