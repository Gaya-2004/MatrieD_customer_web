/**
 * Imperative handle to the live React cart (CartContext). Lets non-React code - the Vapi tool
 * executor, the voice route dispatcher - read and mutate the SAME cart the UI renders, so the
 * website and the voice agent always share one state.
 *
 * Shape of the bridge (all synchronous):
 *   getState()  -> { items: [{id,name,price,quantity,image,...}], orderType: 'Dine In'|'Take Away'|'Delivery',
 *                    tableNumber, itemCount, subtotal }
 *   addItem(item, qty)           item = { id, name, price, image?, category?, desc? }
 *   removeItem(id)
 *   setQuantity(id, qty)         qty 0 removes
 *   changeQuantity(id, delta)
 *   clearCart()
 *   setOrderType('Dine In'|'Take Away'|'Delivery')
 *   setTableNumber(n)
 */
let bridge = null;

export function registerCartBridge(b) {
  bridge = b;
}

export function getCartBridge() {
  if (!bridge) throw new Error('Cart is not ready yet');
  return bridge;
}

export function hasCartBridge() {
  return !!bridge;
}
