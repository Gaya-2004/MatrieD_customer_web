/**
 * Central web configuration. Everything comes from Vite env vars (VITE_*).
 * Private keys (Vapi private key, DB credentials, Gemini key, Razorpay secret)
 * must NEVER be referenced here - they live only in the backend.
 */

// '' means "same origin" - in dev Vite proxies /api and /static to the backend.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const IMAGE_BASE_URL = API_BASE_URL;

export const VAPI_PUBLIC_KEY = import.meta.env.VITE_VAPI_PUBLIC_KEY || '';
export const VAPI_ASSISTANT_ID = import.meta.env.VITE_VAPI_ASSISTANT_ID || '';
export const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

export const DEFAULT_RESTAURANT_ID = 1;

/** Resolve an image URL stored in the DB to something a browser can load. */
export function getFullImageUrl(url) {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed || trimmed.includes('placeholder')) return '';
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    if (/localhost|127\.0\.0\.1|10\.0\.2\.2/.test(trimmed)) {
      try {
        const u = new URL(trimmed);
        return `${IMAGE_BASE_URL}${u.pathname}${u.search}`;
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  return `${IMAGE_BASE_URL}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

/** Selected restaurant id as a number (shared with the existing dine-in/take-away pages). */
export function getSelectedRestaurantId() {
  const raw = localStorage.getItem('selected_restaurant_id');
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_RESTAURANT_ID;
}
