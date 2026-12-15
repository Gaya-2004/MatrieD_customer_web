import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useAuthStore } from '../../store/useAuthStore';
import { cateringOrderApi } from '../../services/apiService';
import '../../styles/deliveryCatering.css';

export default function BulkCatering() {
  const navigate = useNavigate();
  const { customerId } = useAuthStore();

  const [ordersModal, setOrdersModal] = useState(false);
  const [cateringOrders, setCateringOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [lookupId, setLookupId] = useState('');
  const [ordersError, setOrdersError] = useState('');

  const handleViewOrders = async () => {
    setOrdersModal(true);
    if (!customerId) return;
    setLoadingOrders(true);
    setOrdersError('');
    try {
      const data = await cateringOrderApi.getCateringOrders(customerId);
      setCateringOrders(Array.isArray(data) ? data : data?.orders || []);
    } catch (e) {
      setOrdersError(e.message || 'Could not load catering orders.');
    } finally {
      setLoadingOrders(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/')}>
            ← Back to Home
          </button>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="button" className="md-back-link" onClick={() => navigate('/delivery')}>
              Home Delivery
            </button>
            <button type="button" className="md-back-link" onClick={handleViewOrders}>
              View Scheduled Orders
            </button>
          </div>
        </div>

        {/* Hero Banner */}
        <section className="md-catering-hero">
          <span className="md-eyebrow">Premium Outdoor & Event Catering</span>
          <h1 className="md-title" style={{ maxWidth: '720px' }}>
            Fresh vegetarian catering for 50+ guests
          </h1>
          <p className="md-subtitle" style={{ maxWidth: '640px', marginBottom: '1.5rem' }}>
            Experience South Indian culinary excellence at your special event. From intimate family gatherings to grand feasts.
          </p>
          <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="md-btn md-btn-primary"
              onClick={() => navigate('/catering/event-details')}
            >
              Start Planning Your Event →
            </button>
            <button
              type="button"
              className="md-btn md-btn-secondary"
              onClick={handleViewOrders}
            >
              View Scheduled Orders
            </button>
          </div>
        </section>

        {/* Why Choose MaitreD */}
        <h2 style={{ fontSize: '1.35rem', marginBottom: '1rem' }}>Why choose MaitreD?</h2>
        <div className="md-grid-cards" style={{ marginBottom: '2rem' }}>
          {[
            { title: 'Advance Booking', desc: 'Secure your preferred slot up to 12 months in advance' },
            { title: 'Customisable Menu', desc: 'Swap dishes, adjust spice levels & add special request notes' },
            { title: 'On-Time Hot Service', desc: 'Guaranteed warm delivery and professional handling' },
            { title: 'Hygiene First', desc: 'Sanitised packaging and contactless service options' },
          ].map((f) => (
            <div key={f.title} className="md-card" style={{ marginTop: 0 }}>
              <span className="md-badge md-badge-gold" style={{ marginBottom: '0.6rem' }}>MaitreD Standard</span>
              <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>{f.title}</h3>
              <p style={{ margin: 0, color: '#b7afa1', fontSize: '0.9rem', lineHeight: 1.5 }}>{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Featured Packages */}
        <h2 style={{ fontSize: '1.35rem', marginBottom: '1rem' }}>Featured Packages</h2>
        <div className="md-grid-cards" style={{ marginBottom: '2rem' }}>
          <div className="md-card md-card-highlight" style={{ marginTop: 0 }}>
            <span className="md-badge md-badge-green" style={{ marginBottom: '0.6rem' }}>Classic Veg</span>
            <h3 style={{ margin: '0 0 0.4rem' }}>Variety Lunch</h3>
            <p style={{ margin: 0, color: '#b7afa1', fontSize: '0.9rem', lineHeight: 1.5 }}>
              Classic spread with rice, kootu, fry & sweet.
            </p>
          </div>
          <div className="md-card md-card-highlight" style={{ marginTop: 0 }}>
            <span className="md-badge md-badge-gold" style={{ marginBottom: '0.6rem' }}>Signature</span>
            <h3 style={{ margin: '0 0 0.4rem' }}>Grand Feast</h3>
            <p style={{ margin: 0, color: '#b7afa1', fontSize: '0.9rem', lineHeight: 1.5 }}>
              Premium drinks, starters, sweets & full service.
            </p>
          </div>
        </div>

        {/* Terms & Conditions */}
        <div className="md-card">
          <h3 className="md-card-title">Customers Kind Attention</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem', color: '#c7bfb2', lineHeight: 1.7, fontSize: '0.92rem' }}>
            <li>This Outdoor Catering Order is booked by M/s. MaitreD Gourmet Bistro, 51, Anna main Road, M.G.R. Nagar, Chennai - 600 078 for necessary execution by them.</li>
            <li>Please Contact 63806 96563 for payment details and other enquiries on this catering order.</li>
            <li>Service time is limited to TWO HOURS only.</li>
            <li>Service will be provided for persons 50 and minimum of charge Rs.1000/-.</li>
            <li>The person who gives the order is responsible for all the utensils brought for service.</li>
            <li>Only the items ordered and brought by us will be served by our staff.</li>
            <li>Changes if any in the menu or cancellation of order should be done only in person, 48 hours before service time.</li>
            <li>Transportation charges will be collected according to the distance of place of serving from our Kodambakkam Branch.</li>
            <li>Orders are not taken over phone.</li>
            <li>Advance should be 50% of the value of the order. Children of any age will also be counted one meal. Full payment to be made 2 days prior to the order.</li>
          </ul>
          <p style={{ margin: '0.85rem 0 0', fontSize: '0.84rem', color: '#df9b34' }}>
            * VAT & Service Tax Applicable
          </p>
        </div>

        {ordersModal && (
          <div className="md-modal-backdrop" onClick={() => setOrdersModal(false)}>
            <div className="md-modal" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0 }}>Scheduled Catering Orders</h3>
                <button type="button" className="md-btn md-btn-secondary" style={{ padding: '0.35rem 0.75rem' }} onClick={() => setOrdersModal(false)}>
                  Close
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                <input
                  type="text"
                  className="md-input"
                  placeholder="Enter Catering Order ID (e.g. 12)"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                />
                <button
                  type="button"
                  className="md-btn md-btn-primary"
                  onClick={() => {
                    if (lookupId.trim()) {
                      setOrdersModal(false);
                      navigate(`/catering/order-details/${lookupId.trim()}`);
                    }
                  }}
                >
                  Open
                </button>
              </div>

              {ordersError && <div className="md-alert md-alert-error">{ordersError}</div>}
              {loadingOrders ? (
                <p>Loading your catering orders...</p>
              ) : cateringOrders.length === 0 ? (
                <p style={{ color: '#b7afa1' }}>No scheduled catering orders found for this account. You can look up an order by its ID above.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {cateringOrders.map((ord) => (
                    <div key={ord.id} className="md-card" style={{ padding: '1rem', marginTop: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>Order #{ord.id} — {ord.event_name || ord.package_name}</strong>
                        <span className="md-badge md-badge-gold">{ord.order_status}</span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: '#b7afa1', margin: '0.35rem 0 0.75rem' }}>
                        {ord.event_date} • {ord.guest_count} Guests • Total ₹{ord.total_amount}
                      </div>
                      <button
                        type="button"
                        className="md-btn md-btn-secondary"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
                        onClick={() => {
                          setOrdersModal(false);
                          navigate(`/catering/order-details/${ord.id}`);
                        }}
                      >
                        View Details / Pay Balance
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
