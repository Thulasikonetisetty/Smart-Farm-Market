import React, { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import { apiRequest } from "../../services/api";
import ProvenanceBadge from "../../components/common/ProvenanceBadge";
import {
  formatAgmarknetStatus,
  getKnownNames,
  resolveLocalizedSearchTerms,
} from "../../i18n";

export default function MarketPricesPage() {
  const { user } = useAuth();
  const { language, t, localizeName } = useLanguage();

  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [cropName, setCropName] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [marketFilter, setMarketFilter] = useState("");
  const [includeUnverified, setIncludeUnverified] = useState(false);
  const [fetchOfficial, setFetchOfficial] = useState(false);

  const [prices, setPrices] = useState([]);
  const [officialRecords, setOfficialRecords] = useState([]);
  const [apiStatus, setApiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingOfficial, setLoadingOfficial] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [hasMorePrices, setHasMorePrices] = useState(false);

  const [showSubmit, setShowSubmit] = useState(false);
  const [submitForm, setSubmitForm] = useState({
    market_id: "",
    crop_name: "Tomato",
    variety: "FAQ",
    min_price_per_quintal: "",
    max_price_per_quintal: "",
    modal_price_per_quintal: "",
    price_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [submitFeedback, setSubmitFeedback] = useState("");
  const cropOptions = [
    ...new Set([...getKnownNames("crops"), ...crops.map((crop) => crop.name)]),
  ].sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    Promise.all([apiRequest("/crops"), apiRequest("/markets")])
      .then(([cRes, mRes]) => {
        setCrops(cRes.crops || []);
        setMarkets(mRes.markets || []);
        if (mRes.markets?.length) {
          setSubmitForm((prev) => ({ ...prev, market_id: mRes.markets[0].id }));
        }
      })
      .catch(() => {});
  }, []);

  const loadPrices = async ({ requestOfficial = fetchOfficial, append = false } = {}) => {
    setLoading(true);
    setLoadError("");
    setLoadingOfficial(requestOfficial);
    const params = new URLSearchParams();
    if (cropName) params.set("crop_name", cropName);
    const resolveFilter = (value, category) => {
      const terms = resolveLocalizedSearchTerms(language, value, [category]);
      return terms.length === 1 ? terms[0] : value;
    };
    if (stateFilter) params.set("state", resolveFilter(stateFilter, "states"));
    if (districtFilter) params.set("district", resolveFilter(districtFilter, "districts"));
    if (marketFilter) params.set("market", resolveFilter(marketFilter, "markets"));
    if (includeUnverified) params.set("include_unverified", "true");
    if (requestOfficial) params.set("fetch_official", "true");
    params.set("limit", "100");
    if (append) params.set("offset", String(prices.length));

    try {
      const res = await apiRequest(`/markets/prices?${params.toString()}`);
      setPrices((current) => append ? [...current, ...(res.prices || [])] : (res.prices || []));
      setHasMorePrices(Boolean(res.pagination?.has_more));
      setOfficialRecords(res.official_live_records || []);
      setApiStatus(res.official_api_status || null);
    } catch (err) {
      setLoadError(`${t("marketPrices.loadError")} ${err.message || ""}`.trim());
    } finally {
      setLoading(false);
      setLoadingOfficial(false);
    }
  };

  useEffect(() => {
    loadPrices();
  }, [includeUnverified]);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setSubmitFeedback("");
    try {
      await apiRequest("/markets/prices/submit", {
        method: "POST",
        body: JSON.stringify({
          ...submitForm,
          min_price_per_quintal: Number(submitForm.min_price_per_quintal),
          max_price_per_quintal: Number(submitForm.max_price_per_quintal),
          modal_price_per_quintal: Number(submitForm.modal_price_per_quintal),
        }),
      });
      setSubmitFeedback(t("marketPrices.submitSuccess"));
      setShowSubmit(false);
      setIncludeUnverified(true);
      loadPrices();
    } catch (err) {
      setSubmitFeedback(`${t("marketPrices.submitError")} ${err.message || ""}`.trim());
    }
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
            {t("nav.marketPrices")}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {t("marketPrices.description")}
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => setShowSubmit((s) => !s)}
            className="rounded-xl border border-emerald-700 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            {showSubmit ? t("common.cancel") : t("marketPrices.submitReport")}
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={cropName}
          onChange={(e) => setCropName(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">{t("marketPrices.allCrops")}</option>
          {cropOptions.map((name) => {
            const crop = crops.find((item) => item.name === name);
            return (
            <option key={name} value={name}>
              {localizeName(name, "crops", crop?.name_te)}
            </option>
            );
          })}
        </select>

        <input
          type="text"
          placeholder={t("marketPrices.statePlaceholder")}
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />

        <input
          type="text"
          placeholder={t("marketPrices.districtPlaceholder")}
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />

        <input
          type="text"
          placeholder={t("marketPrices.marketPlaceholder")}
          value={marketFilter}
          onChange={(e) => setMarketFilter(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />

        <label className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700">
          <input
            type="checkbox"
            checked={includeUnverified}
            onChange={(e) => setIncludeUnverified(e.target.checked)}
          />
          {t("marketPrices.includeUnverified")}
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={loadPrices}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Search className="h-4 w-4" />
            {t("marketPrices.compare")}
          </button>
          <button
            type="button"
            title={loadingOfficial ? t("marketPrices.fetchingOfficial") : t("marketPrices.fetchOfficial")}
            aria-label={loadingOfficial ? t("marketPrices.fetchingOfficial") : t("marketPrices.fetchOfficial")}
            disabled={loadingOfficial}
            onClick={() => {
              setFetchOfficial(true);
              loadPrices({ requestOfficial: true });
            }}
            className="flex items-center justify-center rounded-lg border border-stone-300 px-3 py-2 text-stone-700 hover:bg-stone-100 disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loadingOfficial ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Official API Status Banner */}
      {apiStatus && (
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
            ["configured", "records_available"].includes(apiStatus.status_code)
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-semibold">{apiStatus.source_name}: </span>
            {formatAgmarknetStatus(t, apiStatus)}
          </div>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {loadError}
        </div>
      )}

      {submitFeedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {submitFeedback}
        </div>
      )}

      {/* Manual Price Submission Form */}
      {showSubmit && (
        <form
          onSubmit={handleManualSubmit}
          className="mt-5 grid gap-3 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:grid-cols-3"
        >
          <h3 className="sm:col-span-3 text-base font-bold text-stone-900">
            {t("marketPrices.submitHeading")}
          </h3>
          <select
            required
            value={submitForm.market_id}
            onChange={(e) => setSubmitForm({ ...submitForm, market_id: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            {markets.map((m) => (
              <option key={m.id} value={m.id}>
              {localizeName(m.name, "markets")} (
              {localizeName(m.district, "districts")})
              </option>
            ))}
          </select>
          <select
            required
            value={submitForm.crop_name}
            onChange={(e) => setSubmitForm({ ...submitForm, crop_name: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            {crops.map((c) => (
              <option key={c.id} value={c.name}>
              {localizeName(c.name, "crops", c.name_te)}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={submitForm.price_date}
            onChange={(e) => setSubmitForm({ ...submitForm, price_date: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            placeholder={t("marketPrices.minPricePlaceholder")}
            value={submitForm.min_price_per_quintal}
            onChange={(e) =>
              setSubmitForm({ ...submitForm, min_price_per_quintal: e.target.value })
            }
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            placeholder={t("marketPrices.maxPricePlaceholder")}
            value={submitForm.max_price_per_quintal}
            onChange={(e) =>
              setSubmitForm({ ...submitForm, max_price_per_quintal: e.target.value })
            }
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            placeholder={t("marketPrices.modalPricePlaceholder")}
            value={submitForm.modal_price_per_quintal}
            onChange={(e) =>
              setSubmitForm({ ...submitForm, modal_price_per_quintal: e.target.value })
            }
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="sm:col-span-3 rounded-lg bg-emerald-700 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            {t("marketPrices.submitForVerification")}
          </button>
        </form>
      )}

      {/* Results Table */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-stone-500">{t("common.loading")}</div>
        ) : prices.length === 0 && officialRecords.length === 0 ? (
          <div className="p-8 text-center">
            <h3 className="text-base font-bold text-stone-800">
              {t("common.dataUnavailableTitle")}
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-stone-600">
              {t("marketPrices.noDataHelp")}
            </p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-stone-200 text-sm">
            <thead className="bg-stone-50 text-left text-xs font-semibold uppercase text-stone-600">
              <tr>
                <th className="px-4 py-3">{t("marketPrices.cropColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.marketLocationColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.minColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.modalColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.maxColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.dateColumn")}</th>
                <th className="px-4 py-3">{t("marketPrices.sourceColumn")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {[...officialRecords, ...prices].map((row, idx) => (
                <tr key={row.id || `off-${idx}`} className="hover:bg-emerald-50/30">
                  <td className="px-4 py-3 font-semibold text-stone-900">
                    {localizeName(row.crop_name, "crops")}
                    <span className="block text-xs font-normal text-stone-500">
                      {localizeName(row.variety, "varieties")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-stone-900">
                      {localizeName(row.market_name, "markets")}
                    </div>
                    <div className="text-xs text-stone-500">
                      {localizeName(row.district, "districts")},{" "}
                      {localizeName(row.state, "states")}
                    </div>
                  </td>
                  <td className="px-4 py-3">₹{row.min_price_per_quintal}</td>
                  <td className="px-4 py-3 font-bold text-emerald-800">
                    ₹{row.modal_price_per_quintal}
                  </td>
                  <td className="px-4 py-3">₹{row.max_price_per_quintal}</td>
                  <td className="px-4 py-3 text-xs text-stone-600">
                    {t("marketPrices.priceDateLabel")} {row.price_date}
                    <span className="block">
                      {t("marketPrices.lastUpdatedLabel")}{" "}
                      {row.last_updated || row.updated_at || row.price_date}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ProvenanceBadge
                      sourceType={row.source_type}
                      verificationStatus={row.verification_status}
                      sourceName={row.source_name}
                    />
                    <span className="mt-1 block max-w-xs text-xs text-stone-500">{row.source_name}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {hasMorePrices && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => loadPrices({ append: true })}
            disabled={loading}
            className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            {loading ? t("common.loading") : t("marketPrices.loadMore")}
          </button>
        </div>
      )}
    </div></LocalizedContent>
  );
}
