// src/api.js
// -----------------------------------------------------------------------------
// Single source of truth for the backend base URL, shared by every page.
// -----------------------------------------------------------------------------

export const API_BASE_URL = "https://cornhusk-dab-jiffy.ngrok-free.dev";

// ngrok's free interstitial page intercepts browser requests and returns an
// HTML "Visit Site" page instead of the real response unless this header is
// present — which would otherwise break every response.json() call below.
export function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      "ngrok-skip-browser-warning": "true",
      ...options.headers,
    },
  });
}

// Product `image_url` values are stored as backend-relative paths (e.g.
// "/uploads/products/xyz.jpg") so the same DB row works behind any host —
// resolve them against the current API base URL for <img> tags. Absolute
// URLs and blob:/data: URIs (local previews) pass through unchanged.
export function resolveImageUrl(imageUrl) {
  if (!imageUrl) return null;
  if (/^(https?:|blob:|data:)/.test(imageUrl)) return imageUrl;
  return `${API_BASE_URL}${imageUrl}`;
}
