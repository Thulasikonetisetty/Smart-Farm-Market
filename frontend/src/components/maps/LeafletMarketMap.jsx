import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { localizeName as localizeEntity, translateText } from "../../i18n";
import { useLanguage } from "../../context/LanguageContext";

export default function LeafletMarketMap({ markets = [], originCoords = null, onSelectMarket }) {
  const { language } = useLanguage();
  const localize = (text) => translateText(language, text);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([16.5062, 80.648], 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    if (originCoords?.latitude && originCoords?.longitude) {
      const originMarker = L.circleMarker(
        [originCoords.latitude, originCoords.longitude],
        {
          radius: 9,
          color: "#b45309",
          fillColor: "#f59e0b",
          fillOpacity: 0.9,
          weight: 2,
        }
      ).bindPopup(`<strong>${localize("Your Origin Location")}</strong>`);
      originMarker.addTo(group);
      bounds.push([originCoords.latitude, originCoords.longitude]);
    }

    markets.forEach((m) => {
      if (typeof m.latitude !== "number" || typeof m.longitude !== "number") return;
      const priceText = m.latest_verified_price
        ? `<br/>${localize("Modal Price:")} <b>₹${m.latest_verified_price.modal_price_per_quintal}/q</b> (${m.latest_verified_price.price_date})`
        : `<br/><i>${localize("Verified price unavailable")}</i>`;
      const distText =
        m.distance_km !== null && m.distance_km !== undefined
          ? `<br/>${localize("Est. Road Distance:")} <b>${m.distance_km} km</b>`
          : "";

      const marker = L.circleMarker([m.latitude, m.longitude], {
        radius: 8,
        color: "#14532d",
        fillColor: "#16a34a",
        fillOpacity: 0.88,
        weight: 2,
      }).bindPopup(
        `<div style="min-width:180px">
          <strong>${localizeEntity(language, m.name, "markets")}</strong><br/>
          <span>${localizeEntity(language, m.district, "districts")}, ${localizeEntity(language, m.state, "states")} (${localize(m.market_type)})</span>
          ${distText}
          ${priceText}
        </div>`
      );
      if (onSelectMarket) {
        marker.on("click", () => onSelectMarket(m));
      }
      marker.addTo(group);
      bounds.push([m.latitude, m.longitude]);
    });

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 11 });
    }
  }, [markets, originCoords, onSelectMarket, language]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full rounded-xl border border-emerald-200 shadow-sm"
    />
  );
}
