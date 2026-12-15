import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useCateringSessionStore } from '../../store/useCateringSessionStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];
const TABS = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Evening Tiffin'];
const TAB_KEYWORDS = {
  All: [],
  Breakfast: ['breakfast', 'idly', 'idli', 'dosa', 'vada', 'upma', 'pongal', 'poori'],
  Lunch: ['lunch', 'rice', 'variety'],
  Dinner: ['dinner', 'feast', 'grand', 'special'],
  'Evening Tiffin': ['tiffin', 'evening', 'snack', 'tea'],
};

export default function CateringChoosePackage() {
  const navigate = useNavigate();
  const auth = useAuthStore();
  const { selectedOutlet } = useRestaurantStore();
  const catering = useCateringSessionStore();

  const [activeTab, setActiveTab] = useState('All');
  const [packages, setPackages] = useState([]);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [modalPackage, setModalPackage] = useState(null);
  const [modalCategories, setModalCategories] = useState([]);
  const [loadingModal, setLoadingModal] = useState(false);

  const loadPackages = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/packages`);
      if (!res.ok) throw new Error('Failed to load catering packages.');
      const data = await res.json();
      setPackages(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message || 'Unable to load packages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPackages();
  }, []);

  const openItemsModal = async (pkg) => {
    setModalPackage(pkg);
    setLoadingModal(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/packages/${encodeURIComponent(pkg.code)}/items`);
      if (res.ok) {
        const data = await res.json();
        setModalCategories(data.categories || []);
      } else {
        setModalCategories([]);
      }
    } catch {
      setModalCategories([]);
    } finally {
      setLoadingModal(false);
    }
  };

  const filteredPackages =
    activeTab === 'All'
      ? packages
      : packages.filter((pkg) => {
          const kws = TAB_KEYWORDS[activeTab] || [];
          const lower = (pkg.name || '').toLowerCase();
          return kws.some((k) => lower.includes(k));
        });

  const handleProceed = async () => {
    if (!selectedPackage) return;
    setCreating(true);
    setError('');
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
      };
      const effectiveRestaurantId =
        Number(catering.restaurantId) ||
        Number(selectedOutlet?.restaurant_id || selectedOutlet?.id) ||
        1;
      const guestCountNum = parseInt(catering.guestCount || '50', 10);

      const createRes = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customer_id: auth.customerId || 1,
          restaurant_id: effectiveRestaurantId,
          package_code: selectedPackage,
          guest_count: guestCountNum,
        }),
      });

      if (!createRes.ok) {
        const err = await createRes.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to create catering session.');
      }

      const sessionData = await createRes.json();
      const sessionId = sessionData.id || sessionData.session_id;

      await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/event`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          restaurant_id: effectiveRestaurantId,
          event_name: catering.eventName,
          event_date: catering.date,
          serving_time: catering.time,
          occasion: catering.occasion,
          service_type: catering.serviceType,
        }),
      });

      const pkgObj = packages.find((p) => p.code === selectedPackage);

      navigate('/catering/customise-menu', {
        state: {
          sessionId: String(sessionId),
          restaurantId: String(effectiveRestaurantId),
          restaurantName: catering.restaurantName || selectedOutlet?.name || 'MaitreD',
          packageCode: selectedPackage,
          packageName: pkgObj?.name || selectedPackage,
          packagePrice: String(pkgObj?.price || 0),
          guestCount: String(guestCountNum),
          eventName: catering.eventName,
          date: catering.date,
          time: catering.time,
          serviceType: catering.serviceType,
          address: catering.address,
        },
      });
    } catch (e) {
      setError(e.message || 'Failed to start catering session.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/catering/event-details')}>
            ← Back to Event Details
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 2 of 6 • Choose Package</span>
          <h1 className="md-title">Select a Catering Package</h1>
          <p className="md-subtitle">
            {catering.eventName || 'Your Event'} • {catering.guestCount} Guests • {catering.date}
          </p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx <= 1 ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <div className="md-pill-group" style={{ marginBottom: '1.5rem' }}>
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              className={`md-pill ${activeTab === t ? 'selected' : ''}`}
              onClick={() => setActiveTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="md-card">Loading catering packages...</div>
        ) : filteredPackages.length === 0 ? (
          <div className="md-card">No packages found for this category.</div>
        ) : (
          <div className="md-grid-cards">
            {filteredPackages.map((pkg) => {
              const isSelected = selectedPackage === pkg.code;
              return (
                <div
                  key={pkg.code}
                  className={`md-card ${isSelected ? 'md-card-highlight' : ''}`}
                  style={{ marginTop: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{pkg.name}</h3>
                      <strong style={{ color: '#f4be5e', fontSize: '1.1rem' }}>₹{pkg.price}/plate</strong>
                    </div>
                    <p style={{ margin: '0.45rem 0', fontSize: '0.84rem', color: '#a89f91' }}>
                      Min. order: {pkg.minimum_order_quantity || 50} guests
                    </p>
                    {pkg.items_summary && (
                      <p style={{ margin: '0.5rem 0 0', fontSize: '0.88rem', color: '#ded6c8', lineHeight: 1.5 }}>
                        {pkg.items_summary}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.6rem' }}>
                    <button
                      type="button"
                      className="md-btn md-btn-secondary"
                      style={{ flex: 1, padding: '0.6rem 0.9rem' }}
                      onClick={() => openItemsModal(pkg)}
                    >
                      View Items
                    </button>
                    <button
                      type="button"
                      className={`md-btn ${isSelected ? 'md-btn-primary' : 'md-btn-secondary'}`}
                      style={{ flex: 1, padding: '0.6rem 0.9rem' }}
                      onClick={() => setSelectedPackage(pkg.code)}
                    >
                      {isSelected ? 'Selected ✓' : 'Select'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
          <button
            type="button"
            className="md-btn md-btn-primary"
            disabled={!selectedPackage || creating}
            onClick={handleProceed}
          >
            {creating ? 'Creating Session...' : 'Customise Menu →'}
          </button>
        </div>

        {modalPackage && (
          <div className="md-modal-backdrop" onClick={() => setModalPackage(null)}>
            <div className="md-modal" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0 }}>{modalPackage.name} — Included Items</h3>
                <button type="button" className="md-btn md-btn-secondary" style={{ padding: '0.35rem 0.75rem' }} onClick={() => setModalPackage(null)}>
                  Close
                </button>
              </div>
              {loadingModal ? (
                <p>Loading package items...</p>
              ) : modalCategories.length === 0 ? (
                <p style={{ color: '#b7afa1' }}>No item breakdown available.</p>
              ) : (
                modalCategories.map((cat) => (
                  <div key={cat.name} style={{ marginBottom: '1rem' }}>
                    <h4 style={{ margin: '0 0 0.4rem', color: '#f4be5e' }}>{cat.name}</h4>
                    <ul style={{ margin: 0, paddingLeft: '1.2rem', color: '#ded6c8', lineHeight: 1.6 }}>
                      {cat.items.map((it) => (
                        <li key={it.id}>{it.name}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
