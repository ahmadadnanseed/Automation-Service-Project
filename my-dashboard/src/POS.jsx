import { useState, useEffect, useMemo, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  ScanLine,
  ClipboardCheck,
  Plus,
  Minus,
  Trash2,
  X,
  Car,
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShoppingCart,
  PackageX,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";
import ProductImage from "./components/ProductImage";

// ============================================================
// CONFIG
// ============================================================

const PRODUCTS_ENDPOINT = `${API_BASE_URL}/api/products`;
const SALES_ENDPOINT = `${API_BASE_URL}/api/sales`;

const CONDITION_TABS = [
  { value: "New", labelKey: "pos.new" },
  { value: "Used", labelKey: "pos.used" },
];

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const QR_SCAN_COOLDOWN_MS = 2000;

// ============================================================
// QR SCANNER MODAL
// ============================================================

const QR_READER_ELEMENT_ID = "pos-qr-reader";

function QRScannerModal({ onDecode, onClose }) {
  const { t } = useLanguage();
  const [cameraError, setCameraError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const lastScanRef = useRef({ text: null, at: 0 });
  const scannerRef = useRef(null);

  // `onDecode` is a fresh function identity on every parent render (it's
  // recreated each time POS re-renders, e.g. right after a scan updates the
  // cart). Reading it through a ref — updated here without ever tearing
  // anything down — lets the effect below depend on nothing and mount the
  // camera exactly once per modal open, instead of restarting the whole
  // camera stream after every single successful scan.
  const onDecodeRef = useRef(onDecode);
  useEffect(() => {
    onDecodeRef.current = onDecode;
  }, [onDecode]);

  useEffect(() => {
    const scanner = new Html5Qrcode(QR_READER_ELEMENT_ID);
    scannerRef.current = scanner;

    const startPromise = scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScanRef.current.text === decodedText &&
            now - lastScanRef.current.at < QR_SCAN_COOLDOWN_MS
          ) {
            return; // ignore rapid duplicate scans of the same code
          }
          lastScanRef.current = { text: decodedText, at: now };
          setFeedback(onDecodeRef.current(decodedText));
        },
        () => {
          // per-frame "no QR found" — expected constantly, not an error
        }
      )
      .catch((err) => {
        setCameraError(
          err?.message || "Couldn't access the camera. Check camera permissions and try again."
        );
      });

    return () => {
      // start() may still be pending when the modal closes (e.g. the user
      // dismisses it while the browser's camera-permission prompt is still
      // up). Calling stop() before start() has settled is exactly what
      // throws "Cannot stop, scanner is not running or paused." Waiting for
      // it to settle first — the .catch above means it always resolves,
      // never rejects — then checking isScanning avoids that race entirely.
      startPromise.then(async () => {
        const activeScanner = scannerRef.current;
        if (!activeScanner) return;

        try {
          if (activeScanner.isScanning) {
            await activeScanner.stop();
          }
        } catch (err) {
          console.warn("Scanner stop ignored safely:", err);
        } finally {
          try {
            activeScanner.clear();
          } catch {
            // ignore — element may already be gone
          }
        }
      });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{t("pos.scanQrModalTitle")}</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t("common.close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {cameraError ? (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{cameraError}</span>
            </div>
          ) : (
            <>
              <div
                id={QR_READER_ELEMENT_ID}
                className="overflow-hidden rounded-lg bg-slate-900"
              />
              <p className="mt-3 text-center text-xs text-slate-400">
                {t("pos.scanQrHint")}
              </p>
            </>
          )}

          {feedback && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-lg p-3 text-sm ${
                feedback.ok
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// QUANTITY SELECTOR MODAL
// ============================================================

function QuantityModal({ product, initialQuantity, onConfirm, onClose }) {
  const { t } = useLanguage();
  const [quantity, setQuantity] = useState(initialQuantity);
  const maxQuantity = product.stock_quantity;

  function adjust(delta) {
    setQuantity((prev) => Math.min(maxQuantity, Math.max(1, prev + delta)));
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{t("pos.addToCartModalTitle")}</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t("common.close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <p className="font-medium text-slate-900">{product.name}</p>
          <p className="mt-0.5 text-sm text-slate-500">
            {currencyFormatter.format(Number(product.sale_price) || 0)} · {maxQuantity} {t("pos.inStockSuffix")}
          </p>

          <div className="mt-5 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => adjust(-1)}
              disabled={quantity <= 1}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-16 text-center text-2xl font-semibold text-slate-900">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => adjust(1)}
              disabled={quantity >= maxQuantity}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-4 text-center text-sm text-slate-500">
            {t("pos.lineTotal")}{" "}
            <span className="font-semibold text-slate-900">
              {currencyFormatter.format((Number(product.sale_price) || 0) * quantity)}
            </span>
          </p>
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
            type="button"
            onClick={() => onConfirm(quantity)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {t("pos.addToCart")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// CLOSEOUT MODAL
// ============================================================

function CloseoutModal({ onClose, onCompleted }) {
  const { t } = useLanguage();
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    apiFetch(`${SALES_ENDPOINT}/today`)
      .then((res) => res.json())
      .then((json) => {
        if (isCancelled) return;
        if (!json.success || !json.data || typeof json.data !== "object") {
          throw new Error(json.message || "Unexpected response.");
        }
        setSummary(json.data);
      })
      .catch((err) => {
        if (!isCancelled) setError(err.message || "Failed to load today's summary.");
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  async function handleCompleteCloseout() {
    setIsClosing(true);
    setError(null);

    try {
      const res = await apiFetch(`${SALES_ENDPOINT}/closeout`, { method: "POST" });
      const json = await res.json();

      if (!res.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Failed to complete closeout.");
      }

      setSummary(json.data);
      setIsDone(true);
      onCompleted();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsClosing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {t("pos.closeoutModalTitle")}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t("common.close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">{t("pos.loadingTodaysTotals")}</span>
            </div>
          ) : (
            summary && (
              <div className="grid grid-cols-1 gap-3">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">{t("pos.totalCashCollected")}</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {currencyFormatter.format(summary.totalCash)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t("pos.totalSales")}</p>
                    <p className="mt-1 text-xl font-semibold text-slate-900">
                      {summary.salesCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t("pos.netProfit")}</p>
                    <p className="mt-1 text-xl font-semibold text-emerald-700">
                      {currencyFormatter.format(summary.totalProfit)}
                    </p>
                  </div>
                </div>
              </div>
            )
          )}

          {isDone && (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
              <span>{t("pos.closeoutComplete")}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            {isDone ? t("pos.close") : t("common.cancel")}
          </button>
          {!isDone && (
            <button
              type="button"
              onClick={handleCompleteCloseout}
              disabled={isLoading || isClosing}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isClosing && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("pos.completeCloseoutBtn")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// PRODUCT CARD (POS grid)
// ============================================================

function POSProductCard({ product, onSelect }) {
  const { t } = useLanguage();
  const outOfStock = Number(product.stock_quantity) <= 0;

  return (
    <button
      type="button"
      onClick={() => !outOfStock && onSelect(product)}
      disabled={outOfStock}
      className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
    >
      <div className="mb-2 flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-50">
        <ProductImage
          src={product.image_url}
          alt={product.name}
          className="h-full w-full object-cover"
          iconClassName="h-6 w-6 text-slate-300"
        />
      </div>

      <p className="line-clamp-2 text-sm font-semibold text-slate-900">{product.name}</p>

      {product.car_model && (
        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
          <Car className="h-3 w-3" />
          {product.car_model}
        </p>
      )}

      <div className="mt-2 flex items-center gap-1.5">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
            product.item_condition === "Used"
              ? "bg-amber-50 text-amber-700"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {product.item_condition === "Used" ? t("common.used") : t("common.new")}
        </span>
      </div>

      <div className="mt-3 flex w-full items-end justify-between">
        <span className="text-lg font-semibold text-slate-900">
          {currencyFormatter.format(Number(product.sale_price) || 0)}
        </span>
        <span className={`text-xs ${outOfStock ? "text-rose-600" : "text-slate-400"}`}>
          {outOfStock ? t("pos.outOfStock") : `${product.stock_quantity} ${t("pos.leftSuffix")}`}
        </span>
      </div>
    </button>
  );
}

// ============================================================
// CART PANEL
// ============================================================

function CartPanel({ cart, onIncrement, onDecrement, onRemove, onCheckout, isCheckingOut, checkoutError }) {
  const { t } = useLanguage();
  const total = cart.reduce((sum, item) => sum + item.salePrice * item.quantity, 0);

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-20">
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
        <ShoppingCart className="h-4 w-4 text-slate-500" />
        <h3 className="text-base font-semibold text-slate-900">{t("pos.currentSale")}</h3>
        <span className="ml-auto text-xs text-slate-400">
          {cart.length} {cart.length === 1 ? t("pos.itemSuffix") : t("pos.itemsSuffix")}
        </span>
      </div>

      {cart.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-400">
          {t("pos.cartEmpty")}
        </p>
      ) : (
        <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
          {cart.map((item) => (
            <div key={item.productId} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                <p className="text-xs text-slate-400">
                  {currencyFormatter.format(item.salePrice)} {t("pos.each")}
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => onDecrement(item.productId)}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-medium text-slate-900">
                  {item.quantity}
                </span>
                <button
                  onClick={() => onIncrement(item.productId)}
                  disabled={item.quantity >= item.stockQuantity}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <span className="w-16 flex-shrink-0 text-right text-sm font-semibold text-slate-900">
                {currencyFormatter.format(item.salePrice * item.quantity)}
              </span>

              <button
                onClick={() => onRemove(item.productId)}
                className="flex-shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Remove ${item.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-slate-100 px-5 py-4">
        {checkoutError && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium text-slate-500">{t("pos.total")}</span>
          <span className="text-xl font-semibold text-slate-900">
            {currencyFormatter.format(total)}
          </span>
        </div>

        <button
          type="button"
          onClick={onCheckout}
          disabled={cart.length === 0 || isCheckingOut}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {isCheckingOut && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("pos.completeSale")}
        </button>
      </div>
    </div>
  );
}

// ============================================================
// MAIN POS PAGE
// ============================================================

export default function POS() {
  const { t } = useLanguage();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [conditionTab, setConditionTab] = useState("New");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [carModelFilter, setCarModelFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [cart, setCart] = useState([]);
  const [pendingProduct, setPendingProduct] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCloseoutOpen, setIsCloseoutOpen] = useState(false);

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState(null);

  async function fetchProducts() {
    try {
      setIsLoading(true);
      setError(null);

      const response = await apiFetch(PRODUCTS_ENDPOINT);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const json = await response.json();
      if (!json.success || !Array.isArray(json.data)) {
        throw new Error(json.message || "API returned an unexpected response.");
      }

      setProducts(json.data);
    } catch (err) {
      console.error("Failed to fetch products:", err);
      setError(`Couldn't load products. Make sure the backend is reachable at ${API_BASE_URL}.`);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    Promise.resolve().then(() => fetchProducts());
  }, []);

  const productsInTab = useMemo(
    () => products.filter((p) => (p.item_condition || "New") === conditionTab),
    [products, conditionTab]
  );

  const categories = useMemo(
    () => [...new Set(productsInTab.map((p) => p.category).filter(Boolean))].sort(),
    [productsInTab]
  );

  const carModels = useMemo(
    () => [...new Set(productsInTab.map((p) => p.car_model).filter(Boolean))].sort(),
    [productsInTab]
  );

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return productsInTab.filter((p) => {
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        (p.sku_code || "").toLowerCase().includes(term) ||
        (p.car_model || "").toLowerCase().includes(term);
      const matchesCategory = categoryFilter === "all" || p.category === categoryFilter;
      const matchesCarModel = carModelFilter === "all" || p.car_model === carModelFilter;
      return matchesSearch && matchesCategory && matchesCarModel;
    });
  }, [productsInTab, searchTerm, categoryFilter, carModelFilter]);

  function addToCart(product, quantity) {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        const newQuantity = Math.min(product.stock_quantity, existing.quantity + quantity);
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: newQuantity } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          salePrice: Number(product.sale_price) || 0,
          stockQuantity: product.stock_quantity,
          quantity,
        },
      ];
    });
  }

  function handleSelectProduct(product) {
    setPendingProduct(product);
  }

  function handleConfirmQuantity(quantity) {
    addToCart(pendingProduct, quantity);
    setPendingProduct(null);
  }

  function handleScanDecode(decodedText) {
    const product = products.find((p) => p.sku_code === decodedText);

    if (!product) {
      return { ok: false, message: `No product found for code: ${decodedText}` };
    }
    if (Number(product.stock_quantity) <= 0) {
      return { ok: false, message: `"${product.name}" is out of stock.` };
    }

    addToCart(product, 1);
    return { ok: true, message: `Added: ${product.name}` };
  }

  function handleIncrement(productId) {
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.min(item.stockQuantity, item.quantity + 1) }
          : item
      )
    );
  }

  function handleDecrement(productId) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId ? { ...item, quantity: item.quantity - 1 } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function handleRemove(productId) {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }

  async function handleCheckout() {
    setIsCheckingOut(true);
    setCheckoutError(null);
    setCheckoutSuccess(null);

    try {
      const response = await apiFetch(SALES_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
        }),
      });

      const json = await response.json();

      if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Failed to complete sale.");
      }

      setCart([]);
      setCheckoutSuccess(
        `Sale complete — ${currencyFormatter.format(json.data.totalAmount)} collected.`
      );
      fetchProducts(); // refresh stock levels shown in the grid
    } catch (err) {
      setCheckoutError(err.message);
    } finally {
      setIsCheckingOut(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header + top actions */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {t("pos.title")}
          </h1>
          <p className="text-sm text-slate-500">{t("pos.subtitle")}</p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setIsScannerOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ScanLine className="h-4 w-4" />
            {t("pos.scanQrCode")}
          </button>
          <button
            onClick={() => setIsCloseoutOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ClipboardCheck className="h-4 w-4" />
            {t("pos.closeout")}
          </button>
        </div>
      </div>

      {checkoutSuccess && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{checkoutSuccess}</span>
        </div>
      )}

      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left: filters + product grid */}
        <div>
          {/* Condition tabs */}
          <div className="mb-4 flex w-fit gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {CONDITION_TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => {
                  setConditionTab(tab.value);
                  setCategoryFilter("all");
                  setCarModelFilter("all");
                }}
                className={`flex items-center justify-center rounded-md px-5 py-2 text-sm font-medium transition-colors ${
                  conditionTab === tab.value
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100"
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>

          {/* Search + sub-filters */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("pos.searchPlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 sm:w-48"
            >
              <option value="all">{t("common.allCategories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={carModelFilter}
              onChange={(e) => setCarModelFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 sm:w-48"
            >
              <option value="all">{t("pos.allCarModels")}</option>
              {carModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Product grid */}
          {isLoading ? (
            <div className="flex h-40 items-center justify-center gap-2 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm font-medium">{t("pos.loadingProducts")}</span>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => (
                <POSProductCard
                  key={product.id}
                  product={product}
                  onSelect={handleSelectProduct}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-16 text-slate-400">
              <PackageX className="h-8 w-8" />
              <p className="text-sm font-medium">{t("pos.noProductsMatchFilter")}</p>
            </div>
          )}
        </div>

        {/* Right: cart panel */}
        <CartPanel
          cart={cart}
          onIncrement={handleIncrement}
          onDecrement={handleDecrement}
          onRemove={handleRemove}
          onCheckout={handleCheckout}
          isCheckingOut={isCheckingOut}
          checkoutError={checkoutError}
        />
      </div>

      {pendingProduct && (
        <QuantityModal
          product={pendingProduct}
          initialQuantity={1}
          onConfirm={handleConfirmQuantity}
          onClose={() => setPendingProduct(null)}
        />
      )}

      {isScannerOpen && (
        <QRScannerModal onDecode={handleScanDecode} onClose={() => setIsScannerOpen(false)} />
      )}

      {isCloseoutOpen && (
        <CloseoutModal
          onClose={() => setIsCloseoutOpen(false)}
          onCompleted={() => setCart([])}
        />
      )}
    </main>
  );
}
