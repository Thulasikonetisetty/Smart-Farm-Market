import en from "./locales/en.json";
import te from "./locales/te.json";
import teNames from "./locales/teNames.json";
import teOverrides from "./locales/teOverrides.json";
import { createNameLocalizer } from "./names";

/**
 * Extensible multi-language registry.
 * Additional Indian languages (hi, ta, kn, mr, etc.) can be added by
 * importing their locale JSON and registering them in SUPPORTED_LANGUAGES.
 */
export const SUPPORTED_LANGUAGES = {
  en: { code: "en", label: "English", nativeLabel: "English", messages: en },
  te: { code: "te", label: "Telugu", nativeLabel: "తెలుగు", messages: te },
};

const teluguNameMaps = Object.fromEntries(
  Object.keys(teNames).map((category) => [
    category,
    { ...teNames[category], ...(teOverrides[category] || {}) },
  ])
);
const { localizeName, resolveLocalizedSearchTerms } =
  createNameLocalizer(teluguNameMaps);
export { localizeName, resolveLocalizedSearchTerms };

export function getKnownNames(category) {
  return Object.keys(teluguNameMaps[category] || {});
}

export function translate(langCode, keyPath, fallback) {
  const locale = SUPPORTED_LANGUAGES[langCode]?.messages || en;
  const parts = keyPath.split(".");
  let current = locale;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = current[part];
    } else {
      current = undefined;
      break;
    }
  }
  if (current !== undefined) return current;

  // Fallback to English if missing in selected language
  let enVal = en;
  for (const part of parts) {
    if (enVal && typeof enVal === "object" && part in enVal) {
      enVal = enVal[part];
    } else {
      return fallback || keyPath;
    }
  }
  return enVal;
}

export function translateText(langCode, text) {
  if (langCode !== "te" || typeof text !== "string") return text;
  const dictionary = te.__text || {};
  const normalized = text.replace(/\s+/g, " ").trim();
  if (dictionary[normalized]) {
    const leading = text.match(/^\s*/)?.[0] || "";
    const trailing = text.match(/\s*$/)?.[0] || "";
    return `${leading}${dictionary[normalized]}${trailing}`;
  }
  const prefix = Object.keys(dictionary)
    .filter((key) => (key.endsWith(":") || key.endsWith(" ") || key.endsWith("(")) && normalized.startsWith(key))
    .sort((a, b) => b.length - a.length)[0];
  if (prefix) return `${dictionary[prefix]}${normalized.slice(prefix.length)}`;
  return text;
}

const AGMARKNET_STATUS_KEYS = {
  configured: "marketPrices.status.configured",
  not_configured: "marketPrices.status.notConfigured",
  connection_error: "marketPrices.status.connectionError",
  http_error: "marketPrices.status.httpError",
  invalid_response: "marketPrices.status.invalidResponse",
  no_records: "marketPrices.status.noRecords",
  records_available: "marketPrices.status.recordsAvailable",
};

const AGMARKNET_SYNC_KEYS = {
  sync_complete: "admin.agmarknet.syncComplete",
  sync_partial: "admin.agmarknet.syncPartial",
  no_market_matches: "admin.agmarknet.noMarketMatches",
  no_syncable_records: "admin.agmarknet.noSyncableRecords",
  sync_skipped: "admin.agmarknet.syncSkipped",
};

export function formatAgmarknetStatus(t, status, audience = "public") {
  const key =
    (audience === "admin" && AGMARKNET_SYNC_KEYS[status?.status_code]) ||
    AGMARKNET_STATUS_KEYS[status?.status_code];
  if (!key) return status?.message || t("marketPrices.status.unknown");

  const values = {
    fetched: status.fetched ?? 0,
    http_status: status.http_status ?? "",
    missing_price_date_count: status.missing_price_date_count ?? 0,
    record_count: status.record_count ?? 0,
    synced: status.synced ?? 0,
    unmatched_market_count: status.unmatched_market_count ?? 0,
  };
  return t(key).replace(/\{(\w+)\}/g, (placeholder, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : placeholder
  );
}
