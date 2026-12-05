import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bell,
  Calculator,
  Edit3,
  LogOut,
  MapPin,
  MessageSquare,
  PlusCircle,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import { apiRequest, resolveImageUrl } from "../../services/api";
import ProvenanceBadge from "../../components/common/ProvenanceBadge";

export default function FarmerDashboard() {
  const { user, refreshProfile, logout } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [tab, setTab] = useState("listings");
  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [listings, setListings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [marketPrices, setMarketPrices] = useState([]);
  const [threads, setThreads] = useState([]);
  const [activePeer, setActivePeer] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [feedback, setFeedback] = useState("");

  const profile = user?.profile || {};
  const [profileForm, setProfileForm] = useState({
    full_name: profile.full_name || "",
    mobile_number: user?.mobile_number || "",
    state: profile.state || "",
    district: profile.district || "",
    village: profile.village || "",
  });

  const [editingId, setEditingId] = useState(null);
  const [listingForm, setListingForm] = useState({
    crop_name: "Tomato",
    crop_variety: "",
    available_quantity_kg: "",
    expected_price_per_quintal: "",
    harvest_date: new Date().toISOString().slice(0, 10),
    description: "",
    pickup_location: `${profile.village || ""}, ${profile.district || ""}`.replace(/^,\s*/, ""),
    image_urls: [],
  });
  const [uploading, setUploading] = useState(false);

  const [alertForm, setAlertForm] = useState({
    crop_name: "Tomato",
    market_id: "",
    target_price_per_quintal: "",
    condition: "gte",
  });

  const loadAll = async () => {
    try {
      const [cRes, mRes, lRes, rRes, aRes, msgRes, priceRes] = await Promise.all([
        apiRequest("/crops"),
        apiRequest("/markets"),
        apiRequest("/listings/my"),
        apiRequest("/purchase-requests"),
        apiRequest("/alerts"),
        apiRequest("/messages"),
        apiRequest("/markets/prices?limit=5"),
      ]);
      setCrops(cRes.crops || []);
      setMarkets(mRes.markets || []);
      if (mRes.markets?.length && !alertForm.market_id) {
        setAlertForm((p) => ({ ...p, market_id: mRes.markets[0].id }));
      }
      setListings(lRes.listings || []);
      setRequests(rRes.purchase_requests || []);
      setAlerts(aRes.alerts || []);
      setMarketPrices(priceRes.prices || []);
      setThreads(msgRes.threads || []);
    } catch (err) {
      setFeedback(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadChat = (peerId) => {
    setActivePeer(peerId);
    apiRequest(`/messages?peer_id=${peerId}`)
      .then((res) => setChatMessages(res.messages || []))
      .catch(() => {});
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiRequest("/listings/upload-image", {
        method: "POST",
        body: fd,
      });
      setListingForm((prev) => ({
        ...prev,
        image_urls: [...prev.image_urls, res.url],
      }));
    } catch (err) {
      setFeedback(`Image upload failed: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveListing = async (e) => {
    e.preventDefault();
    setFeedback("");
    try {
      const payload = {
        ...listingForm,
        available_quantity_kg: Number(listingForm.available_quantity_kg),
        expected_price_per_quintal: Number(listingForm.expected_price_per_quintal),
      };
      if (editingId) {
        await apiRequest(`/listings/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback("Crop listing updated.");
      } else {
        await apiRequest("/listings", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback("New crop listing published to marketplace!");
      }
      setEditingId(null);
      setListingForm({
        crop_name: "Tomato",
        crop_variety: "",
        available_quantity_kg: "",
        expected_price_per_quintal: "",
        harvest_date: new Date().toISOString().slice(0, 10),
        description: "",
        pickup_location: `${profile.village || ""}, ${profile.district || ""}`.replace(/^,\s*/, ""),
        image_urls: [],
      });
      setTab("listings");
      loadAll();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleDeleteListing = async (id) => {
    await apiRequest(`/listings/${id}`, { method: "DELETE" });
    loadAll();
  };

  const handleRequestDecision = async (reqId, statusVal) => {
    await apiRequest(`/purchase-requests/${reqId}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: statusVal,
        farmer_response_note: statusVal === "accepted" ? "Offer accepted by farmer." : "Offer declined.",
      }),
    });
    loadAll();
  };

  const handleCreateAlert = async (e) => {
    e.preventDefault();
    await apiRequest("/alerts", {
      method: "POST",
      body: JSON.stringify({
        ...alertForm,
        target_price_per_quintal: Number(alertForm.target_price_per_quintal),
      }),
    });
    setAlertForm((p) => ({ ...p, target_price_per_quintal: "" }));
    loadAll();
  };

  const handleDeleteAlert = async (id) => {
    await apiRequest(`/alerts/${id}`, { method: "DELETE" });
    loadAll();
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!activePeer || !chatText.trim()) return;
    await apiRequest("/messages", {
      method: "POST",
      body: JSON.stringify({ recipient_id: activePeer, body: chatText }),
    });
    setChatText("");
    loadChat(activePeer);
    loadAll();
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    await apiRequest("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(profileForm),
    });
    await refreshProfile();
    setFeedback("Farmer profile updated.");
  };

  const quickTools = [
    { to: "/markets/prices", label: t("nav.marketPrices"), icon: BarChart3 },
    { to: "/markets/nearby", label: t("nav.nearbyMarkets"), icon: MapPin },
    { to: "/tools/recommendations", label: t("nav.recommendations"), icon: Award },
    { to: "/tools/transport-estimator", label: t("nav.transport"), icon: Calculator },
    { to: "/markets/trends", label: t("nav.trends"), icon: TrendingUp },
  ];

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Welcome & Location Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-900 to-emerald-700 p-6 text-white shadow-sm">
        <div>
          <h1 className="text-2xl font-bold">
            {t("farmer.welcome")}, {profile.full_name || user?.email}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-100">
            <MapPin className="h-4 w-4" />
            {profile.village}, {profile.district}, {profile.state} • {user?.mobile_number}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate("/");
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/25"
        >
          <LogOut className="h-4 w-4" />
          {t("nav.logout")}
        </button>
      </div>

      {/* Quick Market Tools Strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {quickTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.to}
              to={tool.to}
              className="flex items-center gap-2.5 rounded-xl border border-emerald-100 bg-white p-3.5 text-xs font-semibold text-emerald-900 shadow-sm transition hover:border-emerald-400"
            >
              <Icon className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{tool.label}</span>
            </Link>
          );
        })}
      </div>

      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-stone-900">Recent Market Prices</h2>
          <Link to="/markets/prices" className="text-sm font-semibold text-emerald-800 hover:underline">
            Compare all prices
          </Link>
        </div>
        {marketPrices.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">No imported or verified price records are available yet.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {marketPrices.map((price) => (
              <div key={price.id} className="rounded-xl border border-stone-200 p-3">
                <div className="font-semibold text-stone-900">{price.crop_name}</div>
                <div className="text-xs text-stone-600">
                  {price.market_name} • {price.district}, {price.state}
                </div>
                <div className="mt-1 text-sm font-bold text-emerald-800">
                  ₹{price.modal_price_per_quintal}/quintal
                </div>
                <div className="mt-1 text-xs text-stone-500">Price date: {price.price_date}</div>
                <div className="text-xs text-stone-500">
                  Last updated: {price.last_updated || price.updated_at}
                </div>
                <div className="mt-2">
                  <ProvenanceBadge
                    sourceType={price.source_type}
                    verificationStatus={price.verification_status}
                    sourceName={price.source_name}
                  />
                </div>
                <div className="mt-1 text-xs text-stone-500">{price.source_name}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {feedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { id: "listings", label: `${t("farmer.myListings")} (${listings.length})`, icon: ShoppingBag },
          { id: "add", label: editingId ? "Edit Crop Listing" : t("farmer.addListing"), icon: PlusCircle },
          { id: "buyers", label: `${t("farmer.interestedBuyers")} (${requests.length})`, icon: ShoppingBag },
          { id: "alerts", label: `${t("farmer.priceAlerts")} (${alerts.length})`, icon: Bell },
          { id: "messages", label: t("farmer.messages"), icon: MessageSquare },
          { id: "profile", label: t("farmer.profileLocation"), icon: MapPin },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                tab === item.id
                  ? "bg-emerald-700 text-white"
                  : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {tab === "listings" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.length === 0 ? (
              <div className="sm:col-span-3 rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No crop listings yet. Click <strong>{t("farmer.addListing")}</strong> to publish your
                produce.
              </div>
            ) : (
              listings.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                >
                  {item.image_urls?.[0] && (
                    <img
                      src={resolveImageUrl(item.image_urls[0])}
                      alt={item.crop_name}
                      className="h-40 w-full object-cover"
                    />
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-stone-900">{item.crop_name}</h3>
                        <p className="text-xs text-stone-500">{item.crop_variety}</p>
                      </div>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">
                        ₹{item.expected_price_per_quintal}/q
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-stone-600">
                      Quantity: <strong>{item.available_quantity_kg} kg</strong> • Harvest:{" "}
                      {item.harvest_date}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">{item.pickup_location}</p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setListingForm({
                            crop_name: item.crop_name,
                            crop_variety: item.crop_variety,
                            available_quantity_kg: item.available_quantity_kg,
                            expected_price_per_quintal: item.expected_price_per_quintal,
                            harvest_date: item.harvest_date,
                            description: item.description || "",
                            pickup_location: item.pickup_location,
                            image_urls: item.image_urls || [],
                          });
                          setTab("add");
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-stone-300 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteListing(item.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "add" && (
          <form
            onSubmit={handleSaveListing}
            className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:grid-cols-2"
          >
            <div>
              <label className="block text-xs font-semibold text-stone-700">Crop Name</label>
              <input
                type="text"
                required
                value={listingForm.crop_name}
                onChange={(e) => setListingForm({ ...listingForm, crop_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Crop Variety</label>
              <input
                required
                placeholder="e.g. Arka Rakshak / Teja"
                value={listingForm.crop_variety}
                onChange={(e) => setListingForm({ ...listingForm, crop_variety: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Available Quantity (kg)
              </label>
              <input
                type="number"
                required
                min="1"
                value={listingForm.available_quantity_kg}
                onChange={(e) =>
                  setListingForm({ ...listingForm, available_quantity_kg: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Expected Price (₹ / quintal)
              </label>
              <input
                type="number"
                required
                min="1"
                value={listingForm.expected_price_per_quintal}
                onChange={(e) =>
                  setListingForm({ ...listingForm, expected_price_per_quintal: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Harvest Date</label>
              <input
                type="date"
                required
                value={listingForm.harvest_date}
                onChange={(e) => setListingForm({ ...listingForm, harvest_date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Pickup Location</label>
              <input
                required
                value={listingForm.pickup_location}
                onChange={(e) =>
                  setListingForm({ ...listingForm, pickup_location: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700">
                Crop Description
              </label>
              <textarea
                rows={3}
                value={listingForm.description}
                onChange={(e) => setListingForm({ ...listingForm, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700">
                Upload Crop Photographs (JPEG/PNG/WebP, max 5MB)
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100">
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading..." : "Choose Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
                {listingForm.image_urls.map((url, i) => (
                  <img
                    key={i}
                    src={resolveImageUrl(url)}
                    alt="Crop preview"
                    className="h-14 w-14 rounded-lg border border-stone-200 object-cover"
                  />
                ))}
              </div>
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <button
                type="submit"
                className="rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
              >
                {editingId ? "Save Changes" : "Publish Crop Listing"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setTab("listings");
                  }}
                  className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700"
                >
                  {t("common.cancel")}
                </button>
              )}
            </div>
          </form>
        )}

        {tab === "buyers" && (
          <div className="space-y-3">
            {requests.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No purchase requests from buyers yet.
              </div>
            ) : (
              requests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <h3 className="font-bold text-stone-900">
                      {req.crop_name} ({req.crop_variety}) — Buyer: {req.buyer_name}
                    </h3>
                    <p className="text-xs text-stone-600">
                      Requested: <strong>{req.required_quantity_kg} kg</strong> at{" "}
                      <strong>₹{req.offered_price_per_quintal}/q</strong> • {req.buyer_district},{" "}
                      {req.buyer_state}
                    </p>
                    {req.buyer_note && (
                      <p className="mt-1 text-xs italic text-stone-500">"{req.buyer_note}"</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold uppercase text-stone-800">
                      {req.status}
                    </span>
                    {req.status === "pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRequestDecision(req.id, "accepted")}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          {t("farmer.accept")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDecision(req.id, "rejected")}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                        >
                          {t("farmer.reject")}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTab("messages");
                        loadChat(req.buyer_id);
                      }}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700"
                    >
                      Chat
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "alerts" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateAlert}
              className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
            >
              <h3 className="font-bold text-stone-900">Create Verified Price Alert</h3>
              <p className="text-xs text-stone-500">
                Alerts trigger ONLY on actual verified AGMARKNET or Admin-verified mandi price
                updates.
              </p>
              <select
                value={alertForm.crop_name}
                onChange={(e) => setAlertForm({ ...alertForm, crop_name: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={alertForm.market_id}
                onChange={(e) => setAlertForm({ ...alertForm, market_id: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.district})
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min="1"
                placeholder="Target Price (₹ / quintal)"
                value={alertForm.target_price_per_quintal}
                onChange={(e) =>
                  setAlertForm({ ...alertForm, target_price_per_quintal: e.target.value })
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white"
              >
                Create Price Alert
              </button>
            </form>

            <div className="space-y-3">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <div className="font-bold text-stone-900">
                      {al.crop_name} @ {al.market_name}
                    </div>
                    <div className="text-xs text-stone-600">
                      Notify when price ≥ ₹{al.target_price_per_quintal}/q
                    </div>
                    {al.last_triggered_at && (
                      <div className="mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                        Triggered at ₹{al.last_triggered_price}/q ({al.last_triggered_source})
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAlert(al.id)}
                    className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "messages" && (
          <div className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm lg:grid-cols-3">
            <div className="border-r border-stone-100 pr-3">
              <h3 className="mb-2 text-xs font-bold uppercase text-stone-500">Conversations</h3>
              {threads.length === 0 ? (
                <p className="text-xs text-stone-500">No messages yet.</p>
              ) : (
                threads.map((th) => (
                  <button
                    key={th.peer_id}
                    type="button"
                    onClick={() => loadChat(th.peer_id)}
                    className={`mb-1.5 w-full rounded-lg p-2.5 text-left text-xs ${
                      activePeer === th.peer_id ? "bg-emerald-50 font-semibold" : "hover:bg-stone-50"
                    }`}
                  >
                    <div className="text-stone-900">{th.peer_name}</div>
                    <div className="truncate text-stone-500">{th.last_message}</div>
                  </button>
                ))
              )}
            </div>
            <div className="flex flex-col lg:col-span-2">
              {!activePeer ? (
                <div className="flex h-64 items-center justify-center text-sm text-stone-500">
                  Select a conversation or click Chat on a buyer request.
                </div>
              ) : (
                <>
                  <div className="h-64 space-y-2 overflow-y-auto rounded-lg bg-stone-50 p-3">
                    {chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`max-w-[75%] rounded-xl px-3 py-2 text-xs ${
                          m.sender_id === user.id
                            ? "ml-auto bg-emerald-700 text-white"
                            : "bg-white text-stone-800 ring-1 ring-stone-200"
                        }`}
                      >
                        {m.body}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
                    <input
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Write a message..."
                      className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
                    >
                      Send
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}

        {tab === "profile" && (
          <form
            onSubmit={handleUpdateProfile}
            className="grid max-w-xl gap-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700">Full Name</label>
              <input
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Mobile</label>
              <input
                value={profileForm.mobile_number}
                onChange={(e) => setProfileForm({ ...profileForm, mobile_number: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">State</label>
              <input
                value={profileForm.state}
                onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">District</label>
              <input
                value={profileForm.district}
                onChange={(e) => setProfileForm({ ...profileForm, district: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Village</label>
              <input
                value={profileForm.village}
                onChange={(e) => setProfileForm({ ...profileForm, village: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white"
            >
              {t("common.save")}
            </button>
          </form>
        )}
      </div>
    </div></LocalizedContent>
  );
}
