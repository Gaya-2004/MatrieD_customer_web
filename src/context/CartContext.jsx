import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { registerCartBridge } from './cartBridge';

const CartContext = createContext();

export const ORDER_TYPES = { DINE_IN: 'Dine In', TAKE_AWAY: 'Take Away', DELIVERY: 'Delivery' };

/** Order mode implied by a URL path (null when the page is mode-neutral, e.g. /menu). */
const modeFromPath = (path = '') => {
  const p = path.toLowerCase();
  if (p.includes('takeaway') || p.includes('take-away')) return ORDER_TYPES.TAKE_AWAY;
  if (p.includes('delivery')) return ORDER_TYPES.DELIVERY;
  if (p.includes('dine-in') || p.includes('order-success') || p.includes('checkout') || p.includes('payment')) return ORDER_TYPES.DINE_IN;
  return null;
};

const readStoredOrderType = () => {
  try { return sessionStorage.getItem('maitred_order_type') || ORDER_TYPES.DINE_IN; } catch { return ORDER_TYPES.DINE_IN; }
};

export const CartProvider = ({ children }) => {
  const location = useLocation();
  const [storedOrderType, setStoredOrderType] = useState(readStoredOrderType);
  const orderType = modeFromPath(location.pathname) || storedOrderType;
  const isTakeaway = orderType === ORDER_TYPES.TAKE_AWAY;
  const isDelivery = orderType === ORDER_TYPES.DELIVERY;
  const setOrderType = (type) => {
    try { sessionStorage.setItem('maitred_order_type', type); } catch { /* ignore */ }
    setStoredOrderType(type);
  };
  const [carts, setCarts] = useState(() => {
    localStorage.removeItem('udipi_carts_v2');
    localStorage.removeItem('maitred_carts_v2');
    const saved = sessionStorage.getItem('maitred_carts_session_v2') || sessionStorage.getItem('udipi_carts_session_v2');
    try {
      if (saved && saved !== 'undefined') {
        const parsed = JSON.parse(saved);
        return typeof parsed === 'object' && parsed !== null ? parsed : { takeaway: [] };
      }
    } catch (e) {
      console.error("Cart init error:", e);
    }
    return { takeaway: [] };
  });

  const [tableNumber, setTableNumberState] = useState(() => {
    let tableParam = new URLSearchParams(window.location.search).get('table');
    if (!tableParam && window.location.hash.includes('?')) {
      const hashQuery = window.location.hash.split('?')[1];
      tableParam = new URLSearchParams(hashQuery).get('table');
    }
    if (tableParam) {
      const cleanTable = tableParam.replace(/\D/g, '');
      localStorage.setItem('active_table_number', cleanTable);
      return cleanTable;
    }
    const saved = localStorage.getItem('active_table_number') || '06';
    return saved.replace(/\D/g, '');
  });

  const setTableNumber = (num) => {
    const oldTable = localStorage.getItem('active_table_number') || '06';
    const oldKey = `dinein_${oldTable}`;
    const newKey = `dinein_${num}`;
    
    localStorage.setItem('active_table_number', num);
    setTableNumberState(num);

    if (oldKey !== newKey) {
      setCarts(prev => {
        const oldCart = prev[oldKey] || [];
        const newCart = prev[newKey] || [];
        if (oldCart.length > 0 && newCart.length === 0) {
          return {
            ...prev,
            [newKey]: [...oldCart],
            [oldKey]: []
          };
        }
        return prev;
      });
    }
  };

  const getActiveKeys = () => {
    const currentMode = modeFromPath(window.location.pathname) || readStoredOrderType();
    const isTakeawayCurrent = currentMode === ORDER_TYPES.TAKE_AWAY;
    const isDeliveryCurrent = currentMode === ORDER_TYPES.DELIVERY;
    const activeTable = localStorage.getItem('active_table_number') || '06';
    const dynDineinKey = `dinein_${activeTable}`;
    return {
      isTakeawayCurrent,
      isDeliveryCurrent,
      dynDineinKey,
      dynCartKey: isDeliveryCurrent ? 'delivery' : isTakeawayCurrent ? 'takeaway' : dynDineinKey
    };
  };

  const dineinKey = `dinein_${tableNumber}`;
  const cartKey = isDelivery ? 'delivery' : isTakeaway ? 'takeaway' : dineinKey;

  useEffect(() => {
    let tableParam = new URLSearchParams(location.search).get('table');
    if (!tableParam && window.location.hash.includes('?')) {
      const hashQuery = window.location.hash.split('?')[1];
      tableParam = new URLSearchParams(hashQuery).get('table');
    }
    if (tableParam) {
      const cleanTable = tableParam.replace(/\D/g, '');
      localStorage.setItem('active_table_number', cleanTable);
      setTableNumber(cleanTable);
    }
  }, [location.search, location.hash]);



  useEffect(() => {
    sessionStorage.setItem('maitred_carts_session_v2', JSON.stringify(carts));
  }, [carts]);

  const cart = carts[cartKey] || [];

  const setCart = (newCartOrUpdater) => {
    setCarts((prev) => {
      const currentCart = prev[cartKey] || [];
      const updatedCart = typeof newCartOrUpdater === 'function' ? newCartOrUpdater(currentCart) : newCartOrUpdater;
      return { ...prev, [cartKey]: updatedCart };
    });
  };

  const addToCart = (item, initialQuantity = 1, specialInstructions = '') => {
    const q = isNaN(Number(initialQuantity)) ? 1 : Number(initialQuantity);
    const noteStr = typeof specialInstructions === 'string' ? specialInstructions.trim() : '';
    const updateHelper = (prevList) => {
      const existing = prevList.find((c) => c.id === item.id);
      if (existing) {
        return prevList.map((c) =>
          c.id === item.id
            ? {
                ...c,
                ...item,
                quantity: (Number(c.quantity) || 0) + q,
                note: noteStr || c.note || '',
              }
            : c
        );
      }
      return [...prevList, { ...item, quantity: q, note: noteStr || item.note || '' }];
    };

    setCarts((prev) => {
      const { isTakeawayCurrent, isDeliveryCurrent, dynDineinKey, dynCartKey } = getActiveKeys();
      const currentCart = prev[dynCartKey] || [];
      const updatedCart = updateHelper(currentCart);
      if (isDeliveryCurrent) return { ...prev, [dynCartKey]: updatedCart };
      const otherKey = isTakeawayCurrent ? dynDineinKey : 'takeaway';
      const otherCart = (!prev[otherKey] || prev[otherKey].length === 0) ? updatedCart : prev[otherKey];
      return { ...prev, [dynCartKey]: updatedCart, [otherKey]: otherCart };
    });
  };

  const syncCartToOtherMode = (targetMode) => {
    const tm = String(targetMode).toLowerCase();
    const isTargetTakeaway = tm.includes('takeaway') || tm.includes('take-away') || tm.includes('take away');
    const isTargetDelivery = tm.includes('delivery');
    setCarts(prev => {
      const { dynDineinKey, dynCartKey } = getActiveKeys();
      const targetKey = isTargetDelivery ? 'delivery' : isTargetTakeaway ? 'takeaway' : dynDineinKey;
      const sourceKey = (isTargetDelivery || isTargetTakeaway) && dynCartKey !== targetKey ? dynCartKey : (isTargetTakeaway ? dynDineinKey : 'takeaway');
      const sourceCart = prev[sourceKey] || [];
      const currentTarget = prev[targetKey] || [];
      return {
        ...prev,
        [targetKey]: sourceCart.length > 0 ? [...sourceCart] : currentTarget
      };
    });
  };

  const changeQty = (id, delta) => {
    const d = isNaN(Number(delta)) ? 0 : Number(delta);
    setCarts((prev) => {
      const { dynDineinKey } = getActiveKeys();
      const updater = (list) => (list || [])
        .map((c) => (c.id === id ? { ...c, quantity: Math.max(0, (Number(c.quantity) || 0) + d) } : c))
        .filter((c) => c.quantity > 0);
      return { ...prev, [dynDineinKey]: updater(prev[dynDineinKey]), takeaway: updater(prev.takeaway), delivery: updater(prev.delivery) };
    });
  };

  const updateItemQuantity = (id, quantity) => {
    const q = isNaN(Number(quantity)) ? -1 : Number(quantity);
    if (q < 0) return;
    setCarts((prev) => {
      const { dynDineinKey } = getActiveKeys();
      const updater = (list) => {
        if (q === 0) return (list || []).filter((c) => c.id !== id);
        return (list || []).map((c) => (c.id === id ? { ...c, quantity: q } : c));
      };
      return { ...prev, [dynDineinKey]: updater(prev[dynDineinKey]), takeaway: updater(prev.takeaway), delivery: updater(prev.delivery) };
    });
  };

  const removeCartItem = (id) => {
    setCarts((prev) => {
      const { dynDineinKey } = getActiveKeys();
      return {
        ...prev,
        [dynDineinKey]: (prev[dynDineinKey] || []).filter((c) => c.id !== id),
        takeaway: (prev.takeaway || []).filter((c) => c.id !== id),
        delivery: (prev.delivery || []).filter((c) => c.id !== id)
      };
    });
  };

  const updateNote = (id, note) => {
    setCarts((prev) => {
      const { dynDineinKey } = getActiveKeys();
      return {
        ...prev,
        [dynDineinKey]: (prev[dynDineinKey] || []).map((c) => (c.id === id ? { ...c, note } : c)),
        takeaway: (prev.takeaway || []).map((c) => (c.id === id ? { ...c, note } : c)),
        delivery: (prev.delivery || []).map((c) => (c.id === id ? { ...c, note } : c))
      };
    });
  };

  const clearCart = () => {
    setCarts(prev => {
      const { dynDineinKey } = getActiveKeys();
      return { ...prev, [dynDineinKey]: [], takeaway: [], delivery: [] };
    });
  };

  const clearAllCarts = () => {
    setCarts({ dinein: [], takeaway: [], delivery: [] });
  };

  const totalItems = cart.length;
  const subtotal = cart.reduce((s, c) => s + (Number(c.price) || 0) * (Number(c.quantity) || 0), 0);
  const serviceCharge = 0;
  const gst = 0;
  const totalAmount = subtotal;

  // Expose live cart state + mutators to non-React code (Vapi tool handlers, route dispatcher).
  const bridgeRef = React.useRef({});
  bridgeRef.current = {
    getState: () => ({ items: cart, orderType, tableNumber, itemCount: cart.reduce((n, c) => n + (Number(c.quantity) || 0), 0), subtotal }),
    addItem: (item, qty = 1, note = '') => addToCart(item, qty, note),
    removeItem: removeCartItem,
    setQuantity: updateItemQuantity,
    changeQuantity: changeQty,
    updateNote,
    clearCart,
    setOrderType,
    setTableNumber,
    syncCartToOtherMode,
  };
  useEffect(() => {
    registerCartBridge({
      getState: () => bridgeRef.current.getState(),
      addItem: (...a) => bridgeRef.current.addItem(...a),
      removeItem: (...a) => bridgeRef.current.removeItem(...a),
      setQuantity: (...a) => bridgeRef.current.setQuantity(...a),
      changeQuantity: (...a) => bridgeRef.current.changeQuantity(...a),
      updateNote: (...a) => bridgeRef.current.updateNote(...a),
      clearCart: () => bridgeRef.current.clearCart(),
      setOrderType: (...a) => bridgeRef.current.setOrderType(...a),
      setTableNumber: (...a) => bridgeRef.current.setTableNumber(...a),
      syncCartToOtherMode: (...a) => bridgeRef.current.syncCartToOtherMode(...a),
    });
    return () => registerCartBridge(null);
  }, []);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [hasActiveOrder, setHasActiveOrder] = useState(false);

  useEffect(() => {
    const checkActive = () => {
      setHasActiveOrder(!!localStorage.getItem('active_order_id'));
    };
    checkActive();
    window.addEventListener('storage', checkActive);
    return () => window.removeEventListener('storage', checkActive);
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        setCart,
        addToCart,
        syncCartToOtherMode,
        changeQty,
        updateItemQuantity,
        removeCartItem,
        updateNote,
        clearCart,
        clearAllCarts,
        totalItems,
        subtotal,
        serviceCharge,
        gst,
        totalAmount,
        tableNumber,
        setTableNumber,
        orderType,
        setOrderType,
        isCartOpen,
        setIsCartOpen,
        activeCategory,
        setActiveCategory,
        hasActiveOrder
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
