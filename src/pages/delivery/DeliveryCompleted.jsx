import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useCart, ORDER_TYPES } from '../../context/CartContext';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { deliveryApi, orderApi } from '../../services/apiService';
import { getSelectedRestaurantId } from '../../config/api';
import '../../styles/deliveryCatering.css';

const FEEDBACK_TAGS = [
  'Great packaging',
  'Tasty Food',
  'Fast Delivery',
  'Friendly Rider',
  'Perfect Temperature',
];

export default function DeliveryCompleted() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};

  const { clearCart, addToCart, setOrderType } = useCart();
  const { selectedOutlet } = useRestaurantStore();

  const dbOrderId = state.dbOrderId || localStorage.getItem('active_db_order_id') || '';
  const orderIdDisplay = state.orderId || localStorage.getItem('active_order_id') || 'ORD-DELIVERY';

  const [orderData, setOrderData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState([]);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  useEffect(() => {
    localStorage.removeItem('active_order_id');
    localStorage.removeItem('active_order_type');
    localStorage.removeItem('active_db_order_id');

    const load = async () => {
      if (!dbOrderId) {
        setLoading(false);
        return;
      }
      try {
        const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
        const [oRes] = await Promise.allSettled([
          orderApi.getOrderDetails(dbOrderId, restId),
          deliveryApi.getOrderTracking(dbOrderId),
        ]);
        if (oRes.status === 'fulfilled' && oRes.value?.order) {
          setOrderData(oRes.value);
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [dbOrderId, selectedOutlet]);

  const items = orderData?.items?.length ? orderData.items : (Array.isArray(state.cart) ? state.cart : []);
  const grandTotal = orderData?.order?.total_amount ?? state.totalAmount ?? 0;

  const toggleTag = (tag) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (dbOrderId) {
      try {
        await orderApi.submitFeedback(dbOrderId, {
          rating,
          feedback_message: feedbackMessage,
          feedback_tags: selectedTags,
        });
      } catch {
        // ignore if already submitted
      }
    }
    setFeedbackSubmitted(true);
  };

  const handleReorder = () => {
    if (items.length === 0) return;
    clearCart();
    setOrderType(ORDER_TYPES.DELIVERY);
    items.forEach((it) => {
      addToCart(
        {
          id: it.menu_item_id || it.id,
          name: it.name,
          price: Number(it.price || it.unit_price || 0),
          image: it.image || it.image_url || '',
          category: it.category || 'Menu',
        },
        Number(it.quantity || 1)
      );
    });
    navigate('/delivery-checkout');
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-card md-card-highlight" style={{ maxWidth: '760px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <span className="md-badge md-badge-green" style={{ marginBottom: '0.6rem' }}>
              Delivered
            </span>
            <h1 className="md-title">Order Delivered!</h1>
            <p className="md-subtitle">Order {orderIdDisplay} • Enjoy your meal from MaitreD</p>
          </div>

          {loading ? (
            <p>Loading order summary...</p>
          ) : (
            <>
              <div className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.25rem' }}>
                <h3 className="md-card-title">Bill Summary</h3>
                {items.map((it, idx) => (
                  <div key={idx} className="md-bill-row">
                    <span>{it.name} × {it.quantity || 1}</span>
                    <span>₹{(Number(it.price || it.unit_price || 0) * Number(it.quantity || 1)).toFixed(2)}</span>
                  </div>
                ))}
                <div className="md-bill-divider" />
                <div className="md-bill-total">
                  <span>Total Paid</span>
                  <span style={{ color: '#f4be5e' }}>₹{Number(grandTotal).toFixed(2)}</span>
                </div>
              </div>

              {feedbackSubmitted ? (
                <div className="md-alert md-alert-success">
                  Thank you for your feedback!
                </div>
              ) : (
                <form className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.25rem' }} onSubmit={handleSubmitFeedback}>
                  <h3 className="md-card-title">Rate Your Delivery</h3>
                  <div className="md-pill-group" style={{ marginBottom: '0.85rem' }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`md-pill ${star <= rating ? 'selected' : ''}`}
                        onClick={() => setRating(star)}
                      >
                        ★ {star}
                      </button>
                    ))}
                  </div>
                  <div className="md-pill-group" style={{ marginBottom: '0.85rem' }}>
                    {FEEDBACK_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className={`md-pill ${selectedTags.includes(tag) ? 'selected' : ''}`}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    className="md-textarea"
                    placeholder="Share any comments..."
                    value={feedbackMessage}
                    onChange={(e) => setFeedbackMessage(e.target.value)}
                    style={{ marginBottom: '0.85rem' }}
                  />
                  <button type="submit" className="md-btn md-btn-primary">
                    Submit Feedback
                  </button>
                </form>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                {items.length > 0 && (
                  <button type="button" className="md-btn md-btn-primary" style={{ flex: 1 }} onClick={handleReorder}>
                    Reorder Items
                  </button>
                )}
                <button type="button" className="md-btn md-btn-secondary" style={{ flex: 1 }} onClick={() => navigate('/')}>
                  Back to Home
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
