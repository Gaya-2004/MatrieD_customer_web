import React, { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { orderApi } from '../../services/apiService';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { getSelectedRestaurantId } from '../../config/api';
import '../../styles/deliveryCatering.css';

export default function DeliverySuccess() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const { selectedOutlet } = useRestaurantStore();

  const dbOrderId = state.dbOrderId || localStorage.getItem('active_db_order_id') || '';
  const orderId = state.orderId || localStorage.getItem('active_order_id') || 'ORD-DELIVERY';
  const total = state.total ?? 0;
  const paymentMethod = state.paymentMethod || 'Cash on Delivery';
  const cartItems = Array.isArray(state.cart) ? state.cart : [];

  const [orderDetails, setOrderDetails] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!dbOrderId) return;
    let timer;
    const poll = async () => {
      try {
        const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
        const data = await orderApi.getOrderDetails(dbOrderId, restId);
        if (data?.order) setOrderDetails(data);
      } catch {
        // ignore transient poll error
      }
    };
    poll();
    timer = setInterval(poll, 5000);
    return () => clearInterval(timer);
  }, [dbOrderId, selectedOutlet]);

  const displayEta = useMemo(() => {
    const base = orderDetails?.order?.created_at ? new Date(orderDetails.order.created_at) : new Date();
    base.setMinutes(base.getMinutes() + 45);
    return base.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }, [orderDetails]);

  const status = orderDetails?.order?.status?.toUpperCase() || 'PENDING';
  const isRiderPhase = ['DISPATCHED', 'ON_THE_WAY', 'DELIVERED', 'COMPLETED'].includes(status);

  const handleCancelOrder = async () => {
    const rawId = dbOrderId || String(orderId).replace(/\D/g, '');
    if (!rawId) return;
    if (!window.confirm('Cancel this delivery order? Once kitchen preparation begins, orders cannot be cancelled.')) {
      return;
    }
    setCancelling(true);
    setError('');
    try {
      const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
      await orderApi.cancelOrder(rawId, restId);
      localStorage.removeItem('active_order_id');
      localStorage.removeItem('active_order_type');
      localStorage.removeItem('active_db_order_id');
      navigate('/');
    } catch (err) {
      const msg = err?.message || '';
      if (msg.includes('409') || msg.toLowerCase().includes('preparing')) {
        setError('Cancellation unavailable. The kitchen has already started preparing this order.');
      } else {
        setError(msg || 'Unable to cancel order at this stage.');
      }
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-card md-card-highlight" style={{ maxWidth: '760px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <span className="md-badge md-badge-green" style={{ marginBottom: '0.75rem' }}>
              Order Placed Successfully
            </span>
            <h1 className="md-title" style={{ marginBottom: '0.35rem' }}>Thank You for Your Order!</h1>
            <p className="md-subtitle">
              {orderId} • Paid via {paymentMethod}
            </p>
          </div>

          {error && <div className="md-alert md-alert-error">{error}</div>}

          <div className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <strong>Estimated Delivery by {displayEta}</strong>
              <span className="md-badge md-badge-gold">{status}</span>
            </div>
            <p style={{ margin: 0, color: '#b7afa1', fontSize: '0.9rem' }}>
              {isRiderPhase
                ? 'Your rider is heading over with your order.'
                : 'We have received your order and our kitchen is preparing your fresh meal.'}
            </p>
          </div>

          <div className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.5rem' }}>
            <h3 className="md-card-title">Order Summary</h3>
            {cartItems.length > 0 && (
              <div style={{ marginBottom: '0.75rem' }}>
                {cartItems.map((it, idx) => (
                  <div key={idx} className="md-bill-row">
                    <span>{it.name} × {it.quantity || 1}</span>
                    <span>₹{(Number(it.price) * Number(it.quantity || 1)).toFixed(2)}</span>
                  </div>
                ))}
                <div className="md-bill-divider" />
              </div>
            )}
            <div className="md-bill-total">
              <span>Total</span>
              <span style={{ color: '#f4be5e' }}>₹{Number(orderDetails?.order?.total_amount ?? total).toFixed(2)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="md-btn md-btn-primary"
              style={{ flex: 1 }}
              onClick={() =>
                navigate('/delivery-tracking', {
                  state: {
                    orderId,
                    dbOrderId,
                    cart: cartItems,
                    totalAmount: orderDetails?.order?.total_amount ?? total,
                    paymentMethod,
                  },
                })
              }
            >
              Track Live Order
            </button>
            <button
              type="button"
              className="md-btn md-btn-secondary"
              onClick={() => {
                localStorage.removeItem('active_order_id');
                localStorage.removeItem('active_order_type');
                localStorage.removeItem('active_db_order_id');
                navigate('/');
              }}
            >
              Back to Home
            </button>
            {status === 'PENDING' && (
              <button
                type="button"
                className="md-btn md-btn-danger"
                onClick={handleCancelOrder}
                disabled={cancelling}
              >
                {cancelling ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
