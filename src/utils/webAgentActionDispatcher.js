/**
 * webAgentActionDispatcher.js
 *
 * Unified action executor for BOTH:
 * - Gemini customer-chat (`ui_actions[]`)
 * - Vapi AI Voice Agent (`tool-calls`)
 *
 * All cart mutations go through getCartBridge() -> live CartContext.
 * All menu verifications check live backend menu data via menuLoader + agentToolApi.
 */

import { getCartBridge } from '../context/cartBridge';
import { loadBackendMenu } from './menuLoader';
import {
  matchMenuItem,
  filterItemsByFoodType,
  extractDishesAndQuantities,
} from './menuMatching';
import {
  resolveWebRoute,
  emitMenuFilterEvent,
  emitOpenCartDrawerEvent,
  WEB_ROUTES,
} from './agentRegistry';
import { useAuthStore } from '../store/useAuthStore';
import { useAddressStore } from '../store/useAddressStore';
import { useCheckoutStore, normalizePaymentMethod } from '../store/useCheckoutStore';
import { useCateringSessionStore } from '../store/useCateringSessionStore';
import { useRestaurantStore } from '../store/useRestaurantStore';
import { agentToolApi, cateringOrderApi, orderApi } from '../services/apiService';
import { API_BASE_URL, getSelectedRestaurantId } from '../config/api';

let cachedMenu = { items: [], categories: [], ts: 0, rid: null };
let activeNavigateFn = null;

export function setWebAgentNavigator(navFn) {
  if (typeof navFn === 'function') {
    activeNavigateFn = navFn;
  }
}

export function navigateWeb(path, state = undefined) {
  if (!path) return false;
  if (activeNavigateFn) {
    activeNavigateFn(path, state ? { state } : undefined);
    return true;
  }
  window.dispatchEvent(new CustomEvent('maitred:agent-navigate', { detail: { path, state } }));
  return true;
}

export function goBackWeb() {
  if (activeNavigateFn) {
    activeNavigateFn(-1);
    return true;
  }
  window.history.back();
  return true;
}

export async function getLiveMenu(forceRefresh = false) {
  const rid = Number(getSelectedRestaurantId() || 1);
  const freshEnough =
    !forceRefresh &&
    cachedMenu.items.length > 0 &&
    cachedMenu.rid === rid &&
    Date.now() - cachedMenu.ts < 60_000;

  if (freshEnough) return cachedMenu;

  const { categories, items } = await loadBackendMenu(rid);
  cachedMenu = { items, categories, ts: Date.now(), rid };
  return cachedMenu;
}

export function getWebAgentContext() {
  const bridge = getCartBridge();
  const cartState = bridge?.getState?.() || { items: [], orderType: 'Dine In', tableNumber: '06', itemCount: 0, subtotal: 0 };
  const auth = useAuthStore.getState();
  const address = useAddressStore.getState();
  const checkout = useCheckoutStore.getState();
  const catering = useCateringSessionStore.getState();
  const restaurant = useRestaurantStore.getState();

  return {
    customer: {
      customerId: auth.customerId,
      name: checkout.customerName || auth.customerName || sessionStorage.getItem('customer_name') || null,
      phone: checkout.customerPhone || auth.phone || sessionStorage.getItem('customer_phone') || null,
      isAuthenticated: auth.isAuthenticated,
    },
    checkout: {
      customerName: checkout.customerName || auth.customerName || null,
      customerPhone: checkout.customerPhone || auth.phone || null,
      deliveryAddress: checkout.deliveryAddress || address.selectedDeliveryAddress || null,
      paymentMethod: checkout.paymentMethod || null,
      deliveryInstructions: checkout.deliveryInstructions || '',
    },
    serviceType: cartState.orderType || 'Dine In',
    tableNumber: cartState.tableNumber || localStorage.getItem('active_table_number') || null,
    deliveryAddress: checkout.deliveryAddress || address.selectedDeliveryAddress || address.addresses?.[0]?.full_address || null,
    savedAddressesCount: (address.addresses || []).length,
    currentScreen: window.location.pathname,
    cart: {
      items: cartState.items || [],
      itemCount: cartState.itemCount || 0,
      subtotal: cartState.subtotal || 0,
    },
    activeOrderId: localStorage.getItem('active_order_id') || null,
    activeOrderType: localStorage.getItem('active_order_type') || null,
    restaurantId: restaurant.selectedOutlet?.restaurant_id || getSelectedRestaurantId(),
    restaurantName: restaurant.selectedOutlet?.name || 'MaitreD Restaurant',
    catering: {
      eventName: catering.eventName,
      date: catering.date,
      time: catering.time,
      guestCount: catering.guestCount,
      serviceType: catering.serviceType,
    },
  };
}

/**
 * Verify & resolve a food item before adding to cart.
 */
export async function resolveAndAddToCart(args = {}) {
  const bridge = getCartBridge();
  if (!bridge) {
    return { success: false, code: 'CART_UNAVAILABLE', message: 'Cart is currently unavailable on this view.' };
  }

  const rawName = String(
    args.item_name ||
    args.item ||
    args.name ||
    args.dish ||
    args.query ||
    ''
  ).trim();
  const qty = Math.max(1, Number(args.quantity || args.qty || args.count || 1));
  const specialInstructions = String(args.special_instructions || args.note || args.customization || '').trim();
  const foodType = args.food_type || '';

  if (!rawName && !args.item_id && !args.menu_item_id) {
    return { success: false, code: 'MISSING_ITEM', message: 'Please tell me which item you would like to add.' };
  }

  // Compound item string check ("two chicken biryanis and one gobi manchurian")
  const compound = extractDishesAndQuantities(rawName);
  if (compound.length > 1) {
    const added = [];
    const failed = [];
    for (const part of compound) {
      const r = await resolveAndAddToCart({
        item_name: part.name,
        quantity: part.quantity,
        special_instructions: specialInstructions,
        food_type: foodType,
      });
      if (r.success) added.push(`${r.quantity}x ${r.item_name}`);
      else failed.push(part.name);
    }
    const state = bridge.getState();
    return {
      success: added.length > 0,
      code: added.length > 0 ? 'ITEMS_ADDED' : 'ITEMS_FAILED',
      message: added.length > 0
        ? `Added ${added.join(', ')} to your cart. Cart total: Rs. ${state.subtotal}.`
        : `Could not find ${failed.join(', ')} on our menu.`,
      data: { added, failed, itemCount: state.itemCount, subtotal: state.subtotal },
    };
  }

  const { items } = await getLiveMenu();

  // Direct ID match if supplied
  if (args.item_id || args.menu_item_id) {
    const targetId = Number(args.item_id || args.menu_item_id);
    const exactById = items.find((it) => Number(it.id) === targetId);
    if (exactById) {
      if (exactById.available === false) {
        return { success: false, code: 'ITEM_UNAVAILABLE', message: `${exactById.name} is temporarily unavailable right now.` };
      }
      bridge.addItem(exactById, qty, specialInstructions);
      const state = bridge.getState();
      return {
        success: true,
        code: 'ITEM_ADDED',
        item_id: exactById.id,
        item_name: exactById.name,
        quantity: qty,
        price: exactById.price,
        special_instructions: specialInstructions,
        message: `Added ${qty}x ${exactById.name}${specialInstructions ? ` (${specialInstructions})` : ''} to your cart. Total: Rs. ${state.subtotal}.`,
      };
    }
  }

  // Phonetic / transliteration / fuzzy verification against live menu
  const match = matchMenuItem(rawName, items, { foodType });

  if (match.status === 'ambiguous' && match.candidates.length > 1) {
    const names = match.candidates.map((c) => c.name);
    return {
      success: false,
      code: 'AMBIGUOUS_ITEM',
      ambiguous: true,
      candidates: match.candidates,
      message: `We have a few options matching "${rawName}": ${names.join(' or ')}. Which one would you prefer?`,
    };
  }

  let matchedItem = match.item;

  // Fallback check directly against backend mobile-agent-tool menu_search if not found locally
  if (!matchedItem) {
    try {
      const apiRes = await agentToolApi.call({
        tool_name: 'menu_search',
        arguments: { query: rawName, food_type: foodType || undefined },
        restaurant_id: Number(getSelectedRestaurantId() || 1),
      });
      if (apiRes?.success && Array.isArray(apiRes.menu_items) && apiRes.menu_items.length > 0) {
        const apiMatch = matchMenuItem(rawName, apiRes.menu_items, { foodType });
        const picked = apiMatch.item || apiRes.menu_items[0];
        matchedItem = {
          id: Number(picked.id),
          name: picked.name,
          price: Number(picked.price) || 0,
          description: picked.description || '',
          image: picked.image || picked.image_url || '/assets/images/dishes/masala_dosa.png',
          available: picked.is_available !== false,
          isVeg: picked.is_veg !== false,
          categoryName: picked.category_name || 'Menu',
          serves: '1',
        };
      }
    } catch {
      // ignore network error cleanly
    }
  }

  if (!matchedItem) {
    return {
      success: false,
      code: 'ITEM_NOT_FOUND',
      message: `I could not find "${rawName}" on our live menu. Would you like to browse a menu category?`,
    };
  }

  if (matchedItem.available === false) {
    return {
      success: false,
      code: 'ITEM_UNAVAILABLE',
      message: `${matchedItem.name} is currently unavailable on our menu.`,
    };
  }

  bridge.addItem(matchedItem, qty, specialInstructions);
  const state = bridge.getState();
  return {
    success: true,
    code: 'ITEM_ADDED',
    item_id: matchedItem.id,
    item_name: matchedItem.name,
    quantity: qty,
    price: matchedItem.price,
    special_instructions: specialInstructions,
    message: `Added ${qty}x ${matchedItem.name}${specialInstructions ? ` (${specialInstructions})` : ''} at Rs. ${matchedItem.price} to your cart. You now have ${state.itemCount} item(s) totaling Rs. ${state.subtotal}.`,
  };
}

/**
 * Execute a single UI action / tool call across the web app.
 */
export async function executeWebAgentAction(rawAction, extraContext = {}) {
  const act = typeof rawAction === 'string' ? { action: rawAction } : (rawAction || {});
  const action = String(act.action || act.name || '').trim();
  const bridge = getCartBridge();
  const currentState = bridge?.getState?.() || { items: [], orderType: 'Dine In', tableNumber: '06' };

  try {
    switch (action) {
      case 'app_get_context': {
        return { success: true, action, context: getWebAgentContext() };
      }

      case 'set_order_type': {
        const rawType = String(act.type || act.order_type || '').toLowerCase();
        if (rawType.includes('catering') || rawType.includes('bulk')) {
          bridge?.setOrderType?.('Bulk Catering');
          navigateWeb(WEB_ROUTES.CATERING);
          return { success: true, action, message: 'Opened Bulk Catering.' };
        }
        if (rawType.includes('delivery')) {
          bridge?.setOrderType?.('Delivery');
          const addrStore = useAddressStore.getState();
          const hasAddr = Boolean(addrStore.selectedDeliveryAddress || addrStore.addresses?.length > 0);
          navigateWeb(hasAddr ? WEB_ROUTES.DELIVERY_MENU : WEB_ROUTES.ADDRESSES);
          return {
            success: true,
            action,
            message: hasAddr
              ? 'Switched to Delivery. Opening the delivery menu.'
              : 'Switched to Delivery. Please choose or add a delivery address.',
          };
        }
        if (rawType.includes('take')) {
          bridge?.setOrderType?.('Take Away');
          bridge?.syncCartToOtherMode?.('takeaway');
          navigateWeb(WEB_ROUTES.TAKE_AWAY);
          return { success: true, action, message: 'Switched to Take Away menu.' };
        }
        bridge?.setOrderType?.('Dine In');
        bridge?.syncCartToOtherMode?.('dinein');
        navigateWeb(WEB_ROUTES.DINE_IN);
        return { success: true, action, message: 'Switched to Dine In menu.' };
      }

      case 'set_table_number': {
        const tbl = String(act.table || act.table_number || '').trim();
        if (tbl && bridge?.setTableNumber) {
          bridge.setTableNumber(tbl);
          try {
            localStorage.setItem('active_table_number', tbl);
          } catch {}
          extraContext?.setTableNumber?.(tbl);
          return { success: true, action, table: tbl, message: `Table number set to ${tbl}.` };
        }
        return { success: false, action, message: 'Please provide a valid table number.' };
      }

      case 'set_customer':
      case 'update_customer_info':
      case 'set_customer_details':
      case 'set_checkout_details':
      case 'update_checkout_fields': {
        const name = String(act.name || act.customer_name || act.customerName || '').trim();
        const phone = String(act.phone || act.customer_phone || act.customerPhone || act.mobile || '').trim();
        const address = String(act.address || act.delivery_address || act.deliveryAddress || '').trim();
        const rawMethod = act.payment_method || act.paymentMethod || act.method || '';
        const instr = act.instructions || act.delivery_instructions || act.special_instructions;
        const checkoutStore = useCheckoutStore.getState();

        checkoutStore.setCheckoutFields({
          name: name || undefined,
          phone: phone || undefined,
          address: address || undefined,
          paymentMethod: rawMethod || undefined,
          instructions: instr,
        });

        if (name) {
          document.dispatchEvent(new CustomEvent('update-name', { detail: { name } }));
          extraContext?.setCustomerInfo?.(name, undefined);
        }
        if (phone) {
          const cleanPhone = phone.replace(/\D/g, '').slice(-10);
          document.dispatchEvent(new CustomEvent('update-phone', { detail: { phone: cleanPhone } }));
          extraContext?.setCustomerInfo?.(undefined, cleanPhone);
        }
        const stateAfter = useCheckoutStore.getState();
        return {
          success: true,
          action,
          checkout: {
            customerName: stateAfter.customerName,
            customerPhone: stateAfter.customerPhone,
            deliveryAddress: stateAfter.deliveryAddress,
            paymentMethod: stateAfter.paymentMethod,
          },
          message: 'Checkout details updated.',
        };
      }

      case 'menu_get_data':
      case 'menu_search': {
        const query = String(act.search_query || act.query || act.name || '').trim();
        const categoryName = String(act.category_name || act.category || '').trim();
        const foodType = String(act.food_type || act.preference || '').trim().toUpperCase();

        const { categories, items } = await getLiveMenu();
        let filtered = items;
        if (foodType) filtered = filterItemsByFoodType(filtered, foodType);
        if (categoryName && categoryName.toLowerCase() !== 'all') {
          const catLower = categoryName.toLowerCase();
          filtered = filtered.filter(
            (i) =>
              (i.categoryName || '').toLowerCase().includes(catLower) ||
              (i.category || '').toLowerCase().includes(catLower)
          );
        }
        if (query) {
          const qLower = query.toLowerCase();
          const m = matchMenuItem(query, filtered, { foodType });
          const directHits = filtered.filter(
            (i) => i.name.toLowerCase().includes(qLower) || (i.description || '').toLowerCase().includes(qLower)
          );
          if (directHits.length > 0) filtered = directHits;
          else if (m.candidates?.length > 0) filtered = m.candidates;
        }

        // Update visual menu if user asks to see specials / category / query
        if (categoryName || foodType || query) {
          emitMenuFilterEvent({ categoryName, foodType, searchQuery: query });
        }

        return {
          success: true,
          action,
          categories: categories.filter((c) => c.id !== 'all').map((c) => c.name),
          items: filtered.slice(0, 20).map((i) => ({
            id: i.id,
            name: i.name,
            price: i.price,
            category: i.categoryName,
            food_type: i.food_type,
            available: i.available,
            description: i.description,
          })),
          count: filtered.length,
        };
      }

      case 'open_category':
      case 'filter_category':
      case 'open_variety':
      case 'filter_menu':
      case 'set_region': {
        const categoryName = String(act.category_name || act.category || act.page || act.variety || act.name || '').trim();
        const region = String(act.region || '').toLowerCase();
        let foodType = String(act.food_type || '').toUpperCase();
        if (!foodType) {
          const checkStr = `${categoryName} ${region}`.toLowerCase();
          if (/\bnon[- ]?veg\b/i.test(checkStr)) foodType = 'NON_VEG';
          else if (/\begg\b/i.test(checkStr)) foodType = 'EGG';
          else if (/\b(veg|vegetarian|pure veg)\b/i.test(checkStr)) foodType = 'VEG';
        }

        const onMenuPage = ['/dine-in', '/take-away', '/delivery'].some((p) => window.location.pathname.startsWith(p));
        if (!onMenuPage) {
          const targetRoute = resolveWebRoute('menu', currentState.orderType);
          navigateWeb(targetRoute);
          setTimeout(() => emitMenuFilterEvent({ categoryName, foodType, searchQuery: '' }), 220);
        } else {
          emitMenuFilterEvent({ categoryName, foodType, searchQuery: '' });
        }

        return {
          success: true,
          action: 'open_category',
          message: `Showing ${categoryName || foodType || 'menu'} items.`,
        };
      }

      case 'search_menu': {
        const searchQuery = String(act.search_query || act.query || act.search || '').trim();
        const foodType = String(act.food_type || '').toUpperCase();
        const onMenuPage = ['/dine-in', '/take-away', '/delivery'].some((p) => window.location.pathname.startsWith(p));
        if (!onMenuPage) {
          navigateWeb(resolveWebRoute('menu', currentState.orderType));
          setTimeout(() => emitMenuFilterEvent({ searchQuery, foodType }), 220);
        } else {
          emitMenuFilterEvent({ searchQuery, foodType });
        }
        return { success: true, action, message: `Filtered menu for "${searchQuery || foodType}".` };
      }

      case 'add_to_cart': {
        return await resolveAndAddToCart(act);
      }

      case 'update_cart_item':
      case 'set_cart_quantity': {
        const targetId = act.menu_item_id || act.item_id;
        const targetName = String(act.item || act.item_name || act.name || '').trim().toLowerCase();
        const cartItems = currentState.items || [];
        let found = cartItems.find((c) => Number(c.id) === Number(targetId));
        if (!found && targetName) {
          const m = matchMenuItem(targetName, cartItems);
          found = m.item || cartItems.find((c) => c.name.toLowerCase().includes(targetName));
        }
        if (!found) {
          return { success: false, action, message: `"${act.item || targetId}" is not in your cart.` };
        }
        if (act.quantity != null) {
          const q = Number(act.quantity);
          bridge.setQuantity(found.id, q);
        }
        const instr = String(act.special_instructions || act.note || '').trim();
        if (instr && bridge.updateNote) {
          bridge.updateNote(found.id, instr);
        }
        const after = bridge.getState();
        return {
          success: true,
          action,
          message: `Updated ${found.name} in your cart. Total: Rs. ${after.subtotal}.`,
        };
      }

      case 'increment_cart_item':
      case 'decrement_cart_item': {
        const delta = action === 'increment_cart_item' ? 1 : -1;
        const targetId = act.menu_item_id || act.item_id;
        const targetName = String(act.item || act.item_name || '').toLowerCase();
        const found = (currentState.items || []).find(
          (c) => Number(c.id) === Number(targetId) || (targetName && c.name.toLowerCase().includes(targetName))
        );
        if (!found) return { success: false, action, message: 'Item not found in cart.' };
        bridge.changeQuantity(found.id, delta);
        return { success: true, action, message: `Updated ${found.name} quantity.` };
      }

      case 'remove_from_cart': {
        const targetId = act.menu_item_id || act.item_id;
        const targetName = String(act.item || act.item_name || act.name || '').trim().toLowerCase();
        const cartItems = currentState.items || [];
        let found = cartItems.find((c) => Number(c.id) === Number(targetId));
        if (!found && targetName) {
          const m = matchMenuItem(targetName, cartItems);
          found = m.item || cartItems.find((c) => c.name.toLowerCase().includes(targetName));
        }
        if (!found) return { success: false, action, message: `"${act.item || targetId}" is not in your cart.` };
        bridge.removeItem(found.id);
        return { success: true, action, message: `Removed ${found.name} from your cart.` };
      }

      case 'clear_cart': {
        bridge?.clearCart?.();
        return { success: true, action, message: 'Cleared your cart.' };
      }

      case 'open_cart':
      case 'view_cart':
      case 'show_cart': {
        const onMenuPage = ['/dine-in', '/take-away', '/delivery'].some((p) => window.location.pathname.startsWith(p));
        if (onMenuPage) {
          emitOpenCartDrawerEvent(true);
        } else {
          navigateWeb(resolveWebRoute('checkout', currentState.orderType));
        }
        return {
          success: true,
          action: 'open_cart',
          itemCount: currentState.itemCount,
          subtotal: currentState.subtotal,
          items: currentState.items,
          message: currentState.itemCount === 0
            ? 'Your cart is currently empty.'
            : `You have ${currentState.itemCount} item(s) totaling Rs. ${currentState.subtotal}.`,
        };
      }

      case 'proceed_to_checkout':
      case 'trigger_checkout': {
        const target = resolveWebRoute('checkout', currentState.orderType);
        navigateWeb(target);
        return { success: true, action, message: 'Proceeding to checkout.' };
      }

      case 'select_payment_method':
      case 'set_payment_method':
      case 'payment_method': {
        const rawMethod = act.payment_method || act.paymentMethod || act.method || act.type || '';
        const normalized = normalizePaymentMethod(rawMethod);
        if (!normalized) {
          return { success: false, action, message: 'Please specify Cash, UPI, or Card.' };
        }
        useCheckoutStore.getState().setPaymentMethod(normalized);
        const label = normalized === 'COD' ? 'Cash (Cash on Delivery)' : normalized;
        if (act.navigate === true) {
          const target = resolveWebRoute('payment', currentState.orderType);
          setTimeout(() => navigateWeb(target), Number(act.delay_ms) || 350);
        }
        return {
          success: true,
          action,
          payment_method: normalized,
          message: `Selected ${label} as your payment method.`,
        };
      }

      case 'auto_navigate_to_payment': {
        const rawMethod = act.payment_method || act.paymentMethod || act.method;
        if (rawMethod) {
          useCheckoutStore.getState().setPaymentMethod(rawMethod);
        }
        const target = resolveWebRoute('payment', currentState.orderType);
        setTimeout(() => navigateWeb(target), Number(act.delay_ms) || 400);
        return { success: true, action, message: 'Navigating to payment.' };
      }

      case 'dine_in_action': {
        const actionType = String(act.action_type || '').toLowerCase();
        if (actionType === 'order_more') {
          navigateWeb(WEB_ROUTES.DINE_IN);
          return { success: true, action, message: 'Taking you back to the Dine-In menu to add more dishes.' };
        }
        if (actionType === 'pay_bill') {
          const target = currentState.items.length > 0 ? WEB_ROUTES.CHECKOUT : WEB_ROUTES.PAYMENT;
          navigateWeb(target);
          return { success: true, action, message: 'Opening Dine-In bill settlement.' };
        }
        if (actionType === 'pay_later') {
          try { sessionStorage.setItem('dine_in_pay_later', 'true'); } catch {}
          if (currentState.items.length > 0) {
            navigateWeb(WEB_ROUTES.CHECKOUT);
          }
          return {
            success: true,
            action,
            message: 'Pay Later noted for your Dine-In table. You can settle the bill once you finish dining.',
          };
        }
        return { success: false, action, message: `Unsupported dine_in_action: ${actionType}` };
      }

      case 'catering_get_data': {
        const dataType = act.data_type || 'packages';
        const auth = useAuthStore.getState();
        try {
          if (dataType === 'packages') {
            const resp = await fetch(`${API_BASE_URL}/api/v1/public/catering/packages`);
            const packages = resp.ok ? await resp.json() : [];
            return {
              success: true,
              action,
              packages: Array.isArray(packages) ? packages : [],
            };
          }
          if (dataType === 'customer_orders' && auth.customerId) {
            const orders = await cateringOrderApi.getCateringOrders(auth.customerId);
            return { success: true, action, catering_orders: orders };
          }
          const res = await agentToolApi.call({
            tool_name: 'catering_get_data',
            arguments: { data_type: dataType, catering_order_id: act.catering_order_id },
            customer_id: auth.customerId || undefined,
            phone: auth.phone || sessionStorage.getItem('customer_phone') || undefined,
            restaurant_id: Number(getSelectedRestaurantId() || 1),
          });
          return { success: !!res?.success, action, ...res };
        } catch (err) {
          return { success: false, action, message: err?.message || 'Could not fetch catering data.' };
        }
      }

      case 'catering_choose_package': {
        const pkgName = act.package_name || act.name || '';
        const pkgCode = act.package_code || '';
        const cateringStore = useCateringSessionStore.getState();
        cateringStore.setEventDetails({
          selectedPackageName: pkgName,
          selectedPackageCode: pkgCode,
        });
        navigateWeb(WEB_ROUTES.CATERING_EVENT_DETAILS, { packageName: pkgName, packageCode: pkgCode });
        return { success: true, action, message: `Selected catering package ${pkgName || pkgCode}.` };
      }

      case 'select_address':
      case 'set_delivery_address': {
        const rawAddress = String(
          act.delivery_address || act.full_address || act.address || act.location || act.type || act.address_id || ''
        ).trim();
        const query = rawAddress.toLowerCase();
        const addrStore = useAddressStore.getState();
        const list = addrStore.addresses || [];
        let matched = list.find((a) => String(a.id) === query);
        if (!matched && query) {
          matched = list.find(
            (a) =>
              a.type?.toLowerCase() === query ||
              a.full_address?.toLowerCase().includes(query) ||
              a.address?.toLowerCase().includes(query)
          );
        }
        if (matched) {
          const chosen = matched.full_address || matched.address;
          addrStore.setSelectedDeliveryAddress(chosen, Number(matched.id));
          useCheckoutStore.getState().setDeliveryAddress(chosen);
          return { success: true, action, address: chosen, message: `Selected delivery address: ${chosen}.` };
        }
        if (rawAddress && !['address', 'addresses', 'my address'].includes(query)) {
          useCheckoutStore.getState().setDeliveryAddress(rawAddress);
          return { success: true, action, address: rawAddress, message: `Delivery address set to ${rawAddress}.` };
        }
        if (list.length > 0) {
          const fallbackAddr = list[0].full_address || list[0].address;
          addrStore.setSelectedDeliveryAddress(fallbackAddr, Number(list[0].id));
          useCheckoutStore.getState().setDeliveryAddress(fallbackAddr);
          return { success: true, action, address: fallbackAddr, message: `Selected delivery address: ${fallbackAddr}.` };
        }
        navigateWeb(WEB_ROUTES.ADDRESSES);
        return { success: false, action, message: 'Opened addresses page so you can pick or add an address.' };
      }

      case 'order_get_tracking': {
        const oid = act.order_id || localStorage.getItem('active_order_id');
        const phone = useAuthStore.getState().phone || sessionStorage.getItem('customer_phone');
        const customerId = useAuthStore.getState().customerId;
        if (!oid) {
          return { success: false, action, message: 'No active order ID found to track.' };
        }
        try {
          const data = await orderApi.getTracking(oid);
          if (data) return { success: true, action, tracking: data };
        } catch {}
        try {
          const toolRes = await agentToolApi.call({
            tool_name: 'order_get_tracking',
            arguments: { order_id: String(oid) },
            customer_id: customerId || undefined,
            phone: phone || undefined,
          });
          return { success: !!toolRes?.success, action, ...toolRes };
        } catch (err) {
          return { success: false, action, message: err?.message || 'Unable to retrieve tracking.' };
        }
      }

      case 'customer_get_orders':
      case 'customer_get_rewards':
      case 'customer_get_profile': {
        const auth = useAuthStore.getState();
        const phone = auth.phone || sessionStorage.getItem('customer_phone');
        const res = await agentToolApi.call({
          tool_name: action,
          arguments: act.arguments || {},
          customer_id: auth.customerId || undefined,
          phone: phone || undefined,
          restaurant_id: Number(getSelectedRestaurantId() || 1),
        });
        return { success: !!res?.success, action, ...res };
      }

      case 'navigate':
      case 'app_navigate':
      case 'open_catering':
      case 'open_addresses':
      case 'open_orders': {
        const targetKey =
          action === 'open_catering'
            ? '/catering'
            : action === 'open_addresses'
            ? '/addresses'
            : action === 'open_orders'
            ? '/order-success'
            : act.route || act.page || act.screen || act.target || '';
        const resolved = resolveWebRoute(targetKey, currentState.orderType);
        if (resolved) {
          navigateWeb(resolved);
          return { success: true, action, route: resolved, message: `Navigated to ${resolved}.` };
        }
        // Fallback: might be a menu category name
        if (targetKey) {
          emitMenuFilterEvent({ categoryName: targetKey });
          return { success: true, action, message: `Showing ${targetKey}.` };
        }
        return { success: false, action, message: 'Unknown route.' };
      }

      case 'go_back':
      case 'app_go_back': {
        goBackWeb();
        return { success: true, action, message: 'Returned to the previous page.' };
      }

      case 'app_confirm_action': {
        return { success: true, action, message: 'Acknowledged.' };
      }

      default:
        console.warn('[WebAgentDispatcher] Unhandled action:', action, act);
        return { success: false, action, message: `Action "${action}" not supported on web.` };
    }
  } catch (err) {
    console.error('[WebAgentDispatcher] Execution failed:', err);
    return { success: false, action, message: err?.message || 'Execution error' };
  }
}

export async function executeWebAgentActions(actions = [], extraContext = {}) {
  const results = [];
  for (const act of actions || []) {
    const res = await executeWebAgentAction(act, extraContext);
    results.push(res);
  }
  return results;
}
