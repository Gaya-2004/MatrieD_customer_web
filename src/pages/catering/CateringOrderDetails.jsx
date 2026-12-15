import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import '../../styles/deliveryCatering.css';

export default function CateringOrderDetails() {
  const navigate = useNavigate();
  const { orderId } = useParams();
  const auth = useAuthStore();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) return;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/orders/${orderId}`, {
          headers: {
            'Content-Type': 'application/json',
            ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
          },
        });
        if (!res.ok) throw new Error('Failed to load catering order details.');
        setOrder(await res.json());
      } catch (e) {
        setError(e.message || 'Unable to load order.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [orderId, auth.token]);

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/catering')}>
            ← Back to Catering
          </button>
        </div>

        {loading ? (
          <div className="md-card">Loading order #{orderId}...</div>
        ) : error ? (
          <div className="md-alert md-alert-error">{error}</div>
        ) : !order ? (
          <div className="md-card">Order not found.</div>
        ) : (
          <div className="md-grid-2">
            <div>
              <div className="md-card">
                <div className="md-card-title">
                  <span>Catering Order #{order.id}</span>
                  <span className="md-badge md-badge-gold">{order.order_status}</span>
                </div>
                <div className="md-bill-row"><span>Event</span><strong>{order.event_name || '—'}</strong></div>
                <div className="md-bill-row"><span>Event Date</span><span>{order.event_date || '—'}</span></div>
                <div className="md-bill-row"><span>Serving Time</span><span>{order.serving_time || '—'}</span></div>
                <div className="md-bill-row"><span>Guests</span><span>{order.guest_count}</span></div>
                <div className="md-bill-row"><span>Package</span><span>{order.package_name}</span></div>
              </div>

              {Array.isArray(order.customizations) && order.customizations.length > 0 && (
                <div className="md-card">
                  <h2 className="md-card-title">Menu Customizations</h2>
                  {order.customizations.map((c) => (
                    <div key={c.id} className="md-bill-row">
                      <span>
                        {c.action_type === 'REPLACE' && `Swapped ${c.original_item_name} → ${c.new_item_name}`}
                        {c.action_type === 'ADD' && `Added ${c.new_item_name}`}
                        {c.action_type === 'REMOVE' && `Removed ${c.original_item_name}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {Array.isArray(order.payments) && order.payments.length > 0 && (
                <div className="md-card">
                  <h2 className="md-card-title">Payment History</h2>
                  {order.payments.map((p) => (
                    <div key={p.id} className="md-bill-row">
                      <span>
                        {p.payment_type} ({p.payment_method}) • Txn: {p.transaction_id}
                      </span>
                      <strong style={{ color: p.payment_status === 'SUCCESS' ? '#86efac' : '#fca5a5' }}>
                        ₹{p.amount} ({p.payment_status})
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className="md-sticky-panel">
              <div className="md-card md-card-highlight">
                <h2 className="md-card-title">
                  <span>Payment Breakdown</span>
                  <span className={`md-badge ${order.payment_status === 'PAID' ? 'md-badge-green' : 'md-badge-gold'}`}>
                    {order.payment_status}
                  </span>
                </h2>
                <div className="md-bill-row"><span>Total Amount</span><span>₹{order.total_amount}</span></div>
                <div className="md-bill-row"><span>Total Paid</span><span style={{ color: '#86efac' }}>₹{order.paid_amount}</span></div>
                <div className="md-bill-divider" />
                <div className="md-bill-total">
                  <span>Balance Remaining</span>
                  <span style={{ color: '#f4be5e' }}>₹{order.balance_amount}</span>
                </div>

                {Number(order.balance_amount) > 0 && (
                  <button
                    type="button"
                    className="md-btn md-btn-primary md-btn-block"
                    style={{ marginTop: '1.25rem' }}
                    onClick={() =>
                      navigate(`/catering/balance-payment/${order.id}`, {
                        state: {
                          orderId: order.id,
                          packageName: order.package_name,
                          balanceAmount: order.balance_amount,
                        },
                      })
                    }
                  >
                    Pay Remaining Balance (₹{order.balance_amount})
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
