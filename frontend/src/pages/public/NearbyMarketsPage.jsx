import React, { useEffect, useState } from "react";
import { MapPin, Navigation } from "lucide-react";
import { apiRequest } from "../../services/api";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import LeafletMarketMap from "../../components/maps/LeafletMarketMap";

export default function NearbyMarketsPage() {
  const { language, t, localizeName, resolveLocalizedSearchTerms } = useLanguage();
  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [originCoords, setOriginCoords] = useState(null);
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [originDistrict, setOriginDistrict] = useState("Guntur");
  const [cropName, setCropName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/crops").then((r) => setCrops(r.crops || [])).catch(() => {});
  }, []);

  const loadMarkets = () => {
    setLoading(true);
    const params = new URLSearchParams();
    const resolveLocation = (value, category) => {
      const terms = resolveLocalizedSearchTerms(value, [category]);
      return terms.length === 1 ? terms[0] : value;
    };
    if (stateFilter) params.set("state", resolveLocation(stateFilter, "states"));
    if (districtFilter) params.set("district", resolveLocation(districtFilter, "districts"));
    if (originDistrict) {
      params.set("origin_district", resolveLocation(originDistrict, "districts"));
    }
    if (cropName) params.set("crop_name", cropName);

    apiRequest(`/markets?${params.toString()}`)
      .then((res) => {
        setMarkets(res.markets || []);
        setOriginCoords(res.origin_coordinates || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMarkets();
  }, []);

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
        {t("nav.nearbyMarkets")}
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Explore APMC yards and Rythu Bazars on OpenStreetMap with distance estimates and verified
        crop prices where available.
      </p>

      <div className="mt-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="text"
          placeholder="Your Origin District (e.g. Guntur)"
          value={originDistrict}
          onChange={(e) => setOriginDistrict(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Filter by State"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Filter by Market District"
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <select
          value={cropName}
          onChange={(e) => setCropName(e.target.value)}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">All Supported Crops</option>
          {crops.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadMarkets}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Find Markets
        </button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <LeafletMarketMap markets={markets} originCoords={originCoords} />
        </div>

        <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1 lg:col-span-2">
          {loading ? (
            <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
              {t("common.loading")}
            </div>
          ) : markets.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
              {t("common.noResults")}
            </div>
          ) : (
            markets.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-stone-900">
                      {localizeName(m.name, "markets")}
                    </h3>
                    <p className="flex items-center gap-1 text-xs text-stone-500">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                      {localizeName(m.district, "districts")},{" "}
                      {localizeName(m.state, "states")} • {m.market_type}
                    </p>
                  </div>
                  {m.distance_km !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <Navigation className="h-3 w-3" />
                      {m.distance_km} km
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {(m.supported_crops || []).map((c) => (
                    <span
                      key={c}
                      className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700"
                    >
                      {localizeName(c, "crops")}
                    </span>
                  ))}
                </div>

                {cropName && (
                  <div className="mt-2.5 border-t border-stone-100 pt-2 text-xs">
                    {m.latest_verified_price ? (
                      <span className="font-semibold text-emerald-800">
                        Verified Modal Price: ₹
                        {m.latest_verified_price.modal_price_per_quintal}/q (
                        {m.latest_verified_price.price_date})
                      </span>
                    ) : (
                      <span className="text-amber-700">
                        Verified price for {localizeName(cropName, "crops")} currently unavailable at this market.
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div></LocalizedContent>
  );
}
