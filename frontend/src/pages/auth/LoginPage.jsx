import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, ShieldAlert, Sprout, Store } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

export default function LoginPage() {
  const { login } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [roleTab, setRoleTab] = useState("farmer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password, roleTab);
      if (user.role === "admin") navigate("/admin");
      else if (user.role === "buyer") navigate("/buyer");
      else navigate("/farmer");
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const tabs = [
    { id: "farmer", label: t("auth.farmerTab"), icon: Sprout },
    { id: "buyer", label: t("auth.buyerTab"), icon: Store },
    { id: "admin", label: t("auth.adminTab"), icon: Lock },
  ];

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-sm">
        <h1 className="text-center text-2xl font-bold text-stone-900">
          {t("auth.loginTitle")}
        </h1>

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-stone-100 p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = roleTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {roleTab === "admin" && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t("auth.adminNote")}</span>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700">
              {t("auth.email")}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700">
              {t("auth.password")}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3.5 py-2 pr-10 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? t("common.loading") : t("auth.signIn")}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-stone-600">
          New Farmer or Buyer?{" "}
          <Link to="/register" className="font-semibold text-emerald-700 hover:underline">
            {t("nav.register")}
          </Link>
        </p>
      </div>
    </div></LocalizedContent>
  );
}
