import React, { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Header from '../../components/Header';
import { useAuthStore } from '../../store/useAuthStore';
import { cateringOrderApi, paymentApi } from '../../services/apiService';
import '../../styles/deliveryCatering.css';

export default function CateringBalancePayment() {
  const navigate = useNavigate();
  const { orderId } = useParams();
  const location = useLocation();
  const state = location.state || {};
  const auth = useAuthStore();

  const packageName = state.packageName || 'Catering Package';
  const balanceAmount = Number(state.balanceAmount || 0);

  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handlePayBalance = async () => {
    setError('');
    if (!orderId || balanceAmount <= 0) {
      setError('Invalid balance amount.');
      return;
    }

    const verify = async (paymentId, rzpOrderId, signature) => {
      await cateringOrderApi.verifyBalancePayment(Number(orderId), {
        amount: balanceAmount,
        razorpay_payment_id: paymentId,
        razorpay_order_id: rzpOrderId,
        razorpay_signature: signature,
        payment_method: paymentMethod === 'cash' ? 'CASH' : paymentMethod === 'upi' ? 'UPI' : 'CARD',
      });
      setSuccessMsg(`Balance of ₹${balanceAmount.toLocaleString('en-IN')} paid successfully!`);
      setTimeout(() => navigate(`/catering/order-details/${orderId}`), 1500);
    };

    if (paymentMethod === 'cash') {
      setLoading(true);
      try {
        await verify(`cash_${Date.now()}`, `order_${Date.now()}`, 'cash_signature');
      } catch (e) {
        setError(e.message || 'Verification failed.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      if (!window.Razorpay) throw new Error('Razorpay SDK not loaded.');
      const keyData = await paymentApi.getRazorpayKey();
      const rzpKey = keyData?.key || keyData?.razorpay_key;
      if (!rzpKey) throw new Error('Razorpay key not configured.');

      const startData = await cateringOrderApi.startBalancePayment(Number(orderId), balanceAmount);

      const rzp = new window.Razorpay({
        key: rzpKey,
        amount: Math.round(balanceAmount * 100),
        currency: 'INR',
        name: 'MaitreD Catering',
        description: `Balance Payment — ${packageName}`,
        order_id: startData.razorpay_order_id,
        prefill: {
          name: auth.customerName || sessionStorage.getItem('customer_name') || '',
          contact: auth.phone || sessionStorage.getItem('customer_phone') || '',
        },
        theme: { color: '#DF9B34' },
        handler: async (resp) => {
          try {
            await verify(resp.razorpay_payment_id, resp.razorpay_order_id, resp.razorpay_signature);
          } catch (ve) {
            setError(ve.message || 'Verification failed.');
          } finally {
            setLoading(false);
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      });

      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed.');
        setLoading(false);
      });
      rzp.open();
    } catch (e) {
      setError(e.message || 'Unable to start balance payment.');
      setLoading(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate(`/catering/order-details/${orderId}`)}>
            ← Back to Order Details
          </button>
        </div>

        <div className="md-card md-card-highlight" style={{ maxWidth: '640px', margin: '0 auto' }}>
          <span className="md-eyebrow">Pay Balance • Order #{orderId}</span>
          <h1 className="md-title" style={{ marginBottom: '0.35rem' }}>Clear Remaining Balance</h1>
          <p className="md-subtitle" style={{ marginBottom: '1.25rem' }}>{packageName}</p>

          {error && <div className="md-alert md-alert-error">{error}</div>}
          {successMsg && <div className="md-alert md-alert-success">{successMsg}</div>}

          <div className="md-bill-total" style={{ marginBottom: '1.25rem' }}>
            <span>Pending Balance</span>
            <span style={{ color: '#f4be5e' }}>₹{balanceAmount.toLocaleString('en-IN')}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
            {[
              { id: 'upi', label: 'UPI (Google Pay / PhonePe)' },
              { id: 'card', label: 'Credit / Debit Card (Razorpay)' },
              { id: 'cash', label: 'Cash / Pay at Counter' },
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

          <button
            type="button"
            className="md-btn md-btn-primary md-btn-block"
            disabled={loading || !!successMsg}
            onClick={handlePayBalance}
          >
            {loading ? 'Processing...' : `Pay ₹${balanceAmount.toLocaleString('en-IN')}`}
          </button>
        </div>
      </main>
    </div>
  );
}
