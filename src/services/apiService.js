import { API_BASE_URL } from '../config/api';
import { useAuthStore } from '../store/useAuthStore';

/**
 * Fetch wrapper: timeout, bearer token (if logged in), JSON parsing and
 * normalised errors ({ message, status }). NO demo/offline fallbacks - failures surface to the UI.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const token = useAuthStore.getState().token;
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(url, { ...options, headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      let message = 'API Request Failed';
      try {
        const data = await res.json();
        message = (typeof data.detail === 'string' ? data.detail : data.detail?.message) || data.message || message;
      } catch {
        message = res.statusText || message;
      }
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    return await res.json();
  } catch (error) {
    clearTimeout(timer);
    if (error.name === 'AbortError') throw new Error('Request timed out. Please try again.');
    throw error;
  }
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Generic helper for screens that need an endpoint not wrapped below. */
export const apiFetch = (path, options, timeoutMs) => fetchWithTimeout(`${API_BASE_URL}${path}`, options, timeoutMs);
export const apiGet = (path, timeoutMs) => apiFetch(path, undefined, timeoutMs);
export const apiSend = (method, path, body, timeoutMs) => apiFetch(path, json(method, body), timeoutMs);

const cleanId = (v) => {
  const raw = String(v ?? '').trim();
  return raw.replace(/\D/g, '') || raw;
};

/* ───────────── Customer / Auth ───────────── */
const P = '/api/v1/public';
export const customerApi = {
  checkPhone: (payload) => apiSend('POST', `${P}/customers/check-phone`, payload),
  requestOtp: (payload) => apiSend('POST', `${P}/customers/auth/request-otp`, payload),
  verifyOtp: (payload) => apiSend('POST', `${P}/customers/auth/verify-otp`, payload),
  signup: (payload) => apiSend('POST', `${P}/customers/signup`, payload),
  login: (payload) => apiSend('POST', `${P}/customers/login`, payload),
  getLoyalty: (id) => apiGet(`${P}/customers/${id}/loyalty`),
  getFavorites: (id) => apiGet(`${P}/customers/${id}/favorites`),
  getRecommendations: (id, restaurantId) => {
    if (!restaurantId) throw new Error('restaurantId is required');
    return apiGet(`${P}/customers/${id}/recommendations?restaurant_id=${restaurantId}`);
  },
  addFavorite: (id, itemId) => {
    if (!itemId) throw new Error('menuItemId is required');
    return apiSend('POST', `${P}/customers/${id}/favorites/${itemId}`);
  },
  removeFavorite: (id, itemId) => {
    if (!itemId) throw new Error('menuItemId is required');
    return apiSend('DELETE', `${P}/customers/${id}/favorites/${itemId}`);
  },
  getProfileById: (id) => apiGet(`${P}/customers/${id}/profile`),
  getProfile: (phone) => apiGet(`${P}/customers/${encodeURIComponent(phone)}/profile`),
  updateProfile: (id, payload) => apiSend('PATCH', `${P}/customers/${id}/profile`, payload),
  uploadProfilePicture: (id, formData) =>
    apiFetch(`${P}/customers/${id}/upload-picture`, { method: 'POST', body: formData }, 30000),
  getAddresses: (id) => apiGet(`${P}/customers/${id}/addresses`),
  addAddress: (id, payload) => apiSend('POST', `${P}/customers/${id}/addresses`, payload),
  updateAddress: (id, addressId, payload) => apiSend('PATCH', `${P}/customers/${id}/addresses/${addressId}`, payload),
  deleteAddress: (id, addressId) => apiSend('DELETE', `${P}/customers/${id}/addresses/${addressId}`),
};

/* ───────────── small TTL cache ───────────── */
const apiCache = new Map();
async function cachedFetch(key, fetcher, ttlMs = 60000, force = false) {
  const now = Date.now();
  const existing = apiCache.get(key);
  if (!force && existing) {
    if (existing.data && now - existing.timestamp < ttlMs) return existing.data;
    if (existing.promise) return existing.promise;
  }
  const promise = fetcher()
    .then((res) => { apiCache.set(key, { timestamp: Date.now(), data: res }); return res; })
    .catch((err) => { apiCache.delete(key); throw err; });
  apiCache.set(key, { timestamp: now, promise });
  return promise;
}

/* ───────────── Restaurants / Menu ───────────── */
export const restaurantApi = {
  getRestaurants: (force = false) => cachedFetch('restaurants', () => apiGet(`${P}/restaurants`), 120000, force),
};

export const menuApi = {
  getCategories: (restaurantId, force = false) => {
    if (!restaurantId) throw new Error('restaurantId is required');
    return cachedFetch(`categories_${restaurantId}`, () => apiGet(`${P}/menu/categories?restaurant_id=${restaurantId}`), 60000, force);
  },
  getItems: (restaurantId, force = false) => {
    if (!restaurantId) throw new Error('restaurantId is required');
    return cachedFetch(`items_${restaurantId}`, () => apiGet(`${P}/menu/items?restaurant_id=${restaurantId}`), 60000, force);
  },
  clearCache: () => apiCache.clear(),
};

/* ───────────── Orders ───────────── */
function formatCart(cart) {
  return Array.isArray(cart)
    ? cart.map((item) => {
        const rawId = Number(item.id || item.menu_item_id || item.menuItemId);
        if (isNaN(rawId) || rawId <= 0) throw new Error('Invalid menu item ID in cart');
        const rawQty = Number(item.quantity);
        return {
          id: Math.floor(rawId),
          quantity: !isNaN(rawQty) && rawQty >= 1 ? Math.floor(rawQty) : 1,
          price: Number(item.price) || 0,
        };
      })
    : [];
}

export const orderApi = {
  createOrder: (payload) => {
    if (!payload.restaurant_id) throw new Error('restaurant_id is required');
    const rawAddr = Number(payload.delivery_address_id);
    const validAddr = !isNaN(rawAddr) && rawAddr > 0 && rawAddr < 2147483647 ? Math.floor(rawAddr) : null;
    return apiSend('POST', `/api/orders?restaurant_id=${payload.restaurant_id}`, {
      ...payload,
      delivery_address_id: validAddr,
      cart: formatCart(payload.cart),
    });
  },
  getOrderDetails: (dbOrderId, restaurantId, sessionUid) => {
    const q = new URLSearchParams();
    if (restaurantId) q.append('restaurant_id', String(restaurantId));
    if (sessionUid) q.append('session_uid', sessionUid);
    return apiGet(`${P}/orders/${encodeURIComponent(dbOrderId)}${q.toString() ? `?${q}` : ''}`);
  },
  getOrderStatus: (dbOrderId, restaurantId, sessionUid) => {
    if (!restaurantId) throw new Error('restaurantId is required');
    const q = new URLSearchParams({ restaurant_id: String(restaurantId) });
    if (sessionUid) q.append('session_uid', sessionUid);
    return apiGet(`/api/orders/${encodeURIComponent(dbOrderId)}?${q}`);
  },
  cancelOrder: (orderId, restaurantId, reason, sessionUid) =>
    apiSend('POST', `/api/orders/${encodeURIComponent(cleanId(orderId))}/cancel${restaurantId ? `?restaurant_id=${restaurantId}` : ''}`, {
      reason: reason || 'Customer requested cancellation',
      session_uid: sessionUid,
    }),
  cancelOrderItem: (orderId, itemId, restaurantId, reason, sessionUid) =>
    apiSend('POST', `/api/orders/${encodeURIComponent(cleanId(orderId))}/items/${encodeURIComponent(cleanId(itemId))}/cancel${restaurantId ? `?restaurant_id=${restaurantId}` : ''}`, {
      reason: reason || 'Customer requested cancellation',
      session_uid: sessionUid,
    }),
  checkCancellationEligibility: (orderId, restaurantId, sessionUid) => {
    const q = new URLSearchParams();
    if (restaurantId) q.append('restaurant_id', String(restaurantId));
    if (sessionUid) q.append('session_uid', sessionUid);
    return apiGet(`/api/orders/${encodeURIComponent(cleanId(orderId))}/cancellation-eligibility${q.toString() ? `?${q}` : ''}`);
  },
  getCustomerOrders: (phone, restaurantId) =>
    apiGet(`${P}/customers/orders?phone=${encodeURIComponent(phone)}${restaurantId ? `&restaurant_id=${restaurantId}` : ''}`),
  getTracking: (dbOrderId) => apiGet(`${P}/orders/${encodeURIComponent(dbOrderId)}/tracking`),
  submitFeedback: (orderId, payload) => apiSend('POST', `${P}/orders/${encodeURIComponent(orderId)}/feedback`, payload),
  appendOrderItems: (orderId, payload) => {
    if (!payload.restaurant_id) throw new Error('restaurant_id is required');
    return apiSend('POST', `/api/orders?restaurant_id=${payload.restaurant_id}`, {
      ...payload,
      cart: formatCart(payload.cart),
      order_id: Number(orderId),
    });
  },
  settleDineInPayment: (orderId, payload) =>
    apiSend('POST', `/api/orders/${encodeURIComponent(orderId)}/settle-payment`, payload),
};

/* ───────────── Dine-in sessions / tables ───────────── */
export const dineInSessionApi = {
  getActiveSession: (payload) => apiSend('POST', '/api/dine-in/session/active', payload),
  getSessionDetails: (sessionId, restaurantId) =>
    apiGet(`/api/dine-in/session/${encodeURIComponent(sessionId)}/details?restaurant_id=${restaurantId || 1}`),
  settleSession: (sessionId, restaurantId, payload) =>
    apiSend('POST', `/api/dine-in/session/${encodeURIComponent(sessionId)}/settle?restaurant_id=${restaurantId}`, payload),
};

export const tableApi = {
  verifyTable: (tableNumber, restaurantId) => {
    if (!restaurantId) throw new Error('restaurantId is required');
    return apiGet(`/api/customer/table/verify?table_number=${encodeURIComponent(tableNumber)}&restaurant_id=${restaurantId}`);
  },
};

/* ───────────── Payments (Razorpay - secret stays on the server) ───────────── */
export const paymentApi = {
  getRazorpayKey: () => apiGet('/api/razorpay-key'),
  createRazorpayOrder: (payload) => apiSend('POST', '/api/create-razorpay-order', payload),
  verifyPayment: (payload) => apiSend('POST', '/api/verify-payment', payload),
};

/* ───────────── Delivery tracking ───────────── */
export const deliveryApi = {
  getRiderLocation: (orderId) => apiGet(`${P}/orders/${encodeURIComponent(orderId)}/rider-location`),
  getOrderTracking: (orderId) => apiGet(`${P}/orders/${encodeURIComponent(orderId)}/tracking`),
};

/* ───────────── Catering ───────────── */
export const cateringOrderApi = {
  getCateringOrders: (customerId) => {
    if (!customerId) throw new Error('customerId is required');
    return apiGet(`${P}/customers/${customerId}/catering-orders`);
  },
  startBalancePayment: (orderId, paymentAmount) => {
    if (!orderId) throw new Error('orderId is required');
    return apiSend('POST', `${P}/catering/orders/${orderId}/balance-payment`, { payment_amount: paymentAmount });
  },
  verifyBalancePayment: (orderId, payload) => {
    if (!orderId) throw new Error('orderId is required');
    return apiSend('POST', `${P}/catering/orders/${orderId}/balance-payment/verify`, payload);
  },
};

/* ───────────── Voice agent read-only tool endpoint ───────────── */
export const agentToolApi = {
  /** POST /api/v1/public/mcp/mobile-agent-tool - read-only data tools used by the Vapi agent. */
  call: (payload, timeoutMs = 6000) => apiSend('POST', `${P}/mcp/mobile-agent-tool`, payload, timeoutMs),
};
