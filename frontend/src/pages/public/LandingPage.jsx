import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  Calculator,
  CheckCircle2,
  Handshake,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import { apiRequest } from "../../services/api";
import ProvenanceBadge from "../../components/common/ProvenanceBadge";

export default function LandingPage() {
  const { language, t } = useLanguage();
  const [previewPrices, setPreviewPrices] = useState([]);
  const [apiStatus, setApiStatus] = useState(null);
  const [contactSent, setContactSent] = useState(false);

  useEffect(() => {
    apiRequest("/markets/prices")
      .then((res) => {
        setPreviewPrices((res.prices || []).slice(0, 4));
        setApiStatus(res.official_api_status || null);
      })
      .catch(() => {});
  }, []);

  const features = [
    {
      icon: BarChart3,
      title: "Verified Market Price Comparison",
      desc: "Compare min, max, and modal prices across APMCs and Rythu Bazars with strict AGMARKNET / Admin verification provenance.",
      to: "/markets/prices",
    },
    {
      icon: MapPin,
      title: "OpenStreetMap Nearby Market Finder",
      desc: "Locate nearby agricultural market yards by state and district, see road distance estimates, and inspect supported crops.",
      to: "/markets/nearby",
    },
    {
      icon: Calculator,
      title: "Transportation Cost Estimator",
      desc: "Estimate haulage, trips, and loading expenses by vehicle type with editable assumptions before dispatching your harvest.",
      to: "/tools/transport-estimator",
    },
    {
      icon: Award,
      title: "Best Market Recommendation",
      desc: "Ranks markets by Estimated Net Return (Revenue minus Transport and Mandi Expenses), refusing to guess when data is stale.",
      to: "/tools/recommendations",
    },
    {
      icon: TrendingUp,
      title: "Interactive Price Trends & Alerts",
      desc: "Track multi-market historical price charts via Recharts and get notified only on verified price updates.",
      to: "/markets/trends",
    },
    {
      icon: Handshake,
      title: "Direct Farmer-Buyer Marketplace",
      desc: "Publish produce listings with photos, receive transparent buyer purchase requests, and chat directly without middlemen.",
      to: "/marketplace",
    },
  ];

  const steps = t("landing.steps");

  return (
    <LocalizedContent language={language}><div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/15 px-3.5 py-1 text-xs font-semibold text-amber-200">
              <ShieldCheck className="h-4 w-4" />
              {t("hero.badge")}
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {t("hero.headline")}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-emerald-100 sm:text-lg">
              {t("hero.description")}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/markets/prices"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-stone-950 shadow-lg transition hover:bg-amber-400"
              >
                {t("hero.exploreMarkets")}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                {t("hero.getStarted")}
              </Link>
            </div>
          </div>

          <div className="relative">
            <div className="overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
              <img
                src="/images/hero-farm.jpg"
                alt="Indian farmers harvesting fresh produce for agricultural markets"
                className="h-[320px] w-full object-cover sm:h-[380px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Illustrative Statistics Section */}
      <section className="border-b border-stone-200 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-5 flex items-center justify-center gap-2 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
              <Info className="h-3.5 w-3.5" />
              {t("stats.disclaimer")}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { value: "10+ Sample APMCs", label: t("stats.marketsLabel") },
              { value: "10 Core Crops", label: t("stats.cropsLabel") },
              { value: "English + తెలుగు", label: t("stats.languagesLabel") },
              { value: "Direct Trade", label: t("stats.directLabel") },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-emerald-100 bg-[#F7F9F5] p-5 text-center"
              >
                <div className="text-xl font-extrabold text-emerald-800 sm:text-2xl">
                  {item.value}
                </div>
                <div className="mt-1 text-xs font-medium text-stone-600 sm:text-sm">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Us */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-emerald-100 bg-white p-8 shadow-sm sm:p-10">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            {t("nav.about")}
          </span>
          <h2 className="mt-2 text-2xl font-bold text-stone-900 sm:text-3xl">
            {t("landing.aboutTitle")}
          </h2>
          <p className="mt-3 max-w-4xl text-base leading-relaxed text-stone-600">
            {t("landing.aboutBody")}
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              "Zero fabricated or synthetic mandi prices",
              "Transparent net-return math factoring transport cost",
              "Bilingual Telugu & English farmer-first design",
            ].map((point) => (
              <div
                key={point}
                className="flex items-center gap-2 rounded-lg bg-emerald-50/70 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                {point}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <div className="mb-8 text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            {t("nav.features")}
          </span>
          <h2 className="mt-1 text-2xl font-bold text-stone-900 sm:text-3xl">
            {t("landing.featuresTitle")}
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Link
                key={f.title}
                to={f.to}
                className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 transition group-hover:bg-emerald-700 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-stone-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">{f.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-emerald-900/5 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-bold text-stone-900 sm:text-3xl">
            {t("landing.howTitle")}
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {Array.isArray(steps) &&
              steps.map((s) => (
                <div
                  key={s.title}
                  className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm"
                >
                  <h3 className="text-base font-bold text-emerald-900">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">{s.desc}</p>
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* Market Prices Preview (Honest provenance) */}
      <section id="market-prices" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">{t("nav.marketPrices")}</h2>
            <p className="text-sm text-stone-600">
              Live verified AGMARKNET / Admin-verified records when available.
            </p>
          </div>
          <Link
            to="/markets/prices"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Open Price Comparison <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {previewPrices.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {previewPrices.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-stone-900">{p.crop_name}</h3>
                    <p className="text-xs text-stone-500">{p.market_name}</p>
                  </div>
                  <ProvenanceBadge
                    sourceType={p.source_type}
                    verificationStatus={p.verification_status}
                    sourceName={p.source_name}
                  />
                </div>
                <div className="mt-3 text-2xl font-extrabold text-emerald-800">
                  ₹{p.modal_price_per_quintal}
                  <span className="text-xs font-normal text-stone-500"> / quintal</span>
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  Min ₹{p.min_price_per_quintal} • Max ₹{p.max_price_per_quintal} • {p.price_date}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <div className="font-bold">{t("common.dataUnavailableTitle")}</div>
            <p className="mt-1 text-amber-800">
              {apiStatus?.message ||
                "No verified market price records are loaded yet. Connect your DATA_GOV_IN_API_KEY for AGMARKNET feeds or verify mandi prices from the Admin Console."}
            </p>
          </div>
        )}
      </section>

      {/* Contact Section */}
      <section id="contact" className="border-t border-stone-200 bg-white py-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">{t("landing.contactTitle")}</h2>
            <p className="mt-2 text-sm text-stone-600">{t("landing.contactSubtitle")}</p>
            <div className="mt-6 space-y-3 text-sm text-stone-700">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-emerald-700" />
                support@smartfarmmarketlink.in
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-emerald-700" />
                Farmer Helpline (Toll-Free Demo): 1800-XXX-SIH26
              </div>
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-emerald-700" />
                Signed-in users can also submit mandi reports directly from their dashboard.
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setContactSent(true);
            }}
            className="rounded-2xl border border-stone-200 bg-[#F7F9F5] p-6"
          >
            {contactSent ? (
              <div className="rounded-xl bg-emerald-100 p-4 text-sm font-medium text-emerald-900">
                Thank you! Your message has been noted for the Smart Farm Market Link team.
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Your Name / Village / Business"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
                <input
                  type="email"
                  required
                  placeholder="Email or Mobile"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
                <textarea
                  rows={3}
                  required
                  placeholder="How can we help?"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  {t("common.submit")}
                </button>
              </div>
            )}
          </form>
        </div>
      </section>
    </div></LocalizedContent>
  );
}
