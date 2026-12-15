import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];

export default function CateringCustomiseMenu() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const auth = useAuthStore();

  const {
    sessionId,
    restaurantId,
    restaurantName,
    packageCode,
    packageName,
    packagePrice,
    guestCount,
    eventName,
    date,
    time,
    serviceType,
    address,
  } = state;

  const guests = parseInt(guestCount || '50', 10);
  const basePrice = parseFloat(packagePrice || '0');

  const [categories, setCategories] = useState([]);
  const [customizations, setCustomizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [swapTarget, setSwapTarget] = useState(null);
  const [swapOptions, setSwapOptions] = useState([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addOptions, setAddOptions] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
  };

  useEffect(() => {
    if (!sessionId || !packageCode) {
      navigate('/catering/choose-package', { replace: true });
    }
  }, [sessionId, packageCode, navigate]);

  const fetchCustomizations = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations`, {
        headers: authHeaders,
      });
      if (res.ok) {
        const data = await res.json();
        setCustomizations(Array.isArray(data) ? data : []);
      }
    } catch { /* ignore */ }
  }, [sessionId, auth.token]);

  useEffect(() => {
    if (!packageCode) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/public/catering/packages/${encodeURIComponent(packageCode)}/items`
        );
        const data = await res.json();
        setCategories(data.categories || []);
        await fetchCustomizations();
      } catch {
        setError('Failed to load package menu items.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [packageCode, fetchCustomizations]);

  const openSwapModal = async (item) => {
    setSwapTarget(item);
    setSwapOptions([]);
    setLoadingOptions(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/items/${item.id}/swap-options`, {
        headers: authHeaders,
      });
      const data = await res.json();
      const seen = new Set();
      const unique = (data.options || []).filter((opt) => {
        if (seen.has(opt.name)) return false;
        seen.add(opt.name);
        return true;
      });
      setSwapOptions(unique);
    } catch {
      setSwapOptions([]);
    } finally {
      setLoadingOptions(false);
    }
  };

  const openAddModal = async () => {
    setAddModalOpen(true);
    setLoadingOptions(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/items/add-options`, {
        headers: authHeaders,
      });
      const data = await res.json();
      setAddOptions(data.options || []);
    } catch {
      setAddOptions([]);
    } finally {
      setLoadingOptions(false);
    }
  };

  const applySwap = async (option) => {
    if (!swapTarget) return;
    setSaving(true);
    setError('');
    try {
      const existing = customizations.find((c) => c.original_item_id === swapTarget.id);
      if (existing) {
        await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations/${existing.id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
      }
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action_type: 'REPLACE',
          original_item_id: swapTarget.id,
          new_item_id: option.id,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to swap item');
      }
      await fetchCustomizations();
      setSwapTarget(null);
    } catch (e) {
      setError(e.message || 'Failed to apply swap.');
    } finally {
      setSaving(false);
    }
  };

  const applyAdd = async (option) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action_type: 'ADD',
          new_item_id: option.id,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to add item');
      }
      await fetchCustomizations();
      setAddModalOpen(false);
    } catch (e) {
      setError(e.message || 'Failed to add item.');
    } finally {
      setSaving(false);
    }
  };

  const applyRemove = async (item) => {
    setError('');
    try {
      const existing = customizations.find((c) => c.original_item_id === item.id);
      if (existing) {
        await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations/${existing.id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
      }
      const res = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action_type: 'REMOVE',
          original_item_id: item.id,
        }),
      });
      if (!res.ok) throw new Error('Failed to remove item');
      await fetchCustomizations();
    } catch (e) {
      setError(e.message || 'Failed to remove item.');
    }
  };

  const revertCustomization = async (custId) => {
    try {
      await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/customizations/${custId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      await fetchCustomizations();
    } catch {
      setError('Failed to undo customization.');
    }
  };

  const totalAdjustment = customizations.reduce(
    (sum, s) => sum + (Number(s.price_adjustment_per_person) || 0) * guests,
    0
  );
  const addedItems = customizations.filter((c) => c.action_type === 'ADD');

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/catering/choose-package')}>
            ← Back to Packages
          </button>
          <button type="button" className="md-btn md-btn-secondary" onClick={openAddModal}>
            + Add Extra Dish
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 3 of 6 • Customise Menu</span>
          <h1 className="md-title">{packageName || 'Customise Your Menu'}</h1>
          <p className="md-subtitle">Swap, remove, or add dishes for {guests} guests.</p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx <= 2 ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <div className="md-grid-2">
          <div>
            {loading ? (
              <div className="md-card">Loading package menu...</div>
            ) : (
              categories.map((cat) => (
                <div key={cat.name} className="md-card">
                  <h2 className="md-card-title">{cat.name}</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {cat.items.map((item) => {
                      const cust = customizations.find((c) => c.original_item_id === item.id);
                      const isRemoved = cust?.action_type === 'REMOVE';
                      const isReplaced = cust?.action_type === 'REPLACE';
                      return (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '1rem',
                            padding: '0.75rem 1rem',
                            borderRadius: '12px',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid rgba(255,255,255,0.07)',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, textDecoration: isRemoved ? 'line-through' : 'none', color: isRemoved ? '#8c8376' : '#fff' }}>
                              {isReplaced ? cust.new_item_name : item.name}
                            </div>
                            {isReplaced && (
                              <div style={{ fontSize: '0.82rem', color: '#f4be5e' }}>
                                Swapped from {item.name} ({cust.price_adjustment_per_person >= 0 ? '+' : ''}₹{cust.price_adjustment_per_person}/plate)
                              </div>
                            )}
                            {isRemoved && <div style={{ fontSize: '0.82rem', color: '#fca5a5' }}>Removed</div>}
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {cust ? (
                              <button
                                type="button"
                                className="md-btn md-btn-secondary"
                                style={{ padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}
                                onClick={() => revertCustomization(cust.id)}
                              >
                                Undo
                              </button>
                            ) : (
                              <>
                                {item.is_swappable && (
                                  <button
                                    type="button"
                                    className="md-btn md-btn-secondary"
                                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}
                                    onClick={() => openSwapModal(item)}
                                  >
                                    Swap
                                  </button>
                                )}
                                {item.is_removable && (
                                  <button
                                    type="button"
                                    className="md-btn md-btn-danger"
                                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}
                                    onClick={() => applyRemove(item)}
                                  >
                                    Remove
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}

            {addedItems.length > 0 && (
              <div className="md-card">
                <h2 className="md-card-title">Added Extra Dishes</h2>
                {addedItems.map((c) => (
                  <div key={c.id} className="md-bill-row">
                    <span>{c.new_item_name} (+₹{c.price_adjustment_per_person}/plate)</span>
                    <button
                      type="button"
                      className="md-btn md-btn-danger"
                      style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                      onClick={() => revertCustomization(c.id)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Menu Estimate</h2>
              <div className="md-bill-row">
                <span>Package ({guests} × ₹{basePrice})</span>
                <span>₹{(basePrice * guests).toLocaleString('en-IN')}</span>
              </div>
              <div className="md-bill-row">
                <span>Customisations</span>
                <span>{totalAdjustment >= 0 ? '+' : ''}₹{totalAdjustment.toLocaleString('en-IN')}</span>
              </div>
              <div className="md-bill-divider" />
              <div className="md-bill-total">
                <span>Menu Subtotal</span>
                <span style={{ color: '#f4be5e' }}>₹{(basePrice * guests + totalAdjustment).toLocaleString('en-IN')}</span>
              </div>

              <button
                type="button"
                className="md-btn md-btn-primary md-btn-block"
                style={{ marginTop: '1.25rem' }}
                onClick={() =>
                  navigate('/catering/add-extras', {
                    state: {
                      sessionId,
                      restaurantId,
                      restaurantName,
                      packageName,
                      guestCount: String(guests),
                      eventName,
                      date,
                      time,
                      serviceType,
                      address,
                    },
                  })
                }
              >
                Continue to Add Extras →
              </button>
            </div>
          </aside>
        </div>

        {/* Swap Modal */}
        {swapTarget && (
          <div className="md-modal-backdrop" onClick={() => setSwapTarget(null)}>
            <div className="md-modal" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ marginTop: 0 }}>Swap "{swapTarget.name}"</h3>
              {loadingOptions ? (
                <p>Loading swap options...</p>
              ) : swapOptions.length === 0 ? (
                <p style={{ color: '#b7afa1' }}>No swap options available for this item.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {swapOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="md-btn md-btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      disabled={saving}
                      onClick={() => applySwap(opt)}
                    >
                      <span>{opt.name}</span>
                      <span style={{ color: '#f4be5e' }}>
                        {opt.price_change_per_person >= 0 ? '+' : ''}₹{opt.price_change_per_person}/plate
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Add Extra Modal */}
        {addModalOpen && (
          <div className="md-modal-backdrop" onClick={() => setAddModalOpen(false)}>
            <div className="md-modal" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ marginTop: 0 }}>Add Extra Dish</h3>
              {loadingOptions ? (
                <p>Loading extra dishes...</p>
              ) : addOptions.length === 0 ? (
                <p style={{ color: '#b7afa1' }}>No extra dishes available.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {addOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="md-btn md-btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      disabled={saving}
                      onClick={() => applyAdd(opt)}
                    >
                      <span>{opt.name}</span>
                      <span style={{ color: '#f4be5e' }}>+₹{opt.price_change_per_person}/plate</span>
                    </button>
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
