import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { API_BASE_URL } from '../../config/api';
import { useAuthStore } from '../../store/useAuthStore';
import { paymentApi } from '../../services/apiService';
import '../../styles/deliveryCatering.css';

const STEPS = ['Event Details', 'Package', 'Customise', 'Add Extras', 'Quote', 'Advance'];

export default function CateringAdvancePayment() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const auth = useAuthStore();

  const { sessionId, packageName, eventName, totalAmount: rawTotal, advanceAmount: rawAdvance } = state;
  const totalAmount = Number(rawTotal || 0);
  const minAdvance = Math.round(totalAmount * 0.5);

  const [paymentAmount, setPaymentAmount] = useState(
    rawAdvance ? String(Math.round(Number(rawAdvance))) : String(minAdvance)
  );
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) {
      navigate('/catering/event-details', { replace: true });
    }
  }, [sessionId, navigate]);

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
  };

  const parsedAmount = parseFloat(paymentAmount) || 0;
  const fmt = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

  const verifyAndComplete = async (paymentId, rzpOrderId, signature) => {
    setLoading(true);
    try {
      const verifyRes = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/payment/verify`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: parsedAmount,
          razorpay_payment_id: paymentId,
          razorpay_order_id: rzpOrderId,
          razorpay_signature: signature,
          payment_method: paymentMethod === 'cash' ? 'CASH' : paymentMethod === 'upi' ? 'UPI' : 'CARD',
        }),
      });

      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        throw new Error(err.detail || 'Payment verification failed');
      }

      const orderData = await verifyRes.json();
      navigate('/catering/order-success', {
        replace: true,
        state: {
          orderId: orderData.order_id,
          restaurantId: state.restaurantId,
          restaurantName: state.restaurantName,
          paidAmount: parsedAmount,
          totalAmount,
          packageName,
          eventName,
          guestCount: state.guestCount,
        },
      });
    } catch (e) {
      setError(e.message || 'Verification failed.');
      setLoading(false);
    }
  };

  const handlePay = async () => {
    setError('');
    if (!termsAccepted) {
      setError('Please accept the Terms & Cancellation Policy to proceed.');
      return;
    }
    if (parsedAmount < minAdvance) {
      setError(`Minimum advance payment is Rs. ${fmt(minAdvance)}`);
      return;
    }
    if (parsedAmount > totalAmount) {
      setError(`Payment amount cannot exceed total Rs. ${fmt(totalAmount)}`);
      return;
    }

    if (paymentMethod === 'cash') {
      await verifyAndComplete(`cash_${Date.now()}`, `order_${Date.now()}`, 'cash_signature');
      return;
    }

    setLoading(true);
    try {
      if (!window.Razorpay) {
        throw new Error('Razorpay SDK not loaded. Please check your connection.');
      }
      const keyData = await paymentApi.getRazorpayKey();
      const rzpKey = keyData?.key || keyData?.razorpay_key;
      if (!rzpKey) throw new Error('Razorpay key not configured on server.');

      const startRes = await fetch(`${API_BASE_URL}/api/v1/public/catering/sessions/${sessionId}/payment`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ payment_amount: parsedAmount }),
      });

      if (!startRes.ok) {
        const err = await startRes.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to initiate payment.');
      }

      const startData = await startRes.json();

      const rzp = new window.Razorpay({
        key: rzpKey,
        amount: Math.round(parsedAmount * 100),
        currency: 'INR',
        name: 'MaitreD Catering',
        description: `Advance Payment — ${eventName || packageName}`,
        order_id: startData.razorpay_order_id,
        prefill: {
          name: auth.customerName || sessionStorage.getItem('customer_name') || '',
          contact: auth.phone || sessionStorage.getItem('customer_phone') || '',
        },
        theme: { color: '#DF9B34' },
        handler: (response) => {
          verifyAndComplete(
            response.razorpay_payment_id,
            response.razorpay_order_id,
            response.razorpay_signature
          );
        },
        modal: { ondismiss: () => setLoading(false) },
      });

      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed.');
        setLoading(false);
      });
      rzp.open();
    } catch (e) {
      setError(e.message || 'Unable to initiate payment.');
      setLoading(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate(-1)}>
            ← Back to Quote
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 6 of 6 • Advance Payment</span>
          <h1 className="md-title">Confirm Booking with Advance</h1>
          <p className="md-subtitle">Minimum 50% advance required to confirm your catering slot.</p>
        </div>

        <div className="md-stepper">
          {STEPS.map((label, idx) => (
            <div key={label} className="md-step active">
              <div className="md-step-bar" />
              <span className="md-step-label">{idx + 1}. {label}</span>
            </div>
          ))}
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <div className="md-grid-2">
          <div className="md-card">
            <h2 className="md-card-title">Advance Amount & Payment Method</h2>
            <div className="md-field" style={{ marginBottom: '1.25rem' }}>
              <label className="md-label">Advance Due (Minimum ₹{fmt(minAdvance)} • Total ₹{fmt(totalAmount)})</label>
              <input
                type="number"
                className="md-input"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
              {[
                { id: 'upi', label: 'UPI (Google Pay / PhonePe / Paytm)' },
                { id: 'card', label: 'Credit / Debit Card (Razorpay)' },
                { id: 'cash', label: 'Pay at Counter / Cash Confirmation' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`md-pill ${paymentMethod === m.id ? 'selected' : ''}`}
                  style={{ textAlign: 'left', padding: '0.85rem 1.1rem', borderRadius: '12px' }}
                  onClick={() => setPaymentMethod(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#ded6c8', fontSize: '0.9rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
              />
              I accept the MaitreD Catering Terms & 48-hour Cancellation Policy.
            </label>
          </div>

          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Booking Summary</h2>
              <div className="md-bill-row">
                <span>Event</span>
                <strong>{eventName || '—'}</strong>
              </div>
              <div className="md-bill-row">
                <span>Package</span>
                <strong>{packageName || '—'}</strong>
              </div>
              <div className="md-bill-row">
                <span>Total Estimate</span>
                <span>₹{fmt(totalAmount)}</span>
              </div>
              <div className="md-bill-divider" />
              <div className="md-bill-total">
                <span>Paying Now</span>
                <span style={{ color: '#f4be5e' }}>₹{fmt(parsedAmount)}</span>
              </div>
              <button
                type="button"
                className="md-btn md-btn-primary md-btn-block"
                style={{ marginTop: '1.25rem' }}
                disabled={loading}
                onClick={handlePay}
              >
                {loading ? 'Processing...' : `Confirm & Pay ₹${fmt(parsedAmount)}`}
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
