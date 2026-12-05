import React, { useEffect, useState } from "react";
import { MapPin, MessageSquare, Search, ShoppingBag, Sprout } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";
import { apiRequest, resolveImageUrl } from "../../services/api";

export default function MarketplacePage() {
  const { user } = useAuth();
  const { language, t, localizeName, resolveLocalizedSearchTerms } = useLanguage();
  const [listings, setListings] = useState([]);
  const [filters, setFilters] = useState({
    search: "",
    state: "",
    district: "",
    min_price: "",
    max_price: "",
    min_quantity_kg: "",
  });
  const [loading, setLoading] = useState(true);
  const [selectedListing, setSelectedListing] = useState(null);
  const [offerForm, setOfferForm] = useState({
    required_quantity_kg: "",
    offered_price_per_quintal: "",
    buyer_note: "",
  });
  const [feedback, setFeedback] = useState("");

  const loadListings = () => {
    setLoading(true);
    const resolvedSearchTerms = resolveLocalizedSearchTerms(filters.search, [
      "crops",
      "varieties",
    ]);
    const searchTerms = resolvedSearchTerms.length > 0 ? resolvedSearchTerms : [""];
    Promise.all(
      searchTerms.map((term) => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
          if (key !== "search" && value) params.set(key, value);
        });
        if (term) params.set("search", term);
        return apiRequest(`/listings?${params.toString()}`);
      })
    )
      .then((responses) => {
        const uniqueListings = new Map(
          responses.flatMap((response) => response.listings || []).map((item) => [item.id, item])
        );
        setListings([...uniqueListings.values()]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadListings();
  }, []);

  const handleSendOffer = async (e) => {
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
      setFeedback("Purchase request sent to the farmer!");
      setSelectedListing(null);
    } catch (err) {
      setFeedback(`Error: ${err.message}`);
    }
  };

  return (
    <LocalizedContent language={language}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
            {t("nav.marketplace")}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Browse direct farm-gate crop listings published by verified farmers.
          </p>
        </div>
        {!user && (
          <Link
            to="/register"
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Register to Buy or Sell
          </Link>
        )}
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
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
        <input
          type="number"
          placeholder="Min Qty (kg)"
          value={filters.min_quantity_kg}
          onChange={(e) => setFilters({ ...filters, min_quantity_kg: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={loadListings}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <Search className="h-4 w-4" />
          {t("common.search")}
        </button>
      </div>

      {loading ? (
        <div className="mt-8 text-center text-sm text-stone-500">{t("common.loading")}</div>
      ) : listings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
          No active farmer crop listings yet. Farmers can add produce from their dashboard.
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <div
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
            >
              <div className="h-44 bg-emerald-50">
                {item.image_urls?.[0] ? (
                  <img
                    src={resolveImageUrl(item.image_urls[0])}
                    alt={item.crop_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-emerald-700/50">
                    <Sprout className="h-12 w-12" />
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">
                      {localizeName(item.crop_name, "crops")}
                    </h3>
                    <p className="text-xs text-stone-500">
                      Variety: {localizeName(item.crop_variety, "varieties")}
                    </p>
                  </div>
                  <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">
                    ₹{item.expected_price_per_quintal}/q
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-stone-600">
                  <div>
                    Available: <strong>{item.available_quantity_kg} kg</strong>
                  </div>
                  <div className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                    {item.pickup_location} ({localizeName(item.pickup_district, "districts")},{" "}
                    {localizeName(item.pickup_state, "states")})
                  </div>
                  <div>
                    Farmer: <strong>{item.farmer_name || "Registered Farmer"}</strong>
                    {item.farmer_mobile ? ` • ${item.farmer_mobile}` : ""}
                  </div>
                </div>

                {user?.role === "buyer" && (
                  <div className="mt-4 flex gap-2 pt-2">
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
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Send Offer
                    </button>
                    <Link
                      to={`/buyer?chatPeer=${item.farmer_id}`}
                      className="flex items-center justify-center rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSendOffer}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Send Purchase Request — {localizeName(selectedListing.crop_name, "crops")}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Required Quantity (kg, max {selectedListing.available_quantity_kg} kg)
              </label>
              <input
                type="number"
                required
                min="1"
                max={selectedListing.available_quantity_kg}
                value={offerForm.required_quantity_kg}
                onChange={(e) =>
                  setOfferForm({ ...offerForm, required_quantity_kg: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Offered Price (₹/quintal)
              </label>
              <input
                type="number"
                required
                min="1"
                value={offerForm.offered_price_per_quintal}
                onChange={(e) =>
                  setOfferForm({
                    ...offerForm,
                    offered_price_per_quintal: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Message / Pickup Note
              </label>
              <textarea
                rows={3}
                value={offerForm.buyer_note}
                onChange={(e) =>
                  setOfferForm({ ...offerForm, buyer_note: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
              >
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div></LocalizedContent>
  );
}
