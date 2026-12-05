import React, { useEffect, useState } from "react";
import { AlertTriangle, Calculator, Truck } from "lucide-react";
import { apiRequest } from "../../services/api";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

export default function TransportEstimatorPage() {
  const { language, t } = useLanguage();
  const [markets, setMarkets] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    origin_location: "Tenali, Guntur",
    origin_district: "Guntur",
    market_id: "",
    quantity_kg: 2000,
    vehicle_type: "lcv_3ton",
    distance_km: "",
    custom_rate_per_km: "",
    loading_unloading_fee: "",
  });
  const [estimate, setEstimate] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([apiRequest("/markets"), apiRequest("/tools/vehicles")])
      .then(([mRes, vRes]) => {
        setMarkets(mRes.markets || []);
        setVehicles(vRes.vehicles || []);
        if (mRes.markets?.length) {
          setForm((prev) => ({ ...prev, market_id: mRes.markets[0].id }));
        }
      })
      .catch(() => {});
  }, []);

  const handleCalculate = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload = {
        origin_location: form.origin_location,
        origin_district: form.origin_district || null,
        market_id: form.market_id || null,
        quantity_kg: Number(form.quantity_kg),
        vehicle_type: form.vehicle_type,
        distance_km: form.distance_km ? Number(form.distance_km) : null,
        custom_rate_per_km: form.custom_rate_per_km ? Number(form.custom_rate_per_km) : null,
        loading_unloading_fee: form.loading_unloading_fee
          ? Number(form.loading_unloading_fee)
          : null,
        save_estimate: true,
      };
      const res = await apiRequest("/tools/transport-estimate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setEstimate(res.estimate);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
        {t("nav.transport")}
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Estimate haulage, vehicle trips, and loading expenses. All figures are editable estimates.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleCalculate}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label className="block text-xs font-semibold text-stone-700">
              Starting Location (Village / Town)
            </label>
            <input
              required
              value={form.origin_location}
              onChange={(e) => setForm({ ...form, origin_location: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Origin District
              </label>
              <input
                value={form.origin_district}
                onChange={(e) => setForm({ ...form, origin_district: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Destination Market
              </label>
              <select
                value={form.market_id}
                onChange={(e) => setForm({ ...form, market_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.district})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Crop Quantity (kg)
              </label>
              <input
                type="number"
                required
                min="1"
                value={form.quantity_kg}
                onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Vehicle Type
              </label>
              <select
                value={form.vehicle_type}
                onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} (₹{v.default_rate_per_km}/km)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <div className="text-xs font-bold text-stone-700">
              Optional Assumption Overrides (Leave blank for defaults)
            </div>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="Distance (km)"
                value={form.distance_km}
                onChange={(e) => setForm({ ...form, distance_km: e.target.value })}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                min="1"
                step="0.5"
                placeholder="Rate ₹/km"
                value={form.custom_rate_per_km}
                onChange={(e) =>
                  setForm({ ...form, custom_rate_per_km: e.target.value })
                }
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                min="0"
                placeholder="Loading ₹/trip"
                value={form.loading_unloading_fee}
                onChange={(e) =>
                  setForm({ ...form, loading_unloading_fee: e.target.value })
                }
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
          >
            <Calculator className="h-4 w-4" />
            {loading ? "Calculating..." : "Calculate Transport Estimate"}
          </button>
        </form>

        <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
          {!estimate ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-stone-500">
              <Truck className="h-10 w-10 text-emerald-700/60" />
              <p className="mt-3 text-sm">
                Enter your route and crop quantity to view an itemized cost estimate.
              </p>
            </div>
          ) : (
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                Indicative Cost Estimate (Editable Assumptions)
              </div>

              <div className="mt-4 text-3xl font-extrabold text-emerald-800">
                ₹{estimate.estimated_total_cost}
              </div>
              <div className="text-xs text-stone-500">
                Approx. ₹{estimate.cost_per_quintal} per quintal ({estimate.quantity_quintals}{" "}
                quintals)
              </div>

              <dl className="mt-5 space-y-2 border-t border-stone-100 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-stone-600">Destination Market</dt>
                  <dd className="font-semibold text-stone-900">
                    {estimate.destination_market_name}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">Estimated Distance</dt>
                  <dd className="font-semibold">{estimate.distance_km} km</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">Vehicle & Trips</dt>
                  <dd className="font-semibold">
                    {estimate.trips_required} trip(s) • {estimate.vehicle_label}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    Haulage (₹{estimate.rate_per_km}/km)
                  </dt>
                  <dd className="font-semibold">₹{estimate.haulage_cost}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">Loading & Unloading</dt>
                  <dd className="font-semibold">₹{estimate.loading_unloading_fee}</dd>
                </div>
              </dl>

              <p className="mt-4 rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
                {estimate.assumptions?.disclaimer}
              </p>
            </div>
          )}
        </div>
      </div>
    </div></LocalizedContent>
  );
}
