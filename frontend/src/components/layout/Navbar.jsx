import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Globe, LogOut, Menu, Sprout, User, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { language, setLanguage, supportedLanguages, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const dashboardPath =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "buyer"
      ? "/buyer"
      : "/farmer";

  const navLinks = [
    { to: "/", label: t("nav.home") },
    { to: "/markets/prices", label: t("nav.marketPrices") },
    { to: "/markets/nearby", label: t("nav.nearbyMarkets") },
    { to: "/tools/recommendations", label: t("nav.recommendations") },
    { to: "/tools/transport-estimator", label: t("nav.transport") },
    { to: "/markets/trends", label: t("nav.trends") },
    { to: "/marketplace", label: t("nav.marketplace") },
  ];

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate("/");
  };

  return (
    <LocalizedContent language={language}><header className="sticky top-0 z-40 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <span className="block text-base font-bold leading-tight text-emerald-950">
              {t("appName")}
            </span>
            <span className="hidden text-[11px] font-medium text-emerald-700 sm:block">
              SIH26132
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-stone-700 hover:bg-stone-100 hover:text-emerald-800"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1">
            <Globe className="h-4 w-4 text-emerald-700" />
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-xs font-semibold text-stone-800 focus:outline-none"
            >
              {supportedLanguages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <User className="h-4 w-4" />
                {t("nav.dashboard")}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
              >
                <LogOut className="h-4 w-4" />
                {t("nav.logout")}
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/login"
                className="rounded-lg border border-emerald-700 px-3 py-1.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
              >
                {t("nav.login")}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                {t("nav.register")}
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-700 lg:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-100 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-stone-700 hover:bg-emerald-50"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2 border-t border-stone-100 pt-3">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    {t("nav.dashboard")}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700"
                  >
                    {t("nav.logout")}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-emerald-700 px-3 py-2 text-center text-sm font-semibold text-emerald-800"
                  >
                    {t("nav.login")}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    {t("nav.register")}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header></LocalizedContent>
  );
}
