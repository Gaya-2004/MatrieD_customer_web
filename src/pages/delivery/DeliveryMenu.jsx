import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import VoiceChatSidebar from '../../components/VoiceChatSidebar';
import { useCart, ORDER_TYPES } from '../../context/CartContext';
import { useAddressStore } from '../../store/useAddressStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { DEFAULT_CATEGORIES } from '../../data/menuData';
import { loadBackendMenu } from '../../utils/menuLoader';
import { sendToCustomerMCP } from '../../services/mcpCustomerService';
import '../../styles/dinein.css';
import '../../styles/home.css';
import '../../styles/flow_screens.css';

const DELIVERY_PROMPTS = [
  'Show me popular items',
  'Add 2 Masala Dosa to my cart',
  "What are today's specials?",
  'Check my delivery cart',
];

export default function DeliveryMenu() {
  const navigate = useNavigate();
  const {
    cart,
    addToCart,
    changeQty,
    removeCartItem,
    updateNote,
    clearCart,
    setOrderType,
    subtotal,
  } = useCart();
  const { selectedDeliveryAddress, addresses } = useAddressStore();
  const { selectedOutlet, setCategories: setStoreCats, setMenuItems: setStoreItems } = useRestaurantStore();

  const [menuCategories, setMenuCategories] = useState(DEFAULT_CATEGORIES);
  const [menuItems, setMenuItems] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [filterOption, setFilterOption] = useState('all');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  // Voice Chatbot & Cart Drawer state (matching DineIn / TakeAway)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [agentInputText, setAgentInputText] = useState('');
  const [isAgentTyping, setIsAgentTyping] = useState(false);
  const [showPrompts, setShowPrompts] = useState(true);
  const [chatMessages, setChatMessages] = useState([
    {
      id: 'agent-greet-1',
      sender: 'agent',
      text: 'Hello! Welcome to MaitreD Delivery. What would you like delivered today?',
    },
  ]);
  const chatStreamRef = useRef(null);

  useEffect(() => {
    setOrderType(ORDER_TYPES.DELIVERY);
    localStorage.setItem('active_order_type', 'delivery');
  }, []);

  const fetchMenu = async () => {
    setMenuLoading(true);
    setMenuError('');
    try {
      const rid = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || 1);
      const { categories, items } = await loadBackendMenu(rid);
      if (categories.length > 0) setMenuCategories(categories);
      setMenuItems(items);
      setStoreCats(categories.map((c) => ({ id: c.id, label: c.name })));
      setStoreItems(items);
    } catch (err) {
      setMenuError(err?.message || 'Failed to load menu from backend.');
    } finally {
      setMenuLoading(false);
    }
  };

  useEffect(() => {
    fetchMenu();
  }, [selectedOutlet?.restaurant_id]);

  // Listen to unified Voice/Chat agent menu filters & cart commands
  useEffect(() => {
    const onMenuFilter = (e) => {
      const { categoryName = '', foodType = '', searchQuery: sq = '' } = e.detail || {};
      if (foodType === 'VEG') setFilterOption('veg');
      else if (foodType === 'NON_VEG' || foodType === 'EGG') setFilterOption('non-veg');
      else if (foodType === 'ALL') setFilterOption('all');

      if (categoryName) {
        const lower = categoryName.toLowerCase();
        if (lower === 'all') {
          setActiveCategory('all');
        } else {
          const matchedCat = menuCategories.find(
            (c) =>
              (c.name || '').toLowerCase().includes(lower) ||
              lower.includes((c.name || '').toLowerCase()) ||
              (c.id || '').toLowerCase().includes(lower)
          );
          if (matchedCat) setActiveCategory(matchedCat.id);
        }
      }
      if (typeof sq === 'string' && sq.trim()) setSearchQuery(sq.trim());
      else if (categoryName) setSearchQuery('');
    };

    const onOpenCartDrawer = (e) => {
      if (e.detail?.open !== false) {
        setIsCartDrawerOpen(true);
        setIsSidebarOpen(false);
      }
    };

    window.addEventListener('maitred:menu-filter', onMenuFilter);
    window.addEventListener('maitred:open-cart-drawer', onOpenCartDrawer);
    return () => {
      window.removeEventListener('maitred:menu-filter', onMenuFilter);
      window.removeEventListener('maitred:open-cart-drawer', onOpenCartDrawer);
    };
  }, [menuCategories]);

  const scrollToChatBottom = () => {
    if (chatStreamRef.current) {
      setTimeout(() => {
        if (chatStreamRef.current) {
          chatStreamRef.current.scrollTop = chatStreamRef.current.scrollHeight;
        }
      }, 50);
    }
  };

  useEffect(() => {
    scrollToChatBottom();
  }, [chatMessages, isAgentTyping]);

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (activeCategory !== 'all') {
        const matchesCategory =
          item.category === activeCategory ||
          (item.categoryName && item.categoryName.toLowerCase().includes(activeCategory.toLowerCase()));
        if (!matchesCategory) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesDesc = item.description && item.description.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc) return false;
      }

      if (filterOption === 'available' && !item.available) return false;
      if (filterOption === 'veg' && !item.isVeg) return false;
      if (filterOption === 'non-veg' && item.isVeg) return false;

      return true;
    });
  }, [menuItems, activeCategory, searchQuery, filterOption]);

  const getItemQty = (id) => {
    const found = cart.find((i) => String(i.id) === String(id));
    return found ? Number(found.quantity) || 0 : 0;
  };

  const handleIncrement = (item) => {
    if (!item.available) return;
    const current = getItemQty(item.id);
    if (current === 0) {
      addToCart(item, 1);
    } else {
      changeQty(item.id, 1);
    }
  };

  const handleDecrement = (item) => {
    const current = getItemQty(item.id);
    if (current > 0) {
      changeQty(item.id, -1);
    }
  };

  const handleSendMessage = async (userText) => {
    if (!userText || !userText.trim()) return;
    setShowPrompts(false);
    const cleanText = userText.trim();
    setAgentInputText('');

    const userMsg = { id: `user-${Date.now()}`, sender: 'user', text: cleanText };
    setChatMessages((prev) => [...prev, userMsg]);
    setIsAgentTyping(true);
    scrollToChatBottom();

    const lower = cleanText.toLowerCase();

    // Quick local match for adding backend menu items directly to cart
    if (lower.includes('add') || lower.includes('order') || lower.includes('want')) {
      const qtyMatch = lower.match(/\b(\d+)\b/);
      const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;
      const matched = menuItems.find((m) => lower.includes(m.name.toLowerCase()));
      if (matched) {
        addToCart(matched, qty);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `agent-${Date.now()}`,
            sender: 'agent',
            text: `Added ${qty}x ${matched.name} (Rs. ${matched.price}) to your delivery cart!`,
          },
        ]);
        setIsAgentTyping(false);
        return;
      }
    }

    if (lower.includes('cart')) {
      const count = cart.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
      const summary =
        count === 0
          ? 'Your delivery cart is currently empty.'
          : `You have ${count} item(s) in your delivery cart totaling Rs. ${subtotal.toFixed(2)}.`;
      setChatMessages((prev) => [...prev, { id: `agent-${Date.now()}`, sender: 'agent', text: summary }]);
      setIsAgentTyping(false);
      return;
    }

    // Call real backend MCP chat endpoint
    try {
      const rid = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || 1);
      const history = chatMessages.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        text: m.text,
      }));
      const res = await sendToCustomerMCP({
        prompt: cleanText,
        chatHistory: history,
        restaurantId: rid,
        currentPage: '/delivery',
        orderType: 'delivery',
        cartData: cart,
      });
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent-${Date.now()}`,
          sender: 'agent',
          text: res?.assistant_text || "I'm here to help with your delivery order!",
        },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent-${Date.now()}`,
          sender: 'agent',
          text: 'Ask me to add any dish from the menu, check specials, or review your delivery cart!',
        },
      ]);
    } finally {
      setIsAgentTyping(false);
      scrollToChatBottom();
    }
  };

  const handleSendInput = (e) => {
    e.preventDefault();
    if (!agentInputText.trim()) return;
    handleSendMessage(agentInputText);
  };

  const displayAddress = selectedDeliveryAddress || addresses[0]?.full_address || addresses[0]?.address || '';

  return (
    <div className="menu-page-container">
      {/* Header matching DineIn / TakeAway */}
      <Header
        tableNumber="Delivery"
        menuWireframeHeader={true}
        onTableClick={() => navigate('/addresses')}
      />

      {/* Main Layout: Menu on Left, Voice Chatbot / Cart on Right */}
      <main className={`menu-main-layout ${!isSidebarOpen ? 'sidebar-collapsed' : ''}`}>
        <section className="menu-left-column">
          {/* Top Card: Search & Categories */}
          <div className="menu-top-card">
            <div className="menu-search-row">
              <div className="menu-search-bar">
                <input
                  type="text"
                  className="menu-search-input"
                  placeholder="Search for food......."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <i className="fa-solid fa-magnifying-glass menu-search-icon" />
              </div>

              {/* Filter Button */}
              <div style={{ position: 'relative' }}>
                <button
                  className="menu-filter-btn"
                  onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                  type="button"
                  title="Filter Menu"
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" y1="21" x2="4" y2="14" />
                    <line x1="4" y1="10" x2="4" y2="3" />
                    <line x1="12" y1="21" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12" y2="3" />
                    <line x1="20" y1="21" x2="20" y2="16" />
                    <line x1="20" y1="12" x2="20" y2="3" />
                    <line x1="1" y1="14" x2="7" y2="14" />
                    <line x1="9" y1="8" x2="15" y2="8" />
                    <line x1="17" y1="16" x2="23" y2="16" />
                  </svg>
                </button>
                {showFilterDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: 0,
                      background: '#ffffff',
                      borderRadius: '12px',
                      padding: '10px',
                      boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
                      zIndex: 100,
                      minWidth: '160px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    {[
                      { id: 'all', label: 'All Items' },
                      { id: 'available', label: 'Available Only' },
                      { id: 'veg', label: 'Veg Only' },
                      { id: 'non-veg', label: 'Non-Veg Only' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        style={{
                          padding: '8px 12px',
                          border: 'none',
                          background: filterOption === opt.id ? '#EAA639' : '#f4f4f5',
                          borderRadius: '8px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          textAlign: 'left',
                          color: '#18181b',
                        }}
                        onClick={() => {
                          setFilterOption(opt.id);
                          setShowFilterDropdown(false);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Delivery Address Button */}
              <button
                className="menu-new-order-btn"
                style={{ background: '#18181b', color: '#fff', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                onClick={() => navigate('/addresses')}
                type="button"
                title={displayAddress || 'Select Delivery Address'}
              >
                <span>{displayAddress ? `📍 ${displayAddress.slice(0, 16)}...` : '📍 Add Address'}</span>
              </button>

              {/* New Order Button */}
              <button
                className="menu-new-order-btn"
                onClick={() => {
                  clearCart();
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                type="button"
              >
                <span>New Order</span>
                <span style={{ fontSize: '1.2rem', lineHeight: '0.8', marginLeft: '2px' }}>+</span>
              </button>
            </div>

            {/* Category Pills Row */}
            <div className="menu-categories-scroll">
              {menuCategories.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    className={`menu-category-btn ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                    type="button"
                  >
                    {cat.iconType === 'pot' ? (
                      <div className="menu-cat-icon">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 13h14v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5z" />
                          <line x1="3.5" y1="13" x2="20.5" y2="13" />
                          <line x1="5" y1="9.5" x2="19" y2="7.5" />
                          <path d="M10 8.5a2.2 2.2 0 0 1 3.8-.5" />
                        </svg>
                      </div>
                    ) : (
                      <img
                        src={cat.image}
                        alt={cat.name}
                        className="menu-cat-thumb"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/images/dishes/masala_dosa.png';
                        }}
                      />
                    )}
                    <span
                      className="menu-cat-name"
                      style={{ maxWidth: '66px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={cat.name}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Card: Dishes Grid */}
          <div className="menu-dishes-card">
            {menuLoading && menuItems.length === 0 && (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>Loading menu from server...</div>
            )}
            {menuError && (
              <div style={{ padding: '0.75rem 1rem', marginBottom: '0.75rem', background: '#fef2f2', color: '#991b1b', borderRadius: '8px', fontSize: '0.88rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{menuError}</span>
                <button type="button" onClick={fetchMenu} style={{ padding: '4px 12px', borderRadius: '6px', border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>
                  Retry
                </button>
              </div>
            )}

            <div className="menu-dishes-grid">
              {filteredItems.map((item) => {
                const qty = getItemQty(item.id);
                return (
                  <div key={item.id} className="dish-card">
                    <div className="dish-image-wrap">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="dish-img"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/images/dishes/masala_dosa.png';
                        }}
                      />
                    </div>

                    <div className="dish-card-body">
                      <div className="dish-header-row">
                        <h3 className="dish-title">{item.name}</h3>
                        <span className={`dish-badge ${item.available ? 'available' : 'unavailable'}`}>
                          {item.available ? 'Available' : 'Not Available'}
                        </span>
                      </div>

                      <p className="dish-desc">{item.description}</p>

                      <div className="dish-price">Rs. {item.price}</div>
                    </div>

                    <div className="dish-footer-row">
                      <div className="dish-stepper">
                        <button
                          className="dish-stepper-btn minus"
                          onClick={() => handleDecrement(item)}
                          disabled={qty === 0}
                          type="button"
                        >
                          −
                        </button>
                        <span className="dish-stepper-val">{qty}</span>
                        <button
                          className="dish-stepper-btn plus"
                          onClick={() => handleIncrement(item)}
                          disabled={!item.available}
                          type="button"
                        >
                          +
                        </button>
                      </div>

                      <span className={`dish-diet-tag ${item.isVeg ? 'veg' : 'non-veg'}`}>
                        {item.isVeg ? 'VEG' : 'NON-VEG'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="menu-scroll-indicator">
              <div className="menu-scroll-thumb" />
            </div>

            {/* Floating View Cart Button */}
            {cart.length > 0 && !isCartDrawerOpen && (
              <button
                className="floating-view-cart-btn"
                onClick={() => {
                  setIsCartDrawerOpen(true);
                  setIsSidebarOpen(false);
                }}
                type="button"
                title="View Cart"
              >
                <i className="fa-solid fa-cart-shopping" />
                <span>View Cart</span>
                <span className="floating-cart-count-badge">
                  {cart.reduce((s, it) => s + (Number(it.quantity) || 1), 0)}
                </span>
              </button>
            )}

            {/* Slide-Out Delivery Cart Drawer (matching TakeAway) */}
            {isCartDrawerOpen && (
              <>
                <div
                  className="manual-cart-backdrop"
                  onClick={() => setIsCartDrawerOpen(false)}
                  title="Close Cart"
                />
                <aside className="manual-cart-drawer">
                  <div>
                    <div className="manual-cart-drawer-header">
                      <span className="manual-cart-drawer-title">Cart</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="manual-cart-drawer-table">Delivery 🛵</span>
                        <button
                          className="manual-cart-drawer-close"
                          onClick={() => setIsCartDrawerOpen(false)}
                          title="Close Cart"
                          type="button"
                          aria-label="Close Cart"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        background: '#fff8ec',
                        border: '1px solid #f3d69c',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        marginBottom: '12px',
                        fontSize: '0.84rem',
                        color: '#444',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>Deliver to:</strong> {displayAddress || 'No address selected'}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/addresses')}
                        style={{ background: 'none', border: 'none', color: '#d97706', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                      >
                        {displayAddress ? 'Change' : 'Add'}
                      </button>
                    </div>

                    <div className="manual-cart-list">
                      {cart.length === 0 ? (
                        <div className="manual-cart-empty">Your delivery cart is empty.</div>
                      ) : (
                        cart.map((item) => {
                          const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
                          return (
                            <div key={item.id} className="manual-cart-card">
                              <div className="manual-cart-card-top">
                                <img src={item.image} alt={item.name} className="manual-cart-thumb" />
                                <div className="manual-cart-info">
                                  <div className="manual-cart-name">{item.name}</div>
                                  <div className="manual-cart-serves">Serves : {item.serves || '1'}</div>
                                  <div className="manual-cart-unit-price">Rs. {item.price}</div>
                                </div>
                                <div className="manual-cart-total-col">
                                  <div className="manual-cart-total-label">Total</div>
                                  <div className="manual-cart-total-val">{itemTotal.toFixed(2)}</div>
                                  <div className="manual-cart-gst-tag">+ GST</div>
                                </div>
                              </div>

                              <div className="manual-cart-card-actions">
                                <button
                                  className="manual-cart-remove-link"
                                  onClick={() => removeCartItem(item.id)}
                                  type="button"
                                >
                                  Remove item ×
                                </button>
                                <div className="dish-stepper">
                                  <button
                                    className="dish-stepper-btn minus"
                                    onClick={() => changeQty(item.id, -1)}
                                    type="button"
                                  >
                                    −
                                  </button>
                                  <span className="dish-stepper-val">{item.quantity}</span>
                                  <button
                                    className="dish-stepper-btn plus"
                                    onClick={() => changeQty(item.id, 1)}
                                    type="button"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>

                              <div className="manual-cart-note-box">
                                <input
                                  type="text"
                                  placeholder="Special instructions..."
                                  value={item.note || ''}
                                  onChange={(e) => updateNote(item.id, e.target.value)}
                                  style={{
                                    width: '100%',
                                    border: 'none',
                                    outline: 'none',
                                    background: 'transparent',
                                    fontFamily: 'inherit',
                                    fontSize: '0.82rem',
                                    color: '#52525b',
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontWeight: 700, color: '#18181b' }}>
                      <span>Subtotal</span>
                      <span>Rs. {subtotal.toFixed(2)}</span>
                    </div>
                    <button
                      className="manual-cart-place-btn"
                      onClick={() => {
                        if (cart.length === 0) return;
                        setIsCartDrawerOpen(false);
                        navigate('/delivery-checkout');
                      }}
                      type="button"
                    >
                      Proceed to Delivery Checkout
                    </button>
                  </div>
                </aside>
              </>
            )}
          </div>
        </section>

        {/* Right Column: Unified Voice Chatbot */}
        {isSidebarOpen ? (
          <aside className="menu-right-sidebar voice-panel-mode">
            <VoiceChatSidebar
              mode="delivery"
              cartCount={cart.length}
              onClose={() => setIsSidebarOpen(false)}
              onViewCart={() => {
                setIsCartDrawerOpen(true);
                setIsSidebarOpen(false);
              }}
            />
          </aside>
        ) : !isCartDrawerOpen ? (
          <div className="menu-sidebar-toggle-wrap">
            <button
              className="menu-sidebar-open-pill"
              onClick={() => {
                setIsSidebarOpen(true);
                setIsCartDrawerOpen(false);
              }}
              title="Open Voice Chatbot"
              type="button"
            >
              <span className="open-pill-chevron">«</span>
              <img src="/assets/images/chef_avatar_head.png" alt="Chef Agent" className="open-pill-avatar" />
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
