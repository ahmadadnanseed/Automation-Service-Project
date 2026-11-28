import { useState, useEffect, useMemo } from "react";
import {
  Plus,
  X,
  Pencil,
  CheckCircle2,
  Clock3,
  FileText,
  Wallet,
  Users,
  FileClock,
  Loader2,
  AlertTriangle,
  ClipboardList,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";

// ============================================================
// CONFIG
// ============================================================

const INVOICES_ENDPOINT = `${API_BASE_URL}/api/invoices`;

const PAID_BY_OPTIONS = ["Ahmad", "Partner"];
const STATUS_OPTIONS = ["Pending", "Paid"];

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDate(value) {
  if (!value) return "—";
  return dateFormatter.format(new Date(`${value}T00:00:00`));
}

const EMPTY_FORM = {
  invoice_number: "",
  supplier_name: "",
  total_cost: "",
  paid_by: "Ahmad",
  invoice_date: "",
  status: "Pending",
};

// ============================================================
// STATUS BADGE
// ============================================================

function StatusBadge({ status }) {
  const { t } = useLanguage();
  const isPaid = status === "Paid";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        isPaid
          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
          : "bg-amber-50 text-amber-700 ring-amber-600/20"
      }`}
    >
      {isPaid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
      {isPaid ? t("invoices.paid") : t("invoices.pending")}
    </span>
  );
}

// ============================================================
// SUMMARY CARDS
// ============================================================

function SummaryCards({ invoices }) {
  const { t } = useLanguage();
  const totals = useMemo(() => {
    return invoices.reduce(
      (acc, inv) => {
        const cost = Number(inv.total_cost) || 0;
        acc.totalPurchases += cost;
        if (inv.status === "Paid") {
          if (inv.paid_by === "Ahmad") acc.paidByAhmad += cost;
          if (inv.paid_by === "Partner") acc.paidByPartner += cost;
        }
        if (inv.status === "Pending") acc.pendingCount += 1;
        return acc;
      },
      { totalPurchases: 0, paidByAhmad: 0, paidByPartner: 0, pendingCount: 0 }
    );
  }, [invoices]);

  const cards = [
    {
      id: "purchases",
      label: t("invoices.totalPurchases"),
      value: currencyFormatter.format(totals.totalPurchases),
      icon: FileText,
      accent: "navy",
    },
    {
      id: "ahmad",
      label: t("invoices.totalPaidByAhmad"),
      value: currencyFormatter.format(totals.paidByAhmad),
      icon: Wallet,
      accent: "emerald",
    },
    {
      id: "partner",
      label: t("invoices.totalPaidByPartner"),
      value: currencyFormatter.format(totals.paidByPartner),
      icon: Users,
      accent: "emerald",
    },
    {
      id: "pending",
      label: t("invoices.pendingInvoices"),
      value: `${totals.pendingCount}`,
      icon: FileClock,
      accent: "amber",
    },
  ];

  const accentStyles = {
    emerald: "bg-emerald-50 text-emerald-600",
    navy: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-600",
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
// INVOICE TABLE (desktop) + CARDS (mobile)
// ============================================================

function InvoiceTable({ invoices, onEdit, onMarkPaid, markingId }) {
  const { t } = useLanguage();
  return (
    <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:block">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-5 py-3">{t("invoices.invoiceNumber")}</th>
            <th className="px-5 py-3">{t("invoices.supplier")}</th>
            <th className="px-5 py-3">{t("invoices.totalCost")}</th>
            <th className="px-5 py-3">{t("invoices.paidBy")}</th>
            <th className="px-5 py-3">{t("common.date")}</th>
            <th className="px-5 py-3">{t("common.status")}</th>
            <th className="px-5 py-3 text-right">{t("common.actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoices.map((inv) => (
            <tr key={inv.id} className="hover:bg-slate-50">
              <td className="px-5 py-3.5 font-medium text-slate-900">{inv.invoice_number}</td>
              <td className="px-5 py-3.5 text-slate-600">{inv.supplier_name || "—"}</td>
              <td className="px-5 py-3.5 font-medium text-slate-900">
                {currencyFormatter.format(Number(inv.total_cost) || 0)}
              </td>
              <td className="px-5 py-3.5 text-slate-600">{inv.paid_by}</td>
              <td className="px-5 py-3.5 text-slate-600">{formatDate(inv.invoice_date)}</td>
              <td className="px-5 py-3.5">
                <StatusBadge status={inv.status} />
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center justify-end gap-1">
                  {inv.status === "Pending" && (
                    <button
                      onClick={() => onMarkPaid(inv)}
                      disabled={markingId === inv.id}
                      className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      {markingId === inv.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {t("invoices.markAsPaid")}
                    </button>
                  )}
                  <button
                    onClick={() => onEdit(inv)}
                    className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                    aria-label={`Edit ${inv.invoice_number}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InvoiceCards({ invoices, onEdit, onMarkPaid, markingId }) {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 gap-3 sm:hidden">
      {invoices.map((inv) => (
        <div
          key={inv.id}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {inv.invoice_number}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {inv.supplier_name || t("invoices.noSupplier")}
              </p>
            </div>
            <StatusBadge status={inv.status} />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-400">{t("invoices.totalCost")}</p>
              <p className="font-semibold text-slate-900">
                {currencyFormatter.format(Number(inv.total_cost) || 0)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">{t("invoices.paidBy")}</p>
              <p className="font-semibold text-slate-900">{inv.paid_by}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">{t("invoices.invoiceDateField")}</p>
              <p className="font-semibold text-slate-900">{formatDate(inv.invoice_date)}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-1 border-t border-slate-100 pt-3">
            {inv.status === "Pending" && (
              <button
                onClick={() => onMarkPaid(inv)}
                disabled={markingId === inv.id}
                className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
              >
                {markingId === inv.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {t("invoices.markAsPaid")}
              </button>
            )}
            <button
              onClick={() => onEdit(inv)}
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Edit ${inv.invoice_number}`}
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// ADD / EDIT INVOICE MODAL
// ============================================================

function InvoiceModal({ initialData, onClose, onSubmit, isSubmitting, formError }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(initialData);
  const isEditMode = Boolean(initialData.id);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit(form);
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {isEditMode ? t("invoices.editInvoiceModalTitle") : t("invoices.addInvoiceModalTitle")}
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
          <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
            {formError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.invoiceNumberField")}
                </label>
                <input
                  type="text"
                  required
                  value={form.invoice_number}
                  onChange={(e) => handleChange("invoice_number", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="e.g. INV-1001"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.supplierNameField")}
                </label>
                <input
                  type="text"
                  value={form.supplier_name}
                  onChange={(e) => handleChange("supplier_name", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="e.g. Acme Supplies"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.totalCostField")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.total_cost}
                  onChange={(e) => handleChange("total_cost", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.invoiceDateField")}
                </label>
                <input
                  type="date"
                  required
                  value={form.invoice_date}
                  onChange={(e) => handleChange("invoice_date", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.paidByField")}
                </label>
                <div className="flex rounded-lg border border-slate-300 p-1">
                  {PAID_BY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleChange("paid_by", option)}
                      className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                        form.paid_by === option
                          ? "bg-slate-900 text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("invoices.statusField")}
                </label>
                <div className="flex rounded-lg border border-slate-300 p-1">
                  {STATUS_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleChange("status", option)}
                      className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                        form.status === option
                          ? option === "Paid"
                            ? "bg-emerald-600 text-white"
                            : "bg-amber-500 text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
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
              {isEditMode ? t("common.saveChanges") : t("invoices.addInvoiceBtn")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// MAIN INVOICES PAGE
// ============================================================

export default function Invoices() {
  const { t } = useLanguage();
  const [invoices, setInvoices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [markingId, setMarkingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function fetchInvoices() {
      try {
        setIsLoading(true);
        setError(null);

        const response = await apiFetch(INVOICES_ENDPOINT);
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const json = await response.json();
        if (!json.success || !Array.isArray(json.data)) {
          throw new Error(json.message || "API returned an unexpected response.");
        }

        if (!isCancelled) {
          setInvoices(json.data);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch invoices:", err);
          setError(
            `Couldn't load invoices. Make sure the backend is reachable at ${API_BASE_URL}.`
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchInvoices();

    return () => {
      isCancelled = true;
    };
  }, []);

  function openAddModal() {
    setEditingInvoice(null);
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(invoice) {
    setEditingInvoice(invoice);
    setFormError(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingInvoice(null);
    setFormError(null);
  }

  async function handleSubmit(form) {
    setIsSubmitting(true);
    setFormError(null);

    const payload = {
      invoice_number: form.invoice_number.trim(),
      supplier_name: form.supplier_name.trim() || null,
      total_cost: form.total_cost === "" ? null : Number(form.total_cost),
      paid_by: form.paid_by,
      invoice_date: form.invoice_date,
      status: form.status,
    };

    const isEditMode = Boolean(editingInvoice);
    const url = isEditMode ? `${INVOICES_ENDPOINT}/${editingInvoice.id}` : INVOICES_ENDPOINT;
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await apiFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await response.json();

      if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Received an unexpected response while saving the invoice.");
      }

      if (isEditMode) {
        setInvoices((prev) =>
          prev.map((inv) => (inv.id === json.data.id ? json.data : inv))
        );
      } else {
        setInvoices((prev) => [json.data, ...prev]);
      }

      closeModal();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMarkPaid(invoice) {
    setMarkingId(invoice.id);
    setActionError(null);

    try {
      const response = await apiFetch(`${INVOICES_ENDPOINT}/${invoice.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Paid" }),
      });

      const json = await response.json();

      if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Received an unexpected response while updating the invoice.");
      }

      setInvoices((prev) =>
        prev.map((inv) => (inv.id === json.data.id ? json.data : inv))
      );
    } catch (err) {
      setActionError(err.message);
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {t("invoices.title")}
          </h1>
          <p className="text-sm text-slate-500">
            {invoices.length} {invoices.length === 1 ? t("invoices.invoiceTracked") : t("invoices.invoicesTracked")}
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          {t("invoices.addInvoice")}
        </button>
      </div>

      {/* Summary cards */}
      <div className="mb-6">
        <SummaryCards invoices={invoices} />
      </div>

      {/* Error banners */}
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
          <span className="text-sm font-medium">{t("invoices.loadingInvoices")}</span>
        </div>
      ) : invoices.length > 0 ? (
        <>
          <InvoiceTable
            invoices={invoices}
            onEdit={openEditModal}
            onMarkPaid={handleMarkPaid}
            markingId={markingId}
          />
          <InvoiceCards
            invoices={invoices}
            onEdit={openEditModal}
            onMarkPaid={handleMarkPaid}
            markingId={markingId}
          />
        </>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-16 text-slate-400">
          <ClipboardList className="h-8 w-8" />
          <p className="text-sm font-medium">
            {t("invoices.noInvoicesYet")}
          </p>
        </div>
      )}

      {isModalOpen && (
        <InvoiceModal
          initialData={
            editingInvoice
              ? {
                  id: editingInvoice.id,
                  invoice_number: editingInvoice.invoice_number || "",
                  supplier_name: editingInvoice.supplier_name || "",
                  total_cost: editingInvoice.total_cost ?? "",
                  paid_by: editingInvoice.paid_by || "Ahmad",
                  invoice_date: editingInvoice.invoice_date || "",
                  status: editingInvoice.status || "Pending",
                }
              : EMPTY_FORM
          }
          onClose={closeModal}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          formError={formError}
        />
      )}
    </main>
  );
}
