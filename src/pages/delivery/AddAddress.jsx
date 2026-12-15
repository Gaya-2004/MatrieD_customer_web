import React, { useState, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL, GOOGLE_MAPS_API_KEY } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useAddressStore } from '../../store/useAddressStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { customerApi } from '../../services/apiService';
import { checkDeliveryCoverage, calculateDeliveryFee } from '../../utils/deliveryArea';
import '../../styles/deliveryCatering.css';

export default function AddAddress() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = location.state?.returnTo || '/delivery';

  const { phone, customerId, customerName } = useAuthStore();
  const { addAddress, addresses, setSelectedDeliveryAddress } = useAddressStore();
  const { selectedOutlet, setSelectedOutlet } = useRestaurantStore();

  const [addressType, setAddressType] = useState('Home');
  const [flat, setFlat] = useState('');
  const [floor, setFloor] = useState('');
  const [building, setBuilding] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Chennai');
  const [pincode, setPincode] = useState('600001');
  const [contactName, setContactName] = useState(customerName || sessionStorage.getItem('customer_name') || '');
  const [contactPhone, setContactPhone] = useState(phone || sessionStorage.getItem('customer_phone') || '');
  const [fullAddress, setFullAddress] = useState('');

  const [coords, setCoords] = useState({ latitude: 13.0210, longitude: 80.1614 });
  const [hasConfirmedLocation, setHasConfirmedLocation] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [coverageModal, setCoverageModal] = useState(null);
  const debounceRef = useRef(null);

  const liveCoverage = useMemo(
    () => checkDeliveryCoverage(coords.latitude, coords.longitude, selectedOutlet),
    [coords.latitude, coords.longitude, selectedOutlet]
  );

  const estimatedFee = useMemo(
    () => (hasConfirmedLocation ? calculateDeliveryFee(liveCoverage.distanceKm) : 100),
    [hasConfirmedLocation, liveCoverage.distanceKm]
  );

  const handleSearch = (text) => {
    setSearchQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.trim().length < 3) {
      setSearchResults([]);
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
          if (data.status === 'OK' && Array.isArray(data.predictions)) {
            setSearchResults(data.predictions);
            return;
          }
        }
        setSearchResults([]);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  };

  const handleSelectPrediction = async (pred) => {
    setSearchQuery(pred.description);
    setFullAddress(pred.description);
    setSearchResults([]);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/public/maps/geocode?address=${encodeURIComponent(pred.description)}`
      );
      if (res.ok) {
        const data = await res.json();
        const loc = data?.results?.[0]?.geometry?.location;
        if (loc?.lat && loc?.lng) {
          setCoords({ latitude: Number(loc.lat), longitude: Number(loc.lng) });
          setHasConfirmedLocation(true);
          return;
        }
      }
    } catch { /* fallback below */ }

    // If backend geocode proxy wasn't available, mark outlet-area coords if user confirms address
    setHasConfirmedLocation(true);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser. Please search or enter your address.');
      return;
    }
    setIsLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ latitude, longitude });
        setHasConfirmedLocation(true);

        try {
          const res = await fetch(
            `${API_BASE_URL}/api/v1/public/maps/geocode?address=${latitude},${longitude}`
          );
          if (res.ok) {
            const data = await res.json();
            const first = data?.results?.[0];
            if (first?.formatted_address) {
              setFullAddress(first.formatted_address);
            }
          }
        } catch {
          if (!fullAddress) {
            setFullAddress(`Pinned Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
          }
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        setError(err.message || 'Unable to detect location. Please allow location access or type your address.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');

    const composed = [flat, floor, building, landmark, fullAddress]
      .filter((s) => s && s.trim())
      .join(', ');
    const finalAddress = fullAddress.trim() || composed;

    if (!finalAddress) {
      setError('Please enter your complete delivery address.');
      return;
    }

    if (contactPhone && !/^\d{10}$/.test(contactPhone.replace(/\D/g, '').slice(-10))) {
      setError('Please enter a valid 10-digit contact phone number.');
      return;
    }

    const coverage = checkDeliveryCoverage(coords.latitude, coords.longitude, selectedOutlet);
    if (hasConfirmedLocation && !coverage.isEligible) {
      setCoverageModal(coverage);
      return;
    }

    setIsSaving(true);
    const localId = Date.now();
    const payload = {
      id: localId,
      type: addressType,
      address: finalAddress,
      full_address: finalAddress,
      latitude: coords.latitude,
      longitude: coords.longitude,
      flat_house_no: flat || 'N/A',
      floor: floor || '',
      building_apartment_name: building || '',
      landmark: landmark || '',
      contact_name: contactName || 'Customer',
      contact_phone: contactPhone || '',
      city: city || 'Chennai',
      state: 'Tamil Nadu',
      pincode: pincode || '600001',
      isDefault: addresses.length === 0,
    };

    try {
      if (customerId) {
        const resp = await customerApi.addAddress(customerId, {
          address_type: addressType,
          flat_house_no: flat || 'N/A',
          floor: floor || null,
          building_apartment_name: building || null,
          landmark: landmark || null,
          full_address: finalAddress,
          latitude: coords.latitude,
          longitude: coords.longitude,
          city: city || 'Chennai',
          state: 'Tamil Nadu',
          pincode: pincode || '600001',
          contact_name: contactName || 'Customer',
          contact_phone: contactPhone || '',
          is_default: addresses.length === 0,
        });
        const savedId = resp?.address?.id || resp?.id || localId;
        payload.id = savedId;
      }

      if (contactName) sessionStorage.setItem('customer_name', contactName);
      if (contactPhone) sessionStorage.setItem('customer_phone', contactPhone);

      addAddress(payload);
      setSelectedDeliveryAddress(finalAddress, payload.id);
      navigate(returnTo);
    } catch (err) {
      setError(err.message || 'Unable to save address. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate(-1)}>
            ← Back
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Delivery Address</span>
          <h1 className="md-title">Add Delivery Address</h1>
          <p className="md-subtitle">
            Pin your location or search your street. We deliver within 20 km of {selectedOutlet?.name || 'MaitreD'}.
          </p>
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <div className="md-grid-2">
          <form className="md-card" onSubmit={handleSave}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <h2 className="md-card-title" style={{ margin: 0 }}>Address & Contact Details</h2>
              <button
                type="button"
                className="md-btn md-btn-secondary"
                onClick={handleDetectLocation}
                disabled={isLocating}
              >
                {isLocating ? 'Detecting...' : 'Use Current Location'}
              </button>
            </div>

            <div className="md-field full" style={{ marginBottom: '1rem' }}>
              <label className="md-label">Search Street / Area</label>
              <div className="md-autocomplete-wrap">
                <input
                  type="text"
                  className="md-input"
                  placeholder="Search area, street, or landmark..."
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                />
                {isSearching && (
                  <div style={{ fontSize: '0.8rem', color: '#b7afa1', marginTop: '0.35rem' }}>
                    Searching locations...
                  </div>
                )}
                {searchResults.length > 0 && (
                  <div className="md-autocomplete-list">
                    {searchResults.map((pred) => (
                      <div
                        key={pred.place_id}
                        className="md-autocomplete-item"
                        onClick={() => handleSelectPrediction(pred)}
                      >
                        {pred.description}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="md-field full" style={{ marginBottom: '1rem' }}>
              <label className="md-label">Address Type</label>
              <div className="md-pill-group">
                {['Home', 'Work', 'Other'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`md-pill ${addressType === type ? 'selected' : ''}`}
                    onClick={() => setAddressType(type)}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="md-form-grid">
              <div className="md-field">
                <label className="md-label">Flat / House No.</label>
                <input
                  type="text"
                  className="md-input"
                  placeholder="e.g. Flat 402"
                  value={flat}
                  onChange={(e) => setFlat(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Floor (Optional)</label>
                <input
                  type="text"
                  className="md-input"
                  placeholder="e.g. 4th Floor"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Building / Apartment / Street</label>
                <input
                  type="text"
                  className="md-input"
                  placeholder="e.g. Maple Heights"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Landmark</label>
                <input
                  type="text"
                  className="md-input"
                  placeholder="e.g. Near Main Park"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">City</label>
                <input
                  type="text"
                  className="md-input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Pincode</label>
                <input
                  type="text"
                  className="md-input"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Contact Name</label>
                <input
                  type="text"
                  className="md-input"
                  placeholder="Receiver's name"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </div>
              <div className="md-field">
                <label className="md-label">Contact Phone</label>
                <input
                  type="tel"
                  className="md-input"
                  placeholder="10-digit mobile number"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </div>
              <div className="md-field full">
                <label className="md-label">Complete Address *</label>
                <textarea
                  rows={3}
                  className="md-textarea"
                  placeholder="Full delivery address"
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: '1.5rem' }}>
              <button type="submit" className="md-btn md-btn-primary md-btn-block" disabled={isSaving}>
                {isSaving ? 'Saving Address...' : 'Save Address & Continue'}
              </button>
            </div>
          </form>

          {/* Right side: Coverage & Map Preview */}
          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h3 className="md-card-title">Delivery Coverage Check</h3>
              {GOOGLE_MAPS_API_KEY ? (
                <img
                  src={`https://maps.googleapis.com/maps/api/staticmap?center=${coords.latitude},${coords.longitude}&zoom=15&size=600x280&markers=color:orange%7C${coords.latitude},${coords.longitude}&key=${GOOGLE_MAPS_API_KEY}`}
                  alt="Delivery location map"
                  style={{ width: '100%', height: '200px', objectFit: 'cover', borderRadius: '12px', marginBottom: '1rem' }}
                />
              ) : (
                <div style={{ padding: '1rem', borderRadius: '12px', background: 'rgba(255,255,255,0.04)', marginBottom: '1rem', fontSize: '0.88rem', color: '#b7afa1' }}>
                  Coordinates: {coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)}
                </div>
              )}

              <div className={`md-alert ${liveCoverage.isEligible ? 'md-alert-success' : 'md-alert-warning'}`}>
                <strong>{liveCoverage.title}</strong>
                <div style={{ marginTop: '0.25rem' }}>{liveCoverage.message}</div>
              </div>

              <div className="md-bill-row">
                <span>Outlet</span>
                <strong>{selectedOutlet?.name || 'MaitreD Restaurant'}</strong>
              </div>
              <div className="md-bill-row">
                <span>Estimated Distance</span>
                <strong>{Number.isFinite(liveCoverage.distanceKm) ? `${liveCoverage.distanceKm} km` : '—'}</strong>
              </div>
              <div className="md-bill-row">
                <span>Estimated Delivery Fee</span>
                <strong>₹{estimatedFee}</strong>
              </div>
            </div>
          </aside>
        </div>

        {coverageModal && (
          <div className="md-modal-backdrop" onClick={() => setCoverageModal(null)}>
            <div className="md-modal" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ marginTop: 0, color: '#f4be5e' }}>{coverageModal.title}</h3>
              <p style={{ color: '#ded6c8', lineHeight: 1.5 }}>{coverageModal.message}</p>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
                {coverageModal.alternateBranch?.isEligible && (
                  <button
                    type="button"
                    className="md-btn md-btn-primary"
                    onClick={() => {
                      setSelectedOutlet({
                        id: String(coverageModal.alternateBranch.restaurant_id),
                        restaurant_id: coverageModal.alternateBranch.restaurant_id,
                        name: coverageModal.alternateBranch.name,
                      });
                      setCoverageModal(null);
                    }}
                  >
                    Switch to {coverageModal.alternateBranch.name}
                  </button>
                )}
                <button type="button" className="md-btn md-btn-secondary" onClick={() => setCoverageModal(null)}>
                  Adjust Location
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
