import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Sprout, Store } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

const INITIAL_FARMER = {
  full_name: "",
  mobile_number: "",
  email: "",
  password: "",
  state: "Andhra Pradesh",
  district: "Guntur",
  village: "",
  preferred_language: "en",
};

const INITIAL_BUYER = {
  business_name: "",
  mobile_number: "",
  email: "",
  password: "",
  state: "Telangana",
  district: "Hyderabad",
  buyer_type: "wholesaler",
  preferred_language: "en",
};

export default function RegisterPage() {
  const { registerFarmer, registerBuyer } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [role, setRole] = useState("farmer");
  const [farmerForm, setFarmerForm] = useState(INITIAL_FARMER);
  const [buyerForm, setBuyerForm] = useState(INITIAL_BUYER);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (role === "farmer") {
        await registerFarmer(farmerForm);
        navigate("/farmer");
      } else {
        await registerBuyer(buyerForm);
        navigate("/buyer");
      }
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-sm">
        <h1 className="text-center text-2xl font-bold text-stone-900">
          {role === "farmer" ? t("auth.registerFarmer") : t("auth.registerBuyer")}
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setRole("farmer")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
              role === "farmer"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-stone-700 hover:text-stone-900"
            }`}
          >
            <Sprout className="h-4 w-4" />
            {t("auth.farmerTab")}
          </button>
          <button
            type="button"
            onClick={() => setRole("buyer")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
              role === "buyer"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-stone-700 hover:text-stone-900"
            }`}
          >
            <Store className="h-4 w-4" />
            {t("auth.buyerTab")}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{t("auth.adminNote")}</span>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
          {role === "farmer" ? (
            <>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.fullName")}
                </label>
                <input
                  required
                  value={farmerForm.full_name}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, full_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.mobile")}
                </label>
                <input
                  required
                  value={farmerForm.mobile_number}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, mobile_number: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.email")}
                </label>
                <input
                  type="email"
                  required
                  value={farmerForm.email}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, email: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.state")}
                </label>
                <input
                  required
                  value={farmerForm.state}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, state: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.district")}
                </label>
                <input
                  required
                  value={farmerForm.district}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, district: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.village")}
                </label>
                <input
                  required
                  value={farmerForm.village}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, village: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.language")}
                </label>
                <select
                  value={farmerForm.preferred_language}
                  onChange={(e) =>
                    setFarmerForm({
                      ...farmerForm,
                      preferred_language: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="en">English</option>
                  <option value="te">తెలుగు (Telugu)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.password")} (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={farmerForm.password}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, password: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          ) : (
            <>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.businessName")}
                </label>
                <input
                  required
                  value={buyerForm.business_name}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, business_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.mobile")}
                </label>
                <input
                  required
                  value={buyerForm.mobile_number}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, mobile_number: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.email")}
                </label>
                <input
                  type="email"
                  required
                  value={buyerForm.email}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, email: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.state")}
                </label>
                <input
                  required
                  value={buyerForm.state}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, state: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.district")}
                </label>
                <input
                  required
                  value={buyerForm.district}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, district: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.buyerType")}
                </label>
                <select
                  value={buyerForm.buyer_type}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, buyer_type: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="wholesaler">Wholesaler</option>
                  <option value="retailer">Retailer</option>
                  <option value="fpo">FPO / Aggregator</option>
                  <option value="processor">Food Processor</option>
                  <option value="exporter">Exporter</option>
                  <option value="commission_agent">Commission Agent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.language")}
                </label>
                <select
                  value={buyerForm.preferred_language}
                  onChange={(e) =>
                    setBuyerForm({
                      ...buyerForm,
                      preferred_language: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="en">English</option>
                  <option value="te">తెలుగు (Telugu)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {t("auth.password")} (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={buyerForm.password}
                  onChange={(e) =>
                    setBuyerForm({ ...buyerForm, password: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? t("common.loading") : t("auth.createAccount")}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-stone-600">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
            {t("nav.login")}
          </Link>
        </p>
      </div>
    </div></LocalizedContent>
  );
}
