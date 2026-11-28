import { useState, useEffect } from "react";
import {
  User,
  Lock,
  Store,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Languages,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";
import { useLanguage } from "./i18n/useLanguage";

// ============================================================
// CONFIG
// ============================================================

const SETTINGS_ENDPOINT = `${API_BASE_URL}/api/settings`;

// ============================================================
// SHARED CARD SHELL
// ============================================================

function SettingsCard({ icon: Icon, title, description, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function InlineNotice({ tone, children }) {
  const toneStyles =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-rose-200 bg-rose-50 text-rose-700";
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;

  return (
    <div className={`mb-4 flex items-start gap-2 rounded-lg border p-3 text-sm ${toneStyles}`}>
      <Icon className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <span>{children}</span>
    </div>
  );
}

// ============================================================
// ADMIN USERNAME FORM
// ============================================================

function ProfileForm({ hasAccount, initialUsername, onSave }) {
  const { t } = useLanguage();
  const [username, setUsername] = useState(initialUsername);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);

    try {
      await onSave(username);
      setNotice({ tone: "success", message: "Username updated." });
    } catch (err) {
      setNotice({ tone: "error", message: err.message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SettingsCard
      icon={User}
      title={t("settings.adminProfile")}
      description={t("settings.adminProfileDesc")}
    >
      {!hasAccount && (
        <InlineNotice tone="error">{t("settings.noAccountNotice")}</InlineNotice>
      )}
      {notice && <InlineNotice tone={notice.tone}>{notice.message}</InlineNotice>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1 block text-sm font-medium text-slate-700">
            {t("settings.username")}
          </label>
          <input
            type="text"
            required
            disabled={!hasAccount}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 disabled:bg-slate-50 disabled:text-slate-400"
            placeholder="e.g. ahmad_admin"
          />
        </div>
        <button
          type="submit"
          disabled={!hasAccount || isSaving}
          className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("settings.saveUsername")}
        </button>
      </form>
    </SettingsCard>
  );
}

// ============================================================
// PASSWORD FORM (handles both first-time setup and change)
// ============================================================

function PasswordForm({ hasAccount, onSave }) {
  const { t } = useLanguage();
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);

    try {
      await onSave({ username, currentPassword, newPassword, confirmNewPassword });
      setNotice({
        tone: "success",
        message: hasAccount ? "Password updated." : "Admin account created.",
      });
      setUsername("");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err) {
      setNotice({ tone: "error", message: err.message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SettingsCard
      icon={Lock}
      title={hasAccount ? t("settings.changePassword") : t("settings.setupAdminAccount")}
      description={
        hasAccount ? t("settings.changePasswordDesc") : t("settings.createAdminDesc")
      }
    >
      {notice && <InlineNotice tone={notice.tone}>{notice.message}</InlineNotice>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!hasAccount && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.username")}
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="Choose an admin username"
            />
          </div>
        )}

        {hasAccount && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.currentPassword")}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="Enter current password"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.newPassword")}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="At least 6 characters"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.confirmNewPassword")}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="Re-enter new password"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 sm:w-fit"
        >
          {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
          {hasAccount ? t("settings.updatePasswordBtn") : t("settings.createAdminBtn")}
        </button>
      </form>
    </SettingsCard>
  );
}

// ============================================================
// SHOP CONFIGURATION FORM
// ============================================================

function ShopConfigForm({ initialShopName, initialThreshold, onSave }) {
  const { t } = useLanguage();
  const [shopName, setShopName] = useState(initialShopName);
  const [lowStockThreshold, setLowStockThreshold] = useState(initialThreshold);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);

    try {
      await onSave({ shopName, lowStockThreshold });
      setNotice({ tone: "success", message: "Shop configuration saved." });
    } catch (err) {
      setNotice({ tone: "error", message: err.message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SettingsCard
      icon={Store}
      title={t("settings.systemConfiguration")}
      description={t("settings.systemConfigDesc")}
    >
      {notice && <InlineNotice tone={notice.tone}>{notice.message}</InlineNotice>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.shopName")}
            </label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="e.g. Ahmad Retail Co."
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("settings.lowStockThreshold")}
            </label>
            <input
              type="number"
              min="0"
              required
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              placeholder="5"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 sm:w-fit"
        >
          {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("settings.saveConfiguration")}
        </button>
      </form>
    </SettingsCard>
  );
}

// ============================================================
// LANGUAGE / LOCALIZATION FORM
// ============================================================

function LanguageForm() {
  const { t, language, setLanguage } = useLanguage();
  const [selected, setSelected] = useState(language);
  const [notice, setNotice] = useState(null);

  function handleSave() {
    setLanguage(selected);
    setNotice({ tone: "success", message: t("settings.languageSaved") });
  }

  const options = [
    { value: "en", label: t("settings.english") },
    { value: "ar", label: t("settings.arabic") },
  ];

  return (
    <SettingsCard
      icon={Languages}
      title={t("settings.languageCardTitle")}
      description={t("settings.languageCardDesc")}
    >
      {notice && <InlineNotice tone={notice.tone}>{notice.message}</InlineNotice>}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex rounded-lg border border-slate-300 p-1">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSelected(option.value)}
              className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors sm:flex-none ${
                selected === option.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          {t("settings.saveLanguage")}
        </button>
      </div>
    </SettingsCard>
  );
}

// ============================================================
// MAIN SETTINGS PAGE
// ============================================================

export default function Settings() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function fetchSettings() {
      try {
        setIsLoading(true);
        setError(null);

        const response = await apiFetch(SETTINGS_ENDPOINT);
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const json = await response.json();
        if (!json.success || !json.data || typeof json.data !== "object") {
          throw new Error(json.message || "API returned an unexpected response.");
        }

        if (!isCancelled) {
          setSettings({
            ...json.data,
            shopConfig: json.data.shopConfig || { shopName: "", lowStockThreshold: 5 },
          });
        }
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to fetch settings:", err);
          setError(`Couldn't load settings. Make sure the backend is reachable at ${API_BASE_URL}.`);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchSettings();

    return () => {
      isCancelled = true;
    };
  }, []);

  async function handleSaveProfile(username) {
    const response = await apiFetch(`${SETTINGS_ENDPOINT}/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const json = await response.json();
    if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
      throw new Error(json.message || "Failed to update username.");
    }
    setSettings((prev) => ({ ...prev, profile: json.data, hasAccount: true }));
  }

  async function handleSavePassword(form) {
    const response = await apiFetch(`${SETTINGS_ENDPOINT}/password`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await response.json();
    if (!response.ok || !json.success) {
      throw new Error(json.message || "Failed to update password.");
    }
    if (json.data && typeof json.data === "object") {
      setSettings((prev) => ({ ...prev, profile: json.data, hasAccount: true }));
    }
  }

  async function handleSaveConfig(config) {
    const response = await apiFetch(`${SETTINGS_ENDPOINT}/config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    const json = await response.json();
    if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
      throw new Error(json.message || "Failed to save configuration.");
    }
    setSettings((prev) => ({ ...prev, shopConfig: json.data }));
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-1 sm:mb-8">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{t("settings.title")}</h1>
        <p className="text-sm text-slate-500">{t("settings.subtitle")}</p>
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
          <span className="text-sm font-medium">{t("settings.loadingSettings")}</span>
        </div>
      ) : (
        settings && (
          <div className="flex flex-col gap-6">
            {!settings.hasAccount && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{t("settings.noAdminSetupWarning")}</span>
              </div>
            )}

            <ProfileForm
              hasAccount={settings.hasAccount}
              initialUsername={settings.profile?.username || ""}
              onSave={handleSaveProfile}
            />

            <PasswordForm hasAccount={settings.hasAccount} onSave={handleSavePassword} />

            <ShopConfigForm
              initialShopName={settings.shopConfig.shopName}
              initialThreshold={settings.shopConfig.lowStockThreshold}
              onSave={handleSaveConfig}
            />

            <LanguageForm />
          </div>
        )
      )}
    </main>
  );
}
