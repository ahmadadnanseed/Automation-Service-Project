import { useState } from "react";
import {
  BarChart3,
  Loader2,
  AlertTriangle,
  TrendingUp,
  RefreshCw,
  LineChart,
  ShieldCheck,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "./api";

// ============================================================
// CONFIG
// ============================================================

const AUTH_ENDPOINT = `${API_BASE_URL}/api/auth`;

const EMPTY_FORM = { username: "", password: "", confirmPassword: "" };

// ============================================================
// BRAND PANEL (desktop only)
// ============================================================

const FEATURES = [
  { icon: TrendingUp, label: "Automated Profit Tracking" },
  { icon: RefreshCw, label: "Live Inventory Sync" },
  { icon: LineChart, label: "Real-Time Sales Charts" },
];

function BrandPanel() {
  const bars = [40, 70, 55, 90, 65, 100, 80];

  return (
    <div className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      {/* Subtle animated grid background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-slate-500/10 blur-3xl" />

      <div className="relative z-10 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
          <BarChart3 className="h-5 w-5 text-emerald-400" />
        </div>
        <div className="leading-tight">
          <p className="text-base font-semibold text-white">RetailSuite</p>
          <p className="text-xs text-slate-400">Sales & Profit Automation</p>
        </div>
      </div>

      <div className="relative z-10 mt-16">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 ring-1 ring-inset ring-emerald-500/20">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Live &amp; Automated
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white xl:text-4xl">
          Advanced Business
          <br />
          Automation System
        </h1>
        <p className="mt-4 max-w-md text-sm text-slate-400">
          One connected system for inventory, sales, partner finances, and net
          profit — synced in real time, with nothing tracked by hand.
        </p>

        <div className="mt-8 flex flex-col gap-3">
          {FEATURES.map((f) => (
            <div key={f.label} className="flex items-center gap-3 text-sm text-slate-300">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5">
                <f.icon className="h-4 w-4 text-emerald-400" />
              </div>
              {f.label}
              <span className="ml-auto h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            </div>
          ))}
        </div>

        {/* Decorative live chart */}
        <div className="mt-10 rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Weekly Profit Overview</span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </span>
          </div>
          <div className="mt-4 flex h-24 items-end gap-2">
            {bars.map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-sm bg-gradient-to-t from-emerald-600/70 to-emerald-400/70"
                style={{
                  height: `${h}%`,
                  animation: "pulse 2.4s ease-in-out infinite",
                  animationDelay: `${i * 0.15}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-16 flex items-center gap-2 text-xs text-slate-500">
        <ShieldCheck className="h-4 w-4" />
        Single-admin, credential-protected access
      </div>
    </div>
  );
}

// ============================================================
// MAIN LOGIN / SIGNUP PAGE
// ============================================================

export default function Login({ onAuthSuccess }) {
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const isSignup = mode === "signup";

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function toggleMode() {
    setMode((prev) => (prev === "login" ? "signup" : "login"));
    setForm(EMPTY_FORM);
    setError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const endpoint = isSignup ? `${AUTH_ENDPOINT}/signup` : `${AUTH_ENDPOINT}/login`;
    const payload = isSignup
      ? { username: form.username, password: form.password, confirmPassword: form.confirmPassword }
      : { username: form.username, password: form.password };

    try {
      const response = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await response.json();

      if (!response.ok || !json.success || !json.data || typeof json.data !== "object") {
        throw new Error(json.message || "Something went wrong. Please try again.");
      }

      onAuthSuccess(json.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 lg:grid lg:grid-cols-2">
      {/* Form panel */}
      <div className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-6 lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900">
              <BarChart3 className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-900">RetailSuite</p>
              <p className="text-xs text-slate-400">Sales &amp; Profit Automation</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {isSignup ? "Create your admin account" : "Welcome back"}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {isSignup
              ? "First-time setup — this creates the single administrator account for this system."
              : "Sign in to access your automation dashboard."}
          </p>

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={form.username}
                onChange={(e) => handleChange("username", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                placeholder="Enter your username"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                minLength={isSignup ? 6 : undefined}
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={form.password}
                onChange={(e) => handleChange("password", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                placeholder={isSignup ? "At least 6 characters" : "Enter your password"}
              />
            </div>

            {isSignup && (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(e) => handleChange("confirmPassword", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                  placeholder="Re-enter your password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSignup ? "Create Account" : "Log In"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {isSignup ? "Already have an account?" : "First time setting up this system?"}{" "}
            <button
              type="button"
              onClick={toggleMode}
              className="font-medium text-slate-900 hover:underline"
            >
              {isSignup ? "Log In" : "Sign Up"}
            </button>
          </p>
        </div>
      </div>

      {/* Brand panel */}
      <BrandPanel />
    </div>
  );
}
