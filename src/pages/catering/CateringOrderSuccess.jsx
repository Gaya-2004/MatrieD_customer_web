import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useCateringSessionStore } from '../../store/useCateringSessionStore';
import '../../styles/deliveryCatering.css';

const TIMELINE_STEPS = [
  { key: 'CONFIRMED', label: 'Menu Confirmed & Setup', doneStatuses: ['CONFIRMED', 'PREPARING', 'READY', 'DELIVERED'] },
  { key: 'PREPARING', label: 'Kitchen Planning', doneStatuses: ['PREPARING', 'READY', 'DELIVERED'] },
  { key: 'READY', label: 'Event Day Preparation & Delivery', doneStatuses: ['READY', 'DELIVERED'] },
];

export default function CateringOrderSuccess() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const auth = useAuthStore();
  const { orderType } = useCateringSessionStore();

  const orderId = Number(state.orderId || 0);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(orderId));

  useEffect(() => {
    if (!orderId) return;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/orders/${orderId}`, {
          headers: {
            'Content-Type': 'application/json',
            ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
          },
        });
        if (res.ok) setOrder(await res.json());
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [orderId, auth.token]);

  const paidAmount = order?.paid_amount ?? Number(state.paidAmount || 0);
  const totalAmount = order?.total_amount ?? Number(state.totalAmount || 0);
  const balance = order?.balance_amount ?? Math.max(0, totalAmount - paidAmount);
  const orderStatus = order?.order_status || 'CONFIRMED';
  const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-card md-card-highlight" style={{ maxWidth: '760px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <span className="md-badge md-badge-green" style={{ marginBottom: '0.6rem' }}>
              {orderType || 'Catering Order'} Confirmed
            </span>
            <h1 className="md-title">{orderType || 'Catering Order'} Booked Successfully!</h1>
            <p className="md-subtitle">Order ID: ORD-{String(order?.id || orderId).padStart(6, '0')}</p>
          </div>

          {loading ? (
            <p>Loading booking details...</p>
          ) : (
            <>
              <div className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.25rem' }}>
                <h3 className="md-card-title">Payment Record</h3>
                <div className="md-bill-row">
                  <span>Paid Amount</span>
                  <strong style={{ color: '#86efac' }}>₹{fmt(paidAmount)}</strong>
                </div>
                <div className="md-bill-row">
                  <span>Remaining Balance</span>
                  <strong>₹{fmt(balance)}</strong>
                </div>
                {balance > 0 && (
                  <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: '#b7afa1' }}>
                    {order?.full_payment_due_date
                      ? `Full payment is due by ${order.full_payment_due_date}`
                      : 'Remaining balance is due 2 days prior to the event.'}
                  </p>
                )}
              </div>

              <div className="md-card" style={{ background: 'rgba(255,255,255,0.03)', marginBottom: '1.25rem' }}>
                <h3 className="md-card-title">Prep Timeline</h3>
                {TIMELINE_STEPS.map((s) => {
                  const done = s.doneStatuses.includes(orderStatus);
                  return (
                    <div key={s.key} className="md-bill-row">
                      <span>{s.label}</span>
                      <span className={`md-badge ${done ? 'md-badge-green' : 'md-badge-gold'}`}>
                        {done ? 'Done' : 'Upcoming'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="md-btn md-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => navigate(`/catering/order-details/${order?.id || orderId}`)}
                >
                  View Full Order Details
                </button>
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
