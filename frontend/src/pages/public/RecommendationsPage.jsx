import React, { useEffect, useState } from "react";
import { AlertCircle, Award, Info } from "lucide-react";
import { apiRequest } from "../../services/api";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import ProvenanceBadge from "../../components/common/ProvenanceBadge";

export default function RecommendationsPage() {
  const { language, t, localizeName, resolveLocalizedSearchTerms } = useLanguage();
  const [crops, setCrops] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    crop_name: "Tomato",
    quantity_kg: 2000,
    origin_state: "Andhra Pradesh",
    origin_district: "Guntur",
    vehicle_type: "lcv_3ton",
    other_expenses_per_quintal: 45,
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([apiRequest("/crops"), apiRequest("/tools/vehicles")])
      .then(([cRes, vRes]) => {
        setCrops(cRes.crops || []);
        setVehicles(vRes.vehicles || []);
      })
      .catch(() => {});
  }, []);

  const handleRecommend = async (e) => {
    e.preventDefault();
    setLoading(true);
    const resolveLocation = (value, category) => {
      const terms = resolveLocalizedSearchTerms(value, [category]);
      return terms.length === 1 ? terms[0] : value;
    };
    try {
      const res = await apiRequest("/tools/recommendations", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          origin_state: resolveLocation(form.origin_state, "states"),
          origin_district: resolveLocation(form.origin_district, "districts"),
          quantity_kg: Number(form.quantity_kg),
          other_expenses_per_quintal: Number(form.other_expenses_per_quintal),
        }),
      });
      setResult(res);
    } catch (err) {
      setResult({
        recommendation_available: false,
        missing_reasons: [err.message],
        ranked_markets: [],
        excluded_markets: [],
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
        {t("nav.recommendations")}
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Ranks markets by{" "}
        <strong>Estimated Net Return = Revenue − Transport Expense − Other Expenses</strong> using
        fresh verified prices or clearly labeled imported CSV prices. Imported CSV authenticity is
        not independently verified, so every result is an estimate, not a guaranteed quote.
      </p>

      <form
        onSubmit={handleRecommend}
        className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-6"
      >
        <select
          value={form.crop_name}
          onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        >
          {crops.map((c) => (
            <option key={c.id} value={c.name}>
              {localizeName(c.name, "crops", c.name_te)}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          required
          placeholder="Quantity (kg)"
          value={form.quantity_kg}
          onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Origin State"
          value={form.origin_state}
          onChange={(e) => setForm({ ...form, origin_state: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Origin District"
          value={form.origin_district}
          onChange={(e) => setForm({ ...form, origin_district: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <select
          value={form.vehicle_type}
          onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        >
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
        >
          {loading ? "Analyzing..." : "Find Best Market"}
        </button>
      </form>

      {result && !result.recommendation_available && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-center gap-2 text-base font-bold">
            <AlertCircle className="h-5 w-5 text-amber-700" />
            Insufficient or Outdated Data — Recommendation Withheld
          </div>
          <p className="mt-1 text-sm text-amber-900">
            To protect farmers from misleading advice, markets are not recommended when verified or
            fresh price data is unavailable:
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            {(result.missing_reasons || []).map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {result?.recommendation_available && result.recommended_market && (
        <div className="mt-6 space-y-6">
          <div className="rounded-2xl border-2 border-emerald-600 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                <Award className="h-4 w-4" />
                Top Recommended Market
              </span>
              <ProvenanceBadge
                sourceType={result.recommended_market.source_type}
                verificationStatus={result.recommended_market.verification_status}
                sourceName={result.recommended_market.data_source}
              />
            </div>

            <h2 className="mt-3 text-2xl font-extrabold text-stone-900">
              {localizeName(result.recommended_market.market_name, "markets")}
            </h2>
            <p className="text-sm text-stone-600">
              {localizeName(result.recommended_market.district, "districts")},{" "}
              {localizeName(result.recommended_market.state, "states")} •{" "}
              {result.recommended_market.distance_km} km away • Price date{" "}
              {result.recommended_market.price_date} • Last updated{" "}
              {result.recommended_market.last_updated}
            </p>
            {result.recommended_market.source_type === "imported_csv" && (
              <p className="mt-2 text-sm font-semibold text-amber-800">
                Imported CSV price: dataset authenticity is not independently verified.
              </p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
                <div className="text-xs text-stone-500">Expected Revenue</div>
                <div className="mt-1 text-xl font-bold text-stone-900">
                  ₹{result.recommended_market.estimated_revenue}
                </div>
              </div>
              <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
                <div className="text-xs text-stone-500">Est. Transport Expense</div>
                <div className="mt-1 text-xl font-bold text-amber-700">
                  -₹{result.recommended_market.transportation_expense}
                </div>
              </div>
              <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
                <div className="text-xs text-stone-500">Other Mandi Expenses</div>
                <div className="mt-1 text-xl font-bold text-stone-700">
                  -₹{result.recommended_market.other_expenses}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-700 p-4 text-white">
                <div className="text-xs text-emerald-100">Estimated Net Return</div>
                <div className="mt-1 text-2xl font-extrabold">
                  ₹{result.recommended_market.estimated_net_return}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50 text-left text-xs font-semibold uppercase text-stone-600">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Market</th>
                  <th className="px-4 py-3">Distance</th>
                  <th className="px-4 py-3">Modal Price</th>
                  <th className="px-4 py-3">Revenue</th>
                  <th className="px-4 py-3">Transport</th>
                  <th className="px-4 py-3">Net Return</th>
                  <th className="px-4 py-3">Source & Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {result.ranked_markets.map((m, idx) => (
                  <tr key={m.market_id}>
                    <td className="px-4 py-3 font-bold">#{idx + 1}</td>
                    <td className="px-4 py-3 font-medium">
                      {localizeName(m.market_name, "markets")}
                      <span className="block text-xs text-stone-500">
                        {localizeName(m.district, "districts")} • Buyer requests:{" "}
                        {m.buyer_demand_requests}
                      </span>
                    </td>
                    <td className="px-4 py-3">{m.distance_km} km</td>
                    <td className="px-4 py-3">₹{m.selling_price_per_quintal}/q</td>
                    <td className="px-4 py-3">₹{m.estimated_revenue}</td>
                    <td className="px-4 py-3 text-amber-800">₹{m.transportation_expense}</td>
                    <td className="px-4 py-3 font-bold text-emerald-800">
                      ₹{m.estimated_net_return}
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      {m.data_source}
                      <span className="block">Price date: {m.price_date}</span>
                      <span className="block">Last updated: {m.last_updated}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result?.excluded_markets?.length > 0 && (
        <div className="mt-6 rounded-xl border border-stone-200 bg-white p-4 text-xs text-stone-600">
          <div className="flex items-center gap-1.5 font-bold text-stone-800">
            <Info className="h-4 w-4 text-stone-500" />
            Excluded Markets ({result.excluded_markets.length})
          </div>
          <ul className="mt-2 space-y-1">
            {result.excluded_markets.map((ex) => (
              <li key={ex.market_id}>
                <strong>{localizeName(ex.market_name, "markets")}:</strong> {ex.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div></LocalizedContent>
  );
}
