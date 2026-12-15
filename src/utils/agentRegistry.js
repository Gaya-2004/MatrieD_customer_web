/**
 * agentRegistry.js
 *
 * Canonical Web Route Map & Intent Resolution Registry for MaitreD Customer Web.
 * Ensures every navigation command from Vapi Voice or Gemini Chat maps strictly
 * to real React Router routes in App.jsx.
 */

export const WEB_ROUTES = {
  HOME: '/home',
  AGENT: '/agent',
  DINE_IN: '/dine-in',
  TAKE_AWAY: '/take-away',
  CHECKOUT: '/checkout',
  TAKEAWAY_CHECKOUT: '/takeaway-checkout',
  PAYMENT: '/payment',
  TAKEAWAY_PAYMENT: '/takeaway-payment',
  ORDER_SUCCESS: '/order-success',
  TAKEAWAY_ORDER_SUCCESS: '/takeaway-order-success',
  INVOICE: '/invoice',
  DELIVERY_MENU: '/delivery',
  DELIVERY_CHECKOUT: '/delivery-checkout',
  DELIVERY_PAYMENT: '/delivery-payment',
  DELIVERY_SUCCESS: '/delivery-success',
  DELIVERY_TRACKING: '/delivery-tracking',
  DELIVERY_COMPLETED: '/delivery-completed',
  ADDRESSES: '/addresses',
  ADD_ADDRESS: '/addresses/new',
  CATERING: '/catering',
  CATERING_EVENT_DETAILS: '/catering/event-details',
  CATERING_CHOOSE_PACKAGE: '/catering/choose-package',
  CATERING_CUSTOMISE_MENU: '/catering/customise-menu',
  CATERING_ADD_EXTRAS: '/catering/add-extras',
  CATERING_REVIEW_QUOTE: '/catering/review-quote',
  CATERING_ADVANCE_PAYMENT: '/catering/advance-payment',
  CATERING_ORDER_SUCCESS: '/catering/order-success',
};

const ROUTE_ALIASES = {
  home: '/home',
  landing: '/home',
  main: '/home',
  menu: '/dine-in',
  dinein: '/dine-in',
  'dine-in': '/dine-in',
  'dine in': '/dine-in',
  takeaway: '/take-away',
  'take-away': '/take-away',
  'take away': '/take-away',
  pickup: '/take-away',
  delivery: '/delivery',
  'delivery-menu': '/delivery',
  'delivery menu': '/delivery',
  addresses: '/addresses',
  address: '/addresses',
  'my-addresses': '/addresses',
  'add-address': '/addresses/new',
  catering: '/catering',
  'bulk-catering': '/catering',
  'bulk catering': '/catering',
  'catering-event-details': '/catering/event-details',
  'catering-packages': '/catering/choose-package',
  checkout: '/checkout',
  cart: '/checkout',
  'takeaway-checkout': '/takeaway-checkout',
  'delivery-checkout': '/delivery-checkout',
  payment: '/payment',
  pay: '/payment',
  'takeaway-payment': '/takeaway-payment',
  'delivery-payment': '/delivery-payment',
  track: '/delivery-tracking',
  tracking: '/delivery-tracking',
  'track-order': '/delivery-tracking',
  'delivery-tracking': '/delivery-tracking',
  'order-success': '/order-success',
  orders: '/order-success',
  invoice: '/invoice',
  agent: '/agent',
};

/**
 * Resolve any route key, mobile path, or alias into a valid App.jsx path.
 */
export function resolveWebRoute(target = '', currentOrderType = 'Dine In') {
  if (!target || typeof target !== 'string') return null;
  let clean = target.trim().toLowerCase();

  // Strip Expo Router group markers like /(main)/ or /(checkout)/
  clean = clean.replace(/^\/?\([^)]+\)/, '');
  if (clean.startsWith('/')) clean = clean.slice(1);

  if (clean === 'checkout' || clean === 'cart') {
    const ot = String(currentOrderType || '').toLowerCase();
    if (ot.includes('delivery')) return '/delivery-checkout';
    if (ot.includes('take')) return '/takeaway-checkout';
    return '/checkout';
  }
  if (clean === 'payment' || clean === 'pay') {
    const ot = String(currentOrderType || '').toLowerCase();
    if (ot.includes('delivery')) return '/delivery-payment';
    if (ot.includes('take')) return '/takeaway-payment';
    return '/payment';
  }
  if (clean === 'menu') {
    const ot = String(currentOrderType || '').toLowerCase();
    if (ot.includes('delivery')) return '/delivery';
    if (ot.includes('take')) return '/take-away';
    return '/dine-in';
  }

  if (ROUTE_ALIASES[clean]) return ROUTE_ALIASES[clean];
  if (target.startsWith('/') && !target.includes('(')) return target;
  return null;
}

/**
 * Dispatch live UI filter updates onto DineIn / TakeAway / DeliveryMenu pages.
 */
export function emitMenuFilterEvent({ categoryName = '', foodType = '', searchQuery = '' } = {}) {
  window.dispatchEvent(
    new CustomEvent('maitred:menu-filter', {
      detail: { categoryName, foodType, searchQuery },
    })
  );
}

/**
 * Dispatch live Cart Drawer open/close updates onto DineIn / TakeAway / DeliveryMenu.
 */
export function emitOpenCartDrawerEvent(open = true) {
  window.dispatchEvent(
    new CustomEvent('maitred:open-cart-drawer', {
      detail: { open },
    })
  );
}
