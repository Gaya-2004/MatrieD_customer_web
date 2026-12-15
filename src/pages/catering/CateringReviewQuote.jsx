import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];

export default function CateringReviewQuote() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};

  useEffect(() => {
    if (!state.sessionId) {
      navigate('/catering/event-details', { replace: true });
    }
  }, [state.sessionId, navigate]);

  const baseAmount = Number(state.baseAmount || 0);
  const customizationAmount = Number(state.customizationAmount || 0);
  const addonAmount = Number(state.addonAmount || 0);
  const transportCharge = Number(state.transportCharge || 0);
  const serviceCharge = Number(state.serviceCharge || 0);
  const cgstAmount = Number(state.cgstAmount || 0);
  const sgstAmount = Number(state.sgstAmount || 0);
  const totalAmount = Number(state.totalAmount || 0);
  const advanceAmount = Number(state.advanceAmount || 0);
  const advancePct = Number(state.advancePercentage || 50);

  const menuSubtotal = baseAmount + customizationAmount;
  const estimatedGst = cgstAmount + sgstAmount;
  const transportAndLogistics = transportCharge + serviceCharge;

  const fmt = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate(-1)}>
            ← Back to Add Extras
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 5 of 6 • Review & Quote</span>
          <h1 className="md-title">Review Your Catering Quote</h1>
          <p className="md-subtitle">Verify event details, package breakdown, and required advance payment.</p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx <= 4 ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        <div className="md-grid-2">
          <div>
            <div className="md-card">
              <div className="md-card-title">
                <span>Event Summary</span>
                <button
                  type="button"
                  className="md-btn md-btn-secondary"
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
                  onClick={() => navigate('/catering/event-details')}
                >
                  Edit
                </button>
              </div>
              <h3 style={{ margin: '0 0 0.4rem' }}>{state.eventName || 'Catering Event'}</h3>
              <p style={{ margin: '0 0 0.25rem', color: '#b7afa1' }}>
                {state.date} • {state.time}
              </p>
              <p style={{ margin: '0 0 0.25rem', color: '#b7afa1' }}>
                {state.guestCount} Guests • {state.serviceType}
              </p>
              {state.address && <p style={{ margin: '0.4rem 0 0', color: '#ded6c8' }}>{state.address}</p>}
            </div>

            <div className="md-card">
              <div className="md-card-title">
                <span>Selected Package</span>
                <span className="md-badge md-badge-gold">{state.packageName}</span>
              </div>
              <div className="md-bill-row">
                <span>Base Package Amount</span>
                <strong>₹{fmt(baseAmount)}</strong>
              </div>
            </div>

            <div className="md-alert md-alert-warning" style={{ marginTop: '1.25rem' }}>
              Menu changes or cancellation must be made at least 48 hours before service.
            </div>
          </div>

          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Estimated Bill Details</h2>
              <div className="md-bill-row">
                <span>Menu Subtotal</span>
                <span>₹{fmt(menuSubtotal)}</span>
              </div>
              {addonAmount > 0 && (
                <div className="md-bill-row">
                  <span>Add-ons & Extras</span>
                  <span>₹{fmt(addonAmount)}</span>
                </div>
              )}
              <div className="md-bill-row">
                <span>Transport & Logistics</span>
                <span>₹{fmt(transportAndLogistics)}</span>
              </div>
              <div className="md-bill-row">
                <span>Estimated CGST & SGST (5%)</span>
                <span>₹{fmt(estimatedGst)}</span>
              </div>
              <div className="md-bill-divider" />
              <div className="md-bill-total">
                <span>Estimated Total</span>
                <span>₹{fmt(totalAmount)}</span>
              </div>
              <div className="md-bill-row" style={{ marginTop: '0.5rem', color: '#f4be5e', fontWeight: 700 }}>
                <span>Advance Required ({advancePct}%)</span>
                <span>₹{fmt(advanceAmount)}</span>
              </div>

              <button
                type="button"
                className="md-btn md-btn-primary md-btn-block"
                style={{ marginTop: '1.25rem' }}
                onClick={() => navigate('/catering/advance-payment', { state })}
              >
                Continue to Advance Payment →
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
