import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { apiRequest } from "../../services/api";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import PriceTrendChart from "../../components/charts/PriceTrendChart";

export default function PriceTrendsPage() {
  const { language, t } = useLanguage();
  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [cropName, setCropName] = useState("Tomato");
  const [selectedMarketIds, setSelectedMarketIds] = useState([]);
  const [days, setDays] = useState(30);
  const [trendData, setTrendData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([apiRequest("/crops"), apiRequest("/markets")])
      .then(([cRes, mRes]) => {
        setCrops(cRes.crops || []);
        setMarkets(mRes.markets || []);
      })
      .catch(() => {});
  }, []);

  const loadTrends = () => {
    setLoading(true);
    const params = new URLSearchParams({
      crop_name: cropName,
      days: String(days),
    });
    if (selectedMarketIds.length > 0) {
      params.set("market_ids", selectedMarketIds.join(","));
    }
    apiRequest(`/markets/trends?${params.toString()}`)
      .then(setTrendData)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTrends();
  }, [cropName, days, selectedMarketIds]);

  const toggleMarket = (id) => {
    setSelectedMarketIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
        {t("nav.trends")}
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Interactive Recharts price history across verified markets and date ranges.
      </p>

      <div className="mt-5 grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-stone-700">Crop</label>
          <select
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            {crops.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700">Date Range</label>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={180}>Last 180 Days</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700">
            Compare Markets ({selectedMarketIds.length || "All"})
          </label>
          <div className="mt-1 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-stone-200 p-2">
            {markets.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-center gap-1 rounded bg-stone-50 px-2 py-0.5 text-xs"
              >
                <input
                  type="checkbox"
                  checked={selectedMarketIds.includes(m.id)}
                  onChange={() => toggleMarket(m.id)}
                />
                {m.district}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            {t("common.loading")}
          </div>
        ) : trendData?.data_available ? (
          <PriceTrendChart history={trendData.history} />
        ) : (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <div className="font-bold">Verified Historical Price Data Unavailable</div>
              <p className="mt-1">{trendData?.message}</p>
            </div>
          </div>
        )}
      </div>
    </div></LocalizedContent>
  );
}
