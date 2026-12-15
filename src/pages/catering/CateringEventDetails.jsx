import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useCateringSessionStore } from '../../store/useCateringSessionStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useAddressStore } from '../../store/useAddressStore';
import { restaurantApi } from '../../services/apiService';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];
const OCCASIONS = ['Wedding / Reception', 'Birthday Party', 'Corporate Event', 'Housewarming', 'Engagement', 'Festival / Pooja', 'Other'];
const SERVICE_TYPES = ['Delivery Only', 'Buffet Service', 'Full Service Staffing'];

export default function CateringEventDetails() {
  const navigate = useNavigate();
  const { selectedOutlet } = useRestaurantStore();
  const { customerName: authName, phone: authPhone } = useAuthStore();
  const { addresses } = useAddressStore();

  const {
    orderType,
    eventName,
    date,
    time,
    occasion,
    guestCount,
    serviceType,
    address,
    customerName,
    customerPhone,
    specialRequirements,
    restaurantId,
    restaurantName,
    setOrderType,
    setRestaurant,
    setEventDetails,
  } = useCateringSessionStore();

  const [outlets, setOutlets] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef(null);

  useEffect(() => {
    restaurantApi
      .getRestaurants()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setOutlets(list);
      })
      .catch(() => {});

    if (!customerName && (authName || sessionStorage.getItem('customer_name'))) {
      setEventDetails({ customerName: authName || sessionStorage.getItem('customer_name') || '' });
    }
    if (!customerPhone && (authPhone || sessionStorage.getItem('customer_phone'))) {
      setEventDetails({ customerPhone: authPhone || sessionStorage.getItem('customer_phone') || '' });
    }
    if (!restaurantId && selectedOutlet) {
      setRestaurant(Number(selectedOutlet.restaurant_id || selectedOutlet.id || 1), selectedOutlet.name);
    }
  }, []);

  const handleAddressSearch = (text) => {
    setEventDetails({ address: text });
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!text || text.trim().length < 3) {
      setPredictions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/public/maps/autocomplete?input=${encodeURIComponent(text.trim())}`
        );
        if (res.ok) {
          const data = await res.json();
          setPredictions(data.status === 'OK' && Array.isArray(data.predictions) ? data.predictions : []);
        } else {
          setPredictions([]);
        }
      } catch {
        setPredictions([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`${API_BASE_URL}/api/v1/public/maps/geocode?address=${latitude},${longitude}`);
          if (res.ok) {
            const data = await res.json();
            const formatted = data?.results?.[0]?.formatted_address;
            if (formatted) setEventDetails({ address: formatted });
          }
        } catch {
          setEventDetails({ address: `Lat ${latitude.toFixed(4)}, Lng ${longitude.toFixed(4)}` });
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        setError(err.message || 'Could not detect location.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleNext = (e) => {
    e.preventDefault();
    setError('');

    const missing = [];
    if (!eventName.trim()) missing.push('Event Name');
    if (!date.trim()) missing.push('Event Date');
    if (!time.trim()) missing.push('Serving Time');
    if (!occasion.trim()) missing.push('Occasion');
    if (!address.trim()) missing.push('Event Delivery Address');
    if (missing.length > 0) {
      setError(`Please fill in: ${missing.join(', ')}`);
      return;
    }

    const guests = parseInt(guestCount, 10);
    if (isNaN(guests) || guests < 10) {
      setError('Please enter a valid guest count (minimum 10 for Party Order, 50 for Catering Order).');
      return;
    }
    if (orderType === 'Catering Order' && guests < 50) {
      setError('Bulk Catering requires a minimum of 50 guests. Switch to Party Order for smaller gatherings.');
      return;
    }

    if (customerName) sessionStorage.setItem('customer_name', customerName.trim());
    if (customerPhone) sessionStorage.setItem('customer_phone', customerPhone.trim());

    navigate('/catering/choose-package');
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/catering')}>
            ← Back to Catering
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 1 of 6 • Event Details</span>
          <h1 className="md-title">Plan Your Catering Event</h1>
          <p className="md-subtitle">Tell us about your event, guest count, and venue location.</p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx === 0 ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <form className="md-card" onSubmit={handleNext}>
          {/* Order Type */}
          <div className="md-field full" style={{ marginBottom: '1.25rem' }}>
            <label className="md-label">Order Category</label>
            <div className="md-pill-group">
              {['Catering Order', 'Party Order'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`md-pill ${orderType === type ? 'selected' : ''}`}
                  onClick={() => setOrderType(type)}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="md-form-grid">
            <div className="md-field">
              <label className="md-label">Event Name *</label>
              <input
                type="text"
                className="md-input"
                placeholder="e.g. Arjun's Reception Dinner"
                value={eventName}
                onChange={(e) => setEventDetails({ eventName: e.target.value })}
                required
              />
            </div>

            <div className="md-field">
              <label className="md-label">Occasion *</label>
              <select
                className="md-select"
                value={occasion}
                onChange={(e) => setEventDetails({ occasion: e.target.value })}
                required
              >
                <option value="">Select occasion</option>
                {OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>{occ}</option>
                ))}
              </select>
            </div>

            <div className="md-field">
              <label className="md-label">Event Date *</label>
              <input
                type="date"
                className="md-input"
                min={new Date().toISOString().split('T')[0]}
                value={date}
                onChange={(e) => setEventDetails({ date: e.target.value })}
                required
              />
            </div>

            <div className="md-field">
              <label className="md-label">Serving Time *</label>
              <input
                type="text"
                className="md-input"
                placeholder="e.g. 12:30 PM"
                value={time}
                onChange={(e) => setEventDetails({ time: e.target.value })}
                required
              />
            </div>

            <div className="md-field">
              <label className="md-label">Number of Guests *</label>
              <input
                type="number"
                min={orderType === 'Catering Order' ? 50 : 10}
                className="md-input"
                value={guestCount}
                onChange={(e) => setEventDetails({ guestCount: e.target.value })}
                required
              />
            </div>

            <div className="md-field">
              <label className="md-label">Service Type</label>
              <select
                className="md-select"
                value={serviceType}
                onChange={(e) => setEventDetails({ serviceType: e.target.value })}
              >
                {SERVICE_TYPES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {outlets.length > 0 && (
              <div className="md-field full">
                <label className="md-label">Fulfilling Outlet</label>
                <select
                  className="md-select"
                  value={restaurantId || ''}
                  onChange={(e) => {
                    const found = outlets.find((o) => String(o.id || o.restaurant_id) === e.target.value);
                    setRestaurant(Number(e.target.value), found?.name || restaurantName);
                  }}
                >
                  {outlets.map((o) => {
                    const id = o.restaurant_id || o.id;
                    return (
                      <option key={id} value={id}>
                        {o.name} {o.address ? `— ${o.address}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="md-field">
              <label className="md-label">Contact Name</label>
              <input
                type="text"
                className="md-input"
                placeholder="Your full name"
                value={customerName}
                onChange={(e) => setEventDetails({ customerName: e.target.value })}
              />
            </div>

            <div className="md-field">
              <label className="md-label">Contact Phone</label>
              <input
                type="tel"
                className="md-input"
                placeholder="10-digit mobile number"
                value={customerPhone}
                onChange={(e) => setEventDetails({ customerPhone: e.target.value })}
              />
            </div>

            <div className="md-field full">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label className="md-label">Event Venue / Delivery Address *</label>
                <button
                  type="button"
                  className="md-btn md-btn-secondary"
                  style={{ padding: '0.35rem 0.8rem', fontSize: '0.82rem' }}
                  onClick={handleDetectLocation}
                  disabled={isLocating}
                >
                  {isLocating ? 'Detecting...' : 'Detect Location'}
                </button>
              </div>

              {addresses.length > 0 && (
                <div className="md-pill-group" style={{ marginBottom: '0.45rem' }}>
                  {addresses.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="md-pill"
                      onClick={() => setEventDetails({ address: a.full_address || a.address })}
                    >
                      Use {a.type}: {(a.full_address || a.address).slice(0, 28)}...
                    </button>
                  ))}
                </div>
              )}

              <div className="md-autocomplete-wrap">
                <input
                  type="text"
                  className="md-input"
                  placeholder="Enter venue address or search area..."
                  value={address}
                  onChange={(e) => handleAddressSearch(e.target.value)}
                  required
                />
                {isSearching && (
                  <div style={{ fontSize: '0.8rem', color: '#b7afa1', marginTop: '0.3rem' }}>Searching...</div>
                )}
                {predictions.length > 0 && (
                  <div className="md-autocomplete-list">
                    {predictions.map((p) => (
                      <div
                        key={p.place_id}
                        className="md-autocomplete-item"
                        onClick={() => {
                          setEventDetails({ address: p.description });
                          setPredictions([]);
                        }}
                      >
                        {p.description}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="md-field full">
              <label className="md-label">Special Requirements / Notes (Optional)</label>
              <textarea
                rows={2}
                className="md-textarea"
                placeholder="Dietary preferences, Jain options, spice levels, or setup notes..."
                value={specialRequirements}
                onChange={(e) => setEventDetails({ specialRequirements: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
            <button type="submit" className="md-btn md-btn-primary">
              Continue to Choose Package →
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
