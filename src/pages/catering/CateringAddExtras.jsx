import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];

const TIFFIN_PACKAGES = [
  { id: 'tiffin-1', name: 'Evening Tiffin 1', description: 'Sweet, Karam, Coffee', pricePerPerson: 135, addonType: 'TIFFIN', pricingType: 'PER_PERSON' },
  { id: 'tiffin-2', name: 'Evening Tiffin 2', description: 'Sweet, Rava Khizaali, Chutney, Sambar, Coffee', pricePerPerson: 150, addonType: 'TIFFIN', pricingType: 'PER_PERSON' },
  { id: 'tiffin-3', name: 'Evening Tiffin 3', description: 'Sweet, Rava Khizaali, Bonda, Chutney, Special Chutney, Sambar, Coffee', pricePerPerson: 160, addonType: 'TIFFIN', pricingType: 'PER_PERSON' },
];

const SERVICE_ADDONS = [
  { id: 'spot-prep', name: 'Spot Preparation', description: 'Rs. 1,250', unitPrice: 1250, addonType: 'SERVICE', pricingType: 'FLAT' },
  { id: 'full-service', name: 'Full Service Staffing', description: 'Quote pending', unitPrice: 0, addonType: 'SERVICE', pricingType: 'FLAT', quoteOnly: true },
  { id: 'mineral-water', name: 'Mineral Water (250ml bottles)', description: 'Rs. 10 / bottle', unitPrice: 10, addonType: 'SERVICE', pricingType: 'PER_UNIT' },
  { id: 'table-roll', name: 'Disposable Table Roll & Paper Napkins', description: 'Rs. 450', unitPrice: 450, addonType: 'SERVICE', pricingType: 'FLAT' },
];

export default function CateringAddExtras() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const auth = useAuthStore();

  const { sessionId, guestCount } = state;
  const guests = parseInt(guestCount || '50', 10);

  const [selectedTiffin, setSelectedTiffin] = useState(null);
  const [selectedServices, setSelectedServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) {
      navigate('/catering/choose-package', { replace: true });
    }
  }, [sessionId, navigate]);

  const toggleService = (id) => {
    setSelectedServices((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const handleReviewQuote = async () => {
    setSaving(true);
    setError('');
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
      };

      const addonsToPost = [];
      if (selectedTiffin) {
        const tiffin = TIFFIN_PACKAGES.find((t) => t.id === selectedTiffin);
        if (tiffin) {
          addonsToPost.push({
            addon_type: tiffin.addonType,
            addon_name: tiffin.name,
            quantity: guests,
            unit_price: tiffin.pricePerPerson,
            pricing_type: tiffin.pricingType,
          });
        }
      }

      for (const svcId of selectedServices) {
        const svc = SERVICE_ADDONS.find((s) => s.id === svcId);
        if (svc && !svc.quoteOnly) {
          addonsToPost.push({
            addon_type: svc.addonType,
            addon_name: svc.name,
            quantity: svc.pricingType === 'PER_UNIT' ? guests : 1,
            unit_price: svc.unitPrice,
            pricing_type: svc.pricingType,
          });
        }
      }

      for (const addon of addonsToPost) {
        await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/addons`, {
          method: 'POST',
          headers,
          body: JSON.stringify(addon),
        });
      }

      const quoteRes = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/quote`, {
        method: 'POST',
        headers,
      });

      if (!quoteRes.ok) {
        const err = await quoteRes.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to generate quote.');
      }

      const quoteData = await quoteRes.json();

      navigate('/catering/review-quote', {
        state: {
          ...state,
          guestCount: String(guests),
          baseAmount: quoteData.base_amount,
          customizationAmount: quoteData.customization_amount,
          addonAmount: quoteData.addon_amount,
          transportCharge: quoteData.transport_charge,
          serviceCharge: quoteData.service_charge,
          cgstAmount: quoteData.cgst_amount,
          sgstAmount: quoteData.sgst_amount,
          totalAmount: quoteData.total_amount,
          advanceAmount: quoteData.advance_amount,
          balanceAmount: quoteData.balance_amount,
          advancePercentage: quoteData.advance_percentage,
        },
      });
    } catch (e) {
      setError(e.message || 'Something went wrong while generating your quote.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate(-1)}>
            ← Back to Customise Menu
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 4 of 6 • Add Tiffin & Extras</span>
          <h1 className="md-title">Add Evening Tiffin & Service Extras</h1>
          <p className="md-subtitle">Optional add-ons for your {guests} guests.</p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx <= 3 ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <h2 style={{ fontSize: '1.2rem', marginBottom: '0.85rem' }}>Evening Tiffin Packages (Optional)</h2>
        <div className="md-grid-cards" style={{ marginBottom: '2rem' }}>
          {TIFFIN_PACKAGES.map((tiffin) => {
            const isSelected = selectedTiffin === tiffin.id;
            return (
              <div key={tiffin.id} className={`md-card ${isSelected ? 'md-card-highlight' : ''}`} style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <strong>{tiffin.name}</strong>
                  <strong style={{ color: '#f4be5e' }}>₹{tiffin.pricePerPerson}/person</strong>
                </div>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: '#b7afa1' }}>{tiffin.description}</p>
                <button
                  type="button"
                  className={`md-btn md-btn-block ${isSelected ? 'md-btn-primary' : 'md-btn-secondary'}`}
                  onClick={() => setSelectedTiffin(isSelected ? null : tiffin.id)}
                >
                  {isSelected ? 'Selected ✓ (Click to Remove)' : 'Add Option'}
                </button>
              </div>
            );
          })}
        </div>

        <h2 style={{ fontSize: '1.2rem', marginBottom: '0.85rem' }}>Catering Service Add-ons</h2>
        <div className="md-grid-cards" style={{ marginBottom: '2rem' }}>
          {SERVICE_ADDONS.map((svc) => {
            const isSelected = selectedServices.includes(svc.id);
            return (
              <div key={svc.id} className={`md-card ${isSelected ? 'md-card-highlight' : ''}`} style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <strong>{svc.name}</strong>
                  <span className="md-badge md-badge-gold">{svc.description}</span>
                </div>
                <button
                  type="button"
                  className={`md-btn md-btn-block ${isSelected ? 'md-btn-primary' : 'md-btn-secondary'}`}
                  onClick={() => toggleService(svc.id)}
                >
                  {isSelected ? 'Added ✓' : 'Select Add-on'}
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="md-btn md-btn-primary" disabled={saving} onClick={handleReviewQuote}>
            {saving ? 'Generating Quote...' : 'Review Quote →'}
          </button>
        </div>
      </main>
    </div>
  );
}
