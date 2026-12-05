import React from "react";
import { Link } from "react-router-dom";
import { Sprout } from "lucide-react";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

export default function Footer() {
  const { language, t } = useLanguage();
  return (
    <LocalizedContent language={language}><footer className="border-t border-emerald-900/10 bg-emerald-950 text-emerald-100">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2">
            <Sprout className="h-6 w-6 text-amber-400" />
            <span className="text-lg font-bold text-white">{t("appName")}</span>
          </div>
          <p className="mt-2 text-sm text-emerald-200/80">{t("tagline")}</p>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
            Market Tools
          </h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link to="/markets/prices" className="hover:text-white">
                {t("nav.marketPrices")}
              </Link>
            </li>
            <li>
              <Link to="/markets/nearby" className="hover:text-white">
                {t("nav.nearbyMarkets")}
              </Link>
            </li>
            <li>
              <Link to="/tools/transport-estimator" className="hover:text-white">
                {t("nav.transport")}
              </Link>
            </li>
            <li>
              <Link to="/tools/recommendations" className="hover:text-white">
                {t("nav.recommendations")}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
            Platform
          </h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link to="/marketplace" className="hover:text-white">
                {t("nav.marketplace")}
              </Link>
            </li>
            <li>
              <Link to="/markets/trends" className="hover:text-white">
                {t("nav.trends")}
              </Link>
            </li>
            <li>
              <Link to="/register" className="hover:text-white">
                {t("nav.register")}
              </Link>
            </li>
            <li>
              <Link to="/login" className="hover:text-white">
                {t("nav.login")}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
            Data Integrity
          </h4>
          <p className="mt-3 text-xs leading-relaxed text-emerald-200/80">
            Official market quotes integrate with AGMARKNET / data.gov.in when API credentials are
            provided. Unverified submissions and transport figures are always clearly labelled.
          </p>
        </div>
      </div>
      <div className="border-t border-emerald-900 py-4 text-center text-xs text-emerald-300/75">
        © {new Date().getFullYear()} Smart Farm Market Link • Smart India Hackathon SIH26132
      </div>
    </footer></LocalizedContent>
  );
}
