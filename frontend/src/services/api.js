import { translateText } from "../i18n";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

export const BACKEND_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, "");

export function resolveImageUrl(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${BACKEND_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("sfml_token");
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const language = localStorage.getItem("sfml_lang") || "en";
    const msg =
      typeof data.detail === "string"
        ? translateText(language, data.detail)
        : Array.isArray(data.detail)
        ? data.detail.map((e) => translateText(language, e.msg)).join(", ")
        : translateText(language, data.message || `Request failed (${response.status})`);
    throw new Error(msg);
  }
  return data;
}
