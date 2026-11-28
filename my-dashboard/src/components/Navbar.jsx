import {
  Menu,
  X,
  User,
  ChevronDown,
  BarChart3,
  LayoutDashboard,
  Package,
  FileBarChart2,
  Receipt,
  LineChart,
  Settings as SettingsIcon,
  LogOut,
  ScanLine,
} from "lucide-react";
import { useLanguage } from "../i18n/useLanguage";

const NAV_ITEMS = [
  { key: "dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { key: "pos", labelKey: "nav.pos", icon: ScanLine },
  { key: "inventory", labelKey: "nav.inventory", icon: Package },
  { key: "reports", labelKey: "nav.reports", icon: FileBarChart2 },
  { key: "invoices", labelKey: "nav.invoices", icon: Receipt },
  { key: "analytics", labelKey: "nav.analytics", icon: LineChart },
  { key: "settings", labelKey: "nav.settings", icon: SettingsIcon },
];

export default function Navbar({ activePage, onNavigate, menuOpen, setMenuOpen, user, onLogout }) {
  const { t } = useLanguage();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo / system name + desktop nav */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 sm:hidden"
            aria-label={t("navbar.toggleMenu")}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900">
              <BarChart3 className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-900 sm:text-base">
                {t("navbar.productName")}
              </p>
              <p className="hidden text-xs text-slate-400 sm:block">
                {t("navbar.tagline")}
              </p>
            </div>
          </div>

          <nav className="ml-2 hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map(({ key, labelKey, icon: Icon }) => (
              <button
                key={key}
                onClick={() => onNavigate(key)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  activePage === key
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t(labelKey)}
              </button>
            ))}
          </nav>
        </div>

        {/* Right side: profile + logout */}
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-full border border-slate-200 py-1.5 pl-1.5 pr-3 sm:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100">
              <User className="h-4 w-4 text-slate-500" />
            </div>
            <span className="text-sm font-medium text-slate-700">
              {user?.username}
            </span>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </div>

          <button className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 sm:hidden">
            <User className="h-4 w-4 text-slate-500" />
          </button>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            aria-label={t("navbar.logout")}
            title={t("navbar.logout")}
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">{t("navbar.logout")}</span>
          </button>
        </div>
      </div>

      {/* Mobile dropdown menu */}
      {menuOpen && (
        <nav className="border-t border-slate-100 bg-white px-4 py-3 sm:hidden">
          <ul className="flex flex-col gap-1 text-sm font-medium text-slate-600">
            {NAV_ITEMS.map(({ key, labelKey }) => (
              <li key={key}>
                <button
                  onClick={() => {
                    onNavigate(key);
                    setMenuOpen(false);
                  }}
                  className={`w-full rounded-md px-3 py-2 text-left ${
                    activePage === key
                      ? "bg-slate-50 text-slate-900"
                      : "hover:bg-slate-50"
                  }`}
                >
                  {t(labelKey)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
