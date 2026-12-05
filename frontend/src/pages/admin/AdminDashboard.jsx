import React, { useEffect, useState } from "react";
import { Check, RefreshCw, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { apiRequest } from "../../services/api";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import ProvenanceBadge from "../../components/common/ProvenanceBadge";
import { formatAgmarknetStatus } from "../../i18n";

export default function AdminDashboard() {
  const { language, t } = useLanguage();
  const [tab, setTab] = useState("prices");
  const [metrics, setMetrics] = useState({});
  const [prices, setPrices] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [crops, setCrops] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState("warning");
  const [syncingAgmarknet, setSyncingAgmarknet] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [unitConfirmed, setUnitConfirmed] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  const [priceForm, setPriceForm] = useState({
    market_id: "",
    crop_name: "Tomato",
    variety: "FAQ",
    min_price_per_quintal: "",
    max_price_per_quintal: "",
    modal_price_per_quintal: "",
    price_date: new Date().toISOString().slice(0, 10),
    source_type: "admin_verified",
    source_name: "Admin Verified Mandi Entry",
  });

  const [marketForm, setMarketForm] = useState({
    name: "",
    market_type: "APMC",
    state: "Andhra Pradesh",
    district: "",
    latitude: "",
    longitude: "",
  });

  const [cropForm, setCropForm] = useState({
    name: "",
    name_te: "",
    category: "Vegetables",
  });

  const loadAll = async () => {
    try {
      const [ov, pr, al, mk, cr, us, rp] = await Promise.all([
        apiRequest("/admin/overview"),
        apiRequest("/admin/prices"),
        apiRequest("/admin/audit-logs"),
        apiRequest("/markets"),
        apiRequest("/crops"),
        apiRequest("/admin/users"),
        apiRequest("/admin/reports"),
      ]);
      setMetrics(ov.metrics || {});
      setPrices(pr.prices || []);
      setAuditLogs(al.audit_logs || []);
      setMarkets(mk.markets || []);
      if (mk.markets?.length && !priceForm.market_id) {
        setPriceForm((p) => ({ ...p, market_id: mk.markets[0].id }));
      }
      setCrops(cr.crops || []);
      setUsers(us.users || []);
      setReports(rp.reports || []);
    } catch (err) {
      setFeedback(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSyncAgmarknet = async () => {
    setFeedback("");
    setSyncingAgmarknet(true);
    try {
      const res = await apiRequest("/admin/sync-agmarknet", { method: "POST" });
      setFeedback(formatAgmarknetStatus(t, res, "admin"));
      setFeedbackTone(res.status_code === "sync_complete" ? "success" : "warning");
      loadAll();
    } catch (err) {
      setFeedback(`${t("admin.agmarknet.syncRequestFailed")} ${err.message || ""}`.trim());
      setFeedbackTone("warning");
    } finally {
      setSyncingAgmarknet(false);
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!csvFile || !unitConfirmed) return;
    setFeedback("");
    setImportingCsv(true);
    try {
      const body = new FormData();
      body.append("file", csvFile);
      body.append("price_unit", "INR/quintal");
      const result = await apiRequest("/admin/import-market-prices", {
        method: "POST",
        body,
      });
      setFeedback(`${result.message} Backup: ${result.backup_file || "not needed"}.`);
      setCsvFile(null);
      setUnitConfirmed(false);
      e.target.reset();
      loadAll();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setImportingCsv(false);
    }
  };

  const handleAddVerifiedPrice = async (e) => {
    e.preventDefault();
    setFeedback("");
    try {
      const res = await apiRequest("/admin/prices", {
        method: "POST",
        body: JSON.stringify({
          ...priceForm,
          min_price_per_quintal: Number(priceForm.min_price_per_quintal),
          max_price_per_quintal: Number(priceForm.max_price_per_quintal),
          modal_price_per_quintal: Number(priceForm.modal_price_per_quintal),
        }),
      });
      setFeedback(`Added verified price! Alerts triggered: ${res.alerts_triggered}`);
      loadAll();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleVerifyPrice = async (id, statusVal) => {
    await apiRequest(`/admin/prices/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ verification_status: statusVal, reason: `Admin ${statusVal}` }),
    });
    loadAll();
  };

  const handleToggleUser = async (userId, nextState) => {
    await apiRequest(`/admin/users/${userId}/status?is_active=${nextState}`, {
      method: "PATCH",
    });
    loadAll();
  };

  const handleAddMarket = async (e) => {
    e.preventDefault();
    await apiRequest("/admin/markets", {
      method: "POST",
      body: JSON.stringify({
        ...marketForm,
        latitude: Number(marketForm.latitude),
        longitude: Number(marketForm.longitude),
      }),
    });
    setMarketForm({
      name: "",
      market_type: "APMC",
      state: "Andhra Pradesh",
      district: "",
      latitude: "",
      longitude: "",
    });
    loadAll();
  };

  const handleAddCrop = async (e) => {
    e.preventDefault();
    await apiRequest("/admin/crops", {
      method: "POST",
      body: JSON.stringify(cropForm),
    });
    setCropForm({ name: "", name_te: "", category: "Vegetables" });
    loadAll();
  };

  const handleResolveReport = async (id, statusVal) => {
    await apiRequest(`/admin/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: statusVal, admin_notes: `Marked ${statusVal} by admin.` }),
    });
    loadAll();
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-7 w-7 text-emerald-700" />
          <h1 className="text-2xl font-bold text-stone-900">{t("admin.title")}</h1>
        </div>
        <button
          type="button"
          onClick={handleSyncAgmarknet}
          disabled={syncingAgmarknet}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${syncingAgmarknet ? "animate-spin" : ""}`} />
          {syncingAgmarknet ? t("admin.agmarknet.syncing") : t("admin.agmarknet.syncButton")}
        </button>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          { label: t("admin.farmers"), val: metrics.total_farmers ?? 0 },
          { label: t("admin.buyers"), val: metrics.total_buyers ?? 0 },
          { label: t("admin.listings"), val: metrics.total_crop_listings ?? 0 },
          { label: t("admin.requests"), val: metrics.total_purchase_requests ?? 0 },
          { label: "Pending Prices", val: metrics.pending_price_verifications ?? 0 },
          { label: "Open Reports", val: metrics.open_reports ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium text-stone-500">{k.label}</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-800">{k.val}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-4 rounded-xl border p-3 text-sm ${
            feedbackTone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {feedback}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { id: "prices", label: t("admin.verifyPrices") },
          { id: "markets", label: t("admin.manageMarkets") },
          { id: "crops", label: t("admin.manageCrops") },
          { id: "users", label: t("admin.manageUsers") },
          { id: "reports", label: t("admin.reports") },
        ].map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === tb.id ? "bg-emerald-700 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "prices" && (
          <div className="space-y-6">
            <form
              onSubmit={handleImportCsv}
              className="grid gap-3 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm sm:grid-cols-4"
            >
              <h3 className="sm:col-span-4 font-bold text-stone-900">
                Import AGMARKNET-Format CSV Prices
              </h3>
              <input
                type="file"
                accept=".csv,text/csv"
                required
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <label className="flex items-start gap-2 text-xs text-stone-700 sm:col-span-2">
                <input
                  type="checkbox"
                  required
                  checked={unitConfirmed}
                  onChange={(e) => setUnitConfirmed(e.target.checked)}
                />
                I confirm the CSV prices are in INR per quintal. The dataset authenticity is not
                independently verified.
              </label>
              <button
                type="submit"
                disabled={!csvFile || !unitConfirmed || importingCsv}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {importingCsv ? "Importing..." : "Upload and Import CSV"}
              </button>
            </form>

            <form
              onSubmit={handleAddVerifiedPrice}
              className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:grid-cols-4"
            >
              <h3 className="sm:col-span-4 font-bold text-stone-900">
                Add Admin-Verified Mandi Price Record
              </h3>
              <select
                value={priceForm.market_id}
                onChange={(e) => setPriceForm({ ...priceForm, market_id: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                value={priceForm.crop_name}
                onChange={(e) => setPriceForm({ ...priceForm, crop_name: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={priceForm.price_date}
                onChange={(e) => setPriceForm({ ...priceForm, price_date: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Min ₹/q"
                type="number"
                required
                value={priceForm.min_price_per_quintal}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, min_price_per_quintal: e.target.value })
                }
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Modal ₹/q"
                type="number"
                required
                value={priceForm.modal_price_per_quintal}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, modal_price_per_quintal: e.target.value })
                }
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Max ₹/q"
                type="number"
                required
                value={priceForm.max_price_per_quintal}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, max_price_per_quintal: e.target.value })
                }
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 rounded-lg bg-emerald-700 py-2 text-sm font-bold text-white"
              >
                Save Verified Price
              </button>
            </form>

            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-stone-200 text-sm">
                <thead className="bg-stone-50 text-left text-xs font-semibold uppercase text-stone-600">
                  <tr>
                    <th className="px-4 py-3">Crop / Market</th>
                    <th className="px-4 py-3">Modal (₹/q)</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recorded By</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {prices.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{p.crop_name}</div>
                        <div className="text-xs text-stone-500">{p.market_name}</div>
                      </td>
                      <td className="px-4 py-3 font-bold">₹{p.modal_price_per_quintal}</td>
                      <td className="px-4 py-3 text-xs">{p.price_date}</td>
                      <td className="px-4 py-3">
                        <ProvenanceBadge
                          sourceType={p.source_type}
                          verificationStatus={p.verification_status}
                          sourceName={p.source_name}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600">{p.recorded_by_email}</td>
                      <td className="px-4 py-3">
                        {p.verification_status === "pending" && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleVerifyPrice(p.id, "verified")}
                              className="rounded bg-emerald-700 p-1.5 text-white"
                              title="Verify"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerifyPrice(p.id, "rejected")}
                              className="rounded bg-red-600 p-1.5 text-white"
                              title="Reject"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h3 className="font-bold text-stone-900">Price Audit Trail</h3>
              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="rounded-lg bg-stone-50 p-2.5">
                    <strong>{log.action.toUpperCase()}</strong> by {log.actor_email} •{" "}
                    {log.created_at} — {log.reason}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "markets" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddMarket}
              className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-6"
            >
              <input
                required
                placeholder="Market Name"
                value={marketForm.name}
                onChange={(e) => setMarketForm({ ...marketForm, name: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                required
                placeholder="District"
                value={marketForm.district}
                onChange={(e) => setMarketForm({ ...marketForm, district: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                step="any"
                placeholder="Latitude"
                value={marketForm.latitude}
                onChange={(e) => setMarketForm({ ...marketForm, latitude: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                step="any"
                placeholder="Longitude"
                value={marketForm.longitude}
                onChange={(e) => setMarketForm({ ...marketForm, longitude: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
              >
                Add Market
              </button>
            </form>
            <div className="grid gap-3 sm:grid-cols-2">
              {markets.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4"
                >
                  <div>
                    <div className="font-bold">{m.name}</div>
                    <div className="text-xs text-stone-500">
                      {m.district}, {m.state} ({m.market_type})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => apiRequest(`/admin/markets/${m.id}`, { method: "DELETE" }).then(loadAll)}
                    className="rounded-lg border border-red-200 p-2 text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "crops" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddCrop}
              className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-4"
            >
              <input
                required
                placeholder="Crop Name (English)"
                value={cropForm.name}
                onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Telugu Name"
                value={cropForm.name_te}
                onChange={(e) => setCropForm({ ...cropForm, name_te: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Category"
                value={cropForm.category}
                onChange={(e) => setCropForm({ ...cropForm, category: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
              >
                Add Crop
              </button>
            </form>
            <div className="grid gap-3 sm:grid-cols-3">
              {crops.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4"
                >
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="text-xs text-stone-500">
                      {c.name_te} • {c.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => apiRequest(`/admin/crops/${c.id}`, { method: "DELETE" }).then(loadAll)}
                    className="rounded-lg border border-red-200 p-2 text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "users" && (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50 text-left text-xs font-semibold uppercase text-stone-600">
                <tr>
                  <th className="px-4 py-3">Name / Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{u.display_name}</div>
                      <div className="text-xs text-stone-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 uppercase text-xs font-bold">{u.role}</td>
                    <td className="px-4 py-3 text-xs">{u.district}, {u.state}</td>
                    <td className="px-4 py-3 text-xs">
                      {u.is_active ? "Active" : "Deactivated"}
                    </td>
                    <td className="px-4 py-3">
                      {u.role !== "admin" && (
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u.id, !u.is_active)}
                          className="rounded-lg border border-stone-300 px-3 py-1 text-xs font-semibold"
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "reports" && (
          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
                No reports or complaints filed.
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
                >
                  <div>
                    <div className="font-bold text-stone-900">
                      [{r.category}] {r.subject}
                    </div>
                    <p className="text-xs text-stone-600">{r.description}</p>
                    <div className="mt-1 text-xs text-stone-500">
                      Reporter: {r.reporter_email} • Status: <strong>{r.status}</strong>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, "resolved")}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, "dismissed")}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div></LocalizedContent>
  );
}
