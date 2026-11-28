import { useState, useEffect, useMemo, useRef } from "react";
import QRCode from "qrcode";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  Boxes,
  RefreshCw,
  Printer,
  Car,
  QrCode as QrCodeIcon,
  Upload,
  Camera,
  AlertOctagon,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";
import ProductImage from "./components/ProductImage";

// ============================================================
// CONFIG
// ============================================================

const PRODUCTS_ENDPOINT = `${API_BASE_URL}/api/products`;

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const CONDITION_OPTIONS = [
  { value: "New", label: "New / جديد" },
  { value: "Used", label: "Used / مستعمل" },
];

// e.g. "AUTO-7K2F9Q" — short, unique-enough prefix code; the backend's SKU
// uniqueness constraint (409 on collision) is the real safety net.
function generateSkuCode() {
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `AUTO-${suffix}`;
}

function createEmptyForm() {
  return {
    sku_code: generateSkuCode(),
    name: "",
    category: "",
    item_condition: "New",
    car_model: "",
    cost_price: "",
    sale_price: "",
    stock_quantity: "",
    min_stock_level: "",
  };
}

// Downscales/re-encodes any image (uploaded file or camera capture) to a
// reasonable max dimension + JPEG quality before it's uploaded — raw
// phone-camera photos can be several MB. This is purely an in-browser step:
// the result is converted back to a real file and sent as multipart/form-data
// (see dataUrlToFile below), never stored as a base64 string anywhere.
const IMAGE_MAX_DIMENSION = 1024;
const IMAGE_JPEG_QUALITY = 0.82;

function resizeImageDataUrl(sourceDataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, IMAGE_MAX_DIMENSION / Math.max(img.width, img.height));
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      resolve(canvas.toDataURL("image/jpeg", IMAGE_JPEG_QUALITY));
    };
    img.onerror = () => reject(new Error("Couldn't read the selected image."));
    img.src = sourceDataUrl;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Couldn't read the selected file."));
    reader.readAsDataURL(file);
  });
}

async function dataUrlToFile(dataUrl, filename) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type });
}

function handlePrintQr(product) {
  const printWindow = window.open("", "_blank", "width=420,height=520");
  if (!printWindow) return;

  printWindow.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${product.sku_code || product.name}</title>
        <style>
          body { font-family: sans-serif; display: flex; flex-direction: column;
                 align-items: center; justify-content: center; padding: 24px; }
          img { width: 220px; height: 220px; }
          p { margin: 4px 0; text-align: center; }
          .sku { font-weight: 600; font-size: 16px; margin-top: 12px; }
          .name { color: #64748b; font-size: 13px; }
        </style>
      </head>
      <body>
        <img src="${product.qr_code_data}" alt="QR code" />
        <p class="sku">${product.sku_code || ""}</p>
        <p class="name">${product.name}</p>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

// ============================================================
// CAMERA CAPTURE MODAL
// ============================================================

function ImageCaptureModal({ onCapture, onClose }) {
  const { t } = useLanguage();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraError, setCameraError] = useState(null);
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((stream) => {
        if (isCancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setCameraError(err?.message || t("inventory.cameraError"));
        }
      });

    return () => {
      isCancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleCapture() {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    setSnapshot(canvas.toDataURL("image/jpeg", 0.9));
  }

  async function handleUsePhoto() {
    const resized = await resizeImageDataUrl(snapshot);
    onCapture(resized);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{t("inventory.cameraModalTitle")}</h2>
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
          ) : snapshot ? (
            <img src={snapshot} alt="Captured preview" className="w-full rounded-lg" />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-lg bg-slate-900"
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            {t("common.cancel")}
          </button>
          {!cameraError &&
            (snapshot ? (
              <>
                <button
                  type="button"
                  onClick={() => setSnapshot(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  {t("inventory.cameraRetake")}
                </button>
                <button
                  type="button"
                  onClick={handleUsePhoto}
                  className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  {t("inventory.cameraUsePhoto")}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleCapture}
                className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Camera className="h-4 w-4" />
                {t("inventory.cameraCapture")}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STOCK BADGE
// ============================================================

function StockBadge({ stockQuantity, minStockLevel }) {
  const { t } = useLanguage();
  const isLow = Number(stockQuantity) <= Number(minStockLevel ?? 0);

  const classes = isLow
    ? "bg-rose-50 text-rose-700 ring-rose-600/20"
    : "bg-emerald-50 text-emerald-700 ring-emerald-600/20";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      {isLow ? t("inventory.lowStock") : t("inventory.inStock")}
    </span>
  );
}

// ============================================================
// CONDITION BADGE
// ============================================================

function ConditionBadge({ condition }) {
  const { t } = useLanguage();
  const isUsed = condition === "Used";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        isUsed
          ? "bg-amber-50 text-amber-700 ring-amber-600/20"
          : "bg-slate-100 text-slate-700 ring-slate-500/20"
      }`}
    >
      {isUsed ? t("common.used") : t("common.new")}
    </span>
  );
}

// ============================================================
// PRODUCT CARD
// ============================================================

function ProductCard({ product, onEdit, onDelete, onDamage, isDeleting }) {
  const { t } = useLanguage();
  const margin =
    Number(product.sale_price) > 0
      ? (
          ((Number(product.sale_price) - Number(product.cost_price)) /
            Number(product.sale_price)) *
          100
        ).toFixed(0)
      : null;

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-3 flex h-32 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-50">
        <ProductImage
          src={product.image_url}
          alt={product.name}
          className="h-full w-full object-cover"
        />
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-slate-900">
            {product.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {product.sku_code || t("inventory.noSku")}
          </p>
        </div>
        {product.qr_code_data ? (
          <img
            src={product.qr_code_data}
            alt={`QR code for ${product.sku_code}`}
            className="h-14 w-14 flex-shrink-0 rounded-lg border border-slate-100"
          />
        ) : (
          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
            <QrCodeIcon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {product.category && (
          <span className="inline-flex w-fit items-center rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
            {product.category}
          </span>
        )}
        <ConditionBadge condition={product.item_condition} />
      </div>

      {product.car_model && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Car className="h-3.5 w-3.5" />
          {product.car_model}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs text-slate-400">{t("inventory.salePrice")}</p>
          <p className="font-semibold text-slate-900">
            {currencyFormatter.format(Number(product.sale_price) || 0)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">{t("inventory.costPrice")}</p>
          <p className="font-semibold text-slate-900">
            {currencyFormatter.format(Number(product.cost_price) || 0)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">{t("inventory.inStockUnits")}</p>
          <p className="font-semibold text-slate-900">
            {product.stock_quantity} {t("inventory.units")}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">{t("inventory.margin")}</p>
          <p className="font-semibold text-slate-900">
            {margin !== null ? `${margin}%` : "—"}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
        <StockBadge
          stockQuantity={product.stock_quantity}
          minStockLevel={product.min_stock_level}
        />

        <div className="flex items-center gap-1">
          {product.qr_code_data && (
            <button
              onClick={() => handlePrintQr(product)}
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Print QR code for ${product.name}`}
              title={t("inventory.printSaveQr")}
            >
              <Printer className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={() => onDamage(product)}
            className="rounded-md p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
            aria-label={`Mark damage for ${product.name}`}
            title={t("inventory.damageAction")}
          >
            <AlertOctagon className="h-4 w-4" />
          </button>
          <button
            onClick={() => onEdit(product)}
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            aria-label={`Edit ${product.name}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDelete(product)}
            disabled={isDeleting}
            className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
            aria-label={`Delete ${product.name}`}
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// DAMAGE / WASTE MODAL
// ============================================================

function DamageModal({ product, onClose, onSubmit, isSubmitting, formError }) {
  const { t } = useLanguage();
  const [qtyDamaged, setQtyDamaged] = useState("");
  const [note, setNote] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ qty_damaged: Number(qtyDamaged), note: note.trim() });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {t("inventory.damageModalTitle")}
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

            <p className="mb-3 text-sm font-medium text-slate-900">
              {product.name}{" "}
              <span className="font-normal text-slate-400">
                ({product.stock_quantity} {t("inventory.units")} {t("inventory.inStock")})
              </span>
            </p>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("inventory.qtyDamagedField")}
              </label>
              <input
                type="number"
                min="1"
                max={product.stock_quantity}
                step="1"
                required
                value={qtyDamaged}
                onChange={(e) => setQtyDamaged(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                placeholder="0"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("inventory.damageNoteField")}
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                placeholder={t("inventory.damageNotePlaceholder")}
              />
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
              {t("inventory.confirmDamageBtn")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// ADD / EDIT PRODUCT MODAL
// ============================================================

function ProductModal({ initialData, categories, onClose, onSubmit, isSubmitting, formError }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(initialData);
  const [qrPreview, setQrPreview] = useState(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [imageError, setImageError] = useState(null);
  // The image is tracked separately from `form`: it travels to the backend
  // as a real file (multipart/form-data), never as a base64 string in the
  // JSON-shaped `form` state.
  const [imageFile, setImageFile] = useState(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const fileInputRef = useRef(null);
  const isEditMode = Boolean(initialData.id);

  // Live preview of the newly picked file, without uploading it first.
  const objectPreviewUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile]
  );
  useEffect(() => {
    return () => {
      if (objectPreviewUrl) URL.revokeObjectURL(objectPreviewUrl);
    };
  }, [objectPreviewUrl]);

  // Raw src (not yet resolved/fetched) — ProductImage handles that itself.
  const imagePreviewSrc = objectPreviewUrl || (!imageRemoved ? initialData.image_url : null);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ ...form, imageFile, imageRemoved });
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;

    setImageError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const resizedDataUrl = await resizeImageDataUrl(dataUrl);
      const resizedFile = await dataUrlToFile(resizedDataUrl, "product-image.jpg");
      setImageRemoved(false);
      setImageFile(resizedFile);
    } catch (err) {
      setImageError(err.message);
    }
  }

  async function handleCameraCapture(dataUrl) {
    const file = await dataUrlToFile(dataUrl, "product-image.jpg");
    setImageRemoved(false);
    setImageFile(file);
    setIsCameraOpen(false);
  }

  function handleRemoveImage() {
    setImageFile(null);
    setImageRemoved(true);
  }

  // Live client-side QR preview, regenerated whenever the SKU field changes.
  useEffect(() => {
    let isCancelled = false;
    const trimmedSku = form.sku_code.trim();

    Promise.resolve()
      .then(() => (trimmedSku ? QRCode.toDataURL(trimmedSku, { width: 160, margin: 1 }) : null))
      .then((dataUrl) => {
        if (!isCancelled) setQrPreview(dataUrl);
      })
      .catch(() => {
        if (!isCancelled) setQrPreview(null);
      });

    return () => {
      isCancelled = true;
    };
  }, [form.sku_code]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {isEditMode ? t("inventory.editProductModalTitle") : t("inventory.addProductModalTitle")}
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

            {imageError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{imageError}</span>
              </div>
            )}

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("inventory.productImage")}
              </label>
              <div className="flex items-center gap-4">
                <div className="flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <ProductImage src={imagePreviewSrc} alt="Product preview" className="h-full w-full object-cover" />
                </div>

                <div className="flex flex-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {t("inventory.uploadImage")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {t("inventory.capturePhoto")}
                  </button>
                  {imagePreviewSrc && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("inventory.removeImage")}
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.productNameField")}
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => handleChange("name", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="e.g. Brake Pad Set"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.conditionField")}
                </label>
                <div className="flex rounded-lg border border-slate-300 p-1">
                  {CONDITION_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleChange("item_condition", option.value)}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                        form.item_condition === option.value
                          ? "bg-slate-900 text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.carModelField")}
                </label>
                <input
                  type="text"
                  value={form.car_model}
                  onChange={(e) => handleChange("car_model", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="e.g. Toyota Camry 2019"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.skuCodeField")}
                </label>
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={form.sku_code}
                        onChange={(e) => handleChange("sku_code", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                        placeholder="e.g. AUTO-7K2F9Q"
                      />
                      <button
                        type="button"
                        onClick={() => handleChange("sku_code", generateSkuCode())}
                        className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        title={t("inventory.generateSku")}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t("inventory.newSku")}
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {t("inventory.skuHelperText")}
                    </p>
                  </div>

                  <div className="flex h-[74px] w-[74px] flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                    {qrPreview ? (
                      <img src={qrPreview} alt="QR preview" className="h-16 w-16" />
                    ) : (
                      <QrCodeIcon className="h-5 w-5 text-slate-300" />
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.categoryField")}
                </label>
                <input
                  type="text"
                  list="category-options"
                  value={form.category}
                  onChange={(e) => handleChange("category", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="e.g. Brakes"
                />
                <datalist id="category-options">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.salePriceField")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.sale_price}
                  onChange={(e) => handleChange("sale_price", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.costPriceField")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.cost_price}
                  onChange={(e) => handleChange("cost_price", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.stockQuantityField")}
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.stock_quantity}
                  onChange={(e) => handleChange("stock_quantity", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="0"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("inventory.minStockLevelField")}
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.min_stock_level}
                  onChange={(e) => handleChange("min_stock_level", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="5"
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
              {isEditMode ? t("common.saveChanges") : t("inventory.addProductBtn")}
            </button>
          </div>
        </form>
      </div>

      {isCameraOpen && (
        <ImageCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setIsCameraOpen(false)}
        />
      )}
    </div>
  );
}

// ============================================================
// MAIN INVENTORY PAGE
// ============================================================

export default function Inventory() {
  const { t } = useLanguage();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [damagingProduct, setDamagingProduct] = useState(null);
  const [isDamageSubmitting, setIsDamageSubmitting] = useState(false);
  const [damageFormError, setDamageFormError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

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

        if (!isCancelled) {
          setProducts(json.data);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch products:", err);
          setError(
            `Couldn't load inventory data. Make sure the backend is reachable at ${API_BASE_URL}.`
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchProducts();

    return () => {
      isCancelled = true;
    };
  }, []);

  const categories = useMemo(
    () =>
      [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return products.filter((p) => {
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        (p.sku_code || "").toLowerCase().includes(term) ||
        (p.car_model || "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "all" || p.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [products, searchTerm, categoryFilter]);

  function openAddModal() {
    setEditingProduct(null);
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);
    setFormError(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingProduct(null);
    setFormError(null);
  }

  async function handleSubmit(form) {
    setIsSubmitting(true);
    setFormError(null);

    // multipart/form-data instead of a JSON body — the image (if any)
    // travels as a real file, never a base64 string.
    const formData = new FormData();
    formData.append("sku_code", form.sku_code.trim());
    formData.append("name", form.name.trim());
    formData.append("category", form.category.trim());
    formData.append("item_condition", form.item_condition);
    formData.append("car_model", form.car_model.trim());
    formData.append("cost_price", form.cost_price === "" ? "" : Number(form.cost_price));
    formData.append("sale_price", form.sale_price === "" ? "" : Number(form.sale_price));
    formData.append("stock_quantity", form.stock_quantity === "" ? "0" : Number(form.stock_quantity));
    formData.append("min_stock_level", form.min_stock_level === "" ? "5" : Number(form.min_stock_level));

    if (form.imageFile) {
      formData.append("image", form.imageFile);
    } else if (form.imageRemoved) {
      formData.append("remove_image", "true");
    }

    const isEditMode = Boolean(editingProduct);
    const url = isEditMode ? `${PRODUCTS_ENDPOINT}/${editingProduct.id}` : PRODUCTS_ENDPOINT;
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await apiFetch(url, {
        method,
        body: formData,
      });

      const json = await response.json();

      if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Received an unexpected response while saving the product.");
      }

      if (isEditMode) {
        setProducts((prev) =>
          prev.map((p) => (p.id === json.data.id ? json.data : p))
        );
      } else {
        setProducts((prev) => [json.data, ...prev]);
      }

      closeModal();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(product) {
    const confirmed = window.confirm(`${t("inventory.confirmDelete")} (${product.name})`);
    if (!confirmed) return;

    setDeletingId(product.id);
    setActionError(null);

    try {
      const response = await apiFetch(`${PRODUCTS_ENDPOINT}/${product.id}`, {
        method: "DELETE",
      });
      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Failed to delete product.");
      }

      setProducts((prev) => prev.filter((p) => p.id !== product.id));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  function openDamageModal(product) {
    setDamagingProduct(product);
    setDamageFormError(null);
  }

  function closeDamageModal() {
    setDamagingProduct(null);
    setDamageFormError(null);
  }

  async function handleDamageSubmit({ qty_damaged, note }) {
    setIsDamageSubmitting(true);
    setDamageFormError(null);

    try {
      const response = await apiFetch(`${PRODUCTS_ENDPOINT}/${damagingProduct.id}/damage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qty_damaged, note: note || null }),
      });
      const json = await response.json();

      if (!response.ok || !json.success || !json.data?.product) {
        throw new Error(json.message || "Failed to record damage.");
      }

      setProducts((prev) =>
        prev.map((p) => (p.id === json.data.product.id ? json.data.product : p))
      );
      closeDamageModal();
    } catch (err) {
      setDamageFormError(err.message);
    } finally {
      setIsDamageSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {t("inventory.title")}
          </h1>
          <p className="text-sm text-slate-500">
            {products.length} {products.length === 1 ? t("inventory.productTracked") : t("inventory.productsTracked")}
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          {t("inventory.addProduct")}
        </button>
      </div>

      {/* Search + filter bar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("inventory.searchPlaceholder")}
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 sm:w-56"
        >
          <option value="all">{t("common.allCategories")}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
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
          <span className="text-sm font-medium">{t("inventory.loadingInventory")}</span>
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onEdit={openEditModal}
              onDelete={handleDelete}
              onDamage={openDamageModal}
              isDeleting={deletingId === product.id}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-16 text-slate-400">
          <Boxes className="h-8 w-8" />
          <p className="text-sm font-medium">
            {products.length === 0
              ? t("inventory.noProductsYet")
              : t("inventory.noProductsMatch")}
          </p>
        </div>
      )}

      {isModalOpen && (
        <ProductModal
          initialData={
            editingProduct
              ? {
                  id: editingProduct.id,
                  sku_code: editingProduct.sku_code || "",
                  name: editingProduct.name || "",
                  category: editingProduct.category || "",
                  item_condition: editingProduct.item_condition || "New",
                  car_model: editingProduct.car_model || "",
                  cost_price: editingProduct.cost_price ?? "",
                  sale_price: editingProduct.sale_price ?? "",
                  stock_quantity: editingProduct.stock_quantity ?? "",
                  min_stock_level: editingProduct.min_stock_level ?? "",
                  image_url: editingProduct.image_url || "",
                }
              : createEmptyForm()
          }
          categories={categories}
          onClose={closeModal}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          formError={formError}
        />
      )}

      {damagingProduct && (
        <DamageModal
          product={damagingProduct}
          onClose={closeDamageModal}
          onSubmit={handleDamageSubmit}
          isSubmitting={isDamageSubmitting}
          formError={damageFormError}
        />
      )}
    </main>
  );
}
