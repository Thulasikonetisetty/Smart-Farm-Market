import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LogOut, MapPin, MessageSquare, Search, ShoppingBag, Store } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import { apiRequest, resolveImageUrl } from "../../services/api";

export default function BuyerDashboard() {
  const { user, refreshProfile, logout } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState(searchParams.get("chatPeer") ? "messages" : "browse");
  const [listings, setListings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [threads, setThreads] = useState([]);
  const [activePeer, setActivePeer] = useState(searchParams.get("chatPeer"));
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [feedback, setFeedback] = useState("");

  const [filters, setFilters] = useState({
    search: "",
    state: "",
    district: "",
    max_price: "",
    min_quantity_kg: "",
  });

  const [selectedListing, setSelectedListing] = useState(null);
  const [offerForm, setOfferForm] = useState({
    required_quantity_kg: "",
    offered_price_per_quintal: "",
    buyer_note: "",
  });

  const profile = user?.profile || {};
  const [profileForm, setProfileForm] = useState({
    business_name: profile.business_name || "",
    mobile_number: user?.mobile_number || "",
    state: profile.state || "",
    district: profile.district || "",
    buyer_type: profile.buyer_type || "wholesaler",
  });

  const loadData = async () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const [lRes, rRes, mRes] = await Promise.all([
      apiRequest(`/listings?${params.toString()}`),
      apiRequest("/purchase-requests"),
      apiRequest("/messages"),
    ]);
    setListings(lRes.listings || []);
    setRequests(rRes.purchase_requests || []);
    setThreads(mRes.threads || []);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const loadChat = (peerId) => {
    setActivePeer(peerId);
    apiRequest(`/messages?peer_id=${peerId}`)
      .then((res) => setChatMessages(res.messages || []))
      .catch(() => {});
  };

  useEffect(() => {
    if (activePeer) loadChat(activePeer);
  }, []);

  const handleSendRequest = async (e) => {
    e.preventDefault();
    setFeedback("");
    try {
      await apiRequest("/purchase-requests", {
        method: "POST",
        body: JSON.stringify({
          listing_id: selectedListing.id,
          required_quantity_kg: Number(offerForm.required_quantity_kg),
          offered_price_per_quintal: Number(offerForm.offered_price_per_quintal),
          buyer_note: offerForm.buyer_note,
        }),
      });
      setSelectedListing(null);
      setFeedback("Purchase request sent!");
      setTab("requests");
      loadData();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleCancelRequest = async (id) => {
    await apiRequest(`/purchase-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    });
    loadData();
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
    loadData();
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await apiRequest("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(profileForm),
    });
    await refreshProfile();
    setFeedback("Buyer profile updated.");
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-950 to-teal-800 p-6 text-white shadow-sm">
        <div>
          <h1 className="text-2xl font-bold">
            {profile.business_name || user?.email}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-100">
            <Store className="h-4 w-4" />
            {profile.buyer_type} • {profile.district}, {profile.state} • {user?.mobile_number}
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

      {feedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { id: "browse", label: t("buyer.browseCrops"), icon: Search },
          { id: "requests", label: `${t("buyer.myRequests")} (${requests.length})`, icon: ShoppingBag },
          { id: "messages", label: t("buyer.messages"), icon: MessageSquare },
          { id: "profile", label: "Buyer Profile", icon: Store },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${
                tab === item.id
                  ? "bg-emerald-700 text-white"
                  : "bg-white text-stone-700 ring-1 ring-stone-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {tab === "browse" && (
          <>
            <div className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-5">
              <input
                placeholder="Search crop / variety"
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="State"
                value={filters.state}
                onChange={(e) => setFilters({ ...filters, state: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="District"
                value={filters.district}
                onChange={(e) => setFilters({ ...filters, district: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Max ₹/quintal"
                value={filters.max_price}
                onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={loadData}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
              >
                {t("common.search")}
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  {item.image_urls?.[0] && (
                    <img
                      src={resolveImageUrl(item.image_urls[0])}
                      alt={item.crop_name}
                      className="mb-3 h-36 w-full rounded-xl object-cover"
                    />
                  )}
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-stone-900">{item.crop_name}</h3>
                      <p className="text-xs text-stone-500">{item.crop_variety}</p>
                    </div>
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">
                      ₹{item.expected_price_per_quintal}/q
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-stone-600">
                    <div>Available: {item.available_quantity_kg} kg</div>
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                      {item.pickup_location} ({item.pickup_district})
                    </div>
                    <div>
                      Farmer: <strong>{item.farmer_name}</strong> ({item.farmer_mobile})
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedListing(item);
                        setOfferForm({
                          required_quantity_kg: item.available_quantity_kg,
                          offered_price_per_quintal: item.expected_price_per_quintal,
                          buyer_note: "",
                        });
                      }}
                      className="flex-1 rounded-lg bg-emerald-700 py-2 text-xs font-semibold text-white"
                    >
                      {t("buyer.sendRequest")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTab("messages");
                        loadChat(item.farmer_id);
                      }}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700"
                    >
                      Chat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "requests" && (
          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <h3 className="font-bold text-stone-900">
                    {r.crop_name} ({r.crop_variety}) — Farmer: {r.farmer_name}
                  </h3>
                  <p className="text-xs text-stone-600">
                    Qty: {r.required_quantity_kg} kg • Offer: ₹{r.offered_price_per_quintal}/q
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold uppercase">
                    {r.status}
                  </span>
                  {r.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleCancelRequest(r.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "messages" && (
          <div className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm lg:grid-cols-3">
            <div className="border-r border-stone-100 pr-3">
              <h3 className="mb-2 text-xs font-bold uppercase text-stone-500">Farmers</h3>
              {threads.map((th) => (
                <button
                  key={th.peer_id}
                  type="button"
                  onClick={() => loadChat(th.peer_id)}
                  className={`mb-1.5 w-full rounded-lg p-2.5 text-left text-xs ${
                    activePeer === th.peer_id ? "bg-emerald-50 font-semibold" : "hover:bg-stone-50"
                  }`}
                >
                  <div>{th.peer_name}</div>
                  <div className="truncate text-stone-500">{th.last_message}</div>
                </button>
              ))}
            </div>
            <div className="flex flex-col lg:col-span-2">
              {!activePeer ? (
                <div className="flex h-64 items-center justify-center text-sm text-stone-500">
                  Select a farmer conversation to start chatting.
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
            onSubmit={handleSaveProfile}
            className="grid max-w-xl gap-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700">Business Name</label>
              <input
                value={profileForm.business_name}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, business_name: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Mobile</label>
              <input
                value={profileForm.mobile_number}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, mobile_number: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">Buyer Type</label>
              <select
                value={profileForm.buyer_type}
                onChange={(e) => setProfileForm({ ...profileForm, buyer_type: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="wholesaler">Wholesaler</option>
                <option value="retailer">Retailer</option>
                <option value="fpo">FPO</option>
                <option value="processor">Processor</option>
                <option value="exporter">Exporter</option>
              </select>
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
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white"
            >
              {t("common.save")}
            </button>
          </form>
        )}
      </div>

      {selectedListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSendRequest}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Purchase Offer — {selectedListing.crop_name}
            </h3>
            <input
              type="number"
              required
              min="1"
              max={selectedListing.available_quantity_kg}
              placeholder={t("buyer.requiredQty")}
              value={offerForm.required_quantity_kg}
              onChange={(e) =>
                setOfferForm({ ...offerForm, required_quantity_kg: e.target.value })
              }
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min="1"
              placeholder={t("buyer.offeredPrice")}
              value={offerForm.offered_price_per_quintal}
              onChange={(e) =>
                setOfferForm({ ...offerForm, offered_price_per_quintal: e.target.value })
              }
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              placeholder="Note to farmer"
              value={offerForm.buyer_note}
              onChange={(e) => setOfferForm({ ...offerForm, buyer_note: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
              >
                Submit Offer
              </button>
            </div>
          </form>
        </div>
      )}
    </div></LocalizedContent>
  );
}
