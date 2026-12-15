import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useCart, ORDER_TYPES } from '../../context/CartContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useAddressStore } from '../../store/useAddressStore';
import { useCheckoutStore } from '../../store/useCheckoutStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import {
  getDistanceInKm,
  checkDeliveryCoverage,
  resolveOutletLocation,
  calculateDeliveryFee,
  DELIVERY_FEE_RATE_TEXT,
} from '../../utils/deliveryArea';
import '../../styles/deliveryCatering.css';

export default function DeliveryCheckout() {
  const navigate = useNavigate();
  const { cart, subtotal, gst, setOrderType } = useCart();
  const { phone: authPhone, customerName: authName } = useAuthStore();
  const { selectedDeliveryAddress, addresses, selectedAddressId } = useAddressStore();
  const {
    customerName,
    customerPhone,
    deliveryAddress,
    paymentMethod,
    deliveryInstructions,
    setCustomerName,
    setCustomerPhone,
    setDeliveryAddress,
    setPaymentMethod,
    setDeliveryInstructions,
  } = useCheckoutStore();
  const { selectedOutlet } = useRestaurantStore();

  const [selectedTip, setSelectedTip] = useState(null);
  const [customTip, setCustomTip] = useState('');
  const [error, setError] = useState('');
  const [coverageModal, setCoverageModal] = useState(null);

  const selectedAddressObj = useMemo(
    () => addresses.find((a) => String(a.id) === String(selectedAddressId)) || addresses[0] || null,
    [addresses, selectedAddressId]
  );

  // Seed empty checkout store slots once from authenticated profile / saved address if available
  useEffect(() => {
    if (!customerName && (authName || sessionStorage.getItem('customer_name'))) {
      setCustomerName(authName || sessionStorage.getItem('customer_name') || '');
    }
    if (!customerPhone && (authPhone || sessionStorage.getItem('customer_phone'))) {
      setCustomerPhone(authPhone || sessionStorage.getItem('customer_phone') || '');
    }
    const savedAddr = selectedDeliveryAddress || selectedAddressObj?.full_address || selectedAddressObj?.address || '';
    if (!deliveryAddress && savedAddr) {
      setDeliveryAddress(savedAddr);
    }
  }, [authName, authPhone, selectedDeliveryAddress, selectedAddressObj]);

  useEffect(() => {
    setOrderType(ORDER_TYPES.DELIVERY);
    if (cart.length === 0) {
      navigate('/delivery', { replace: true });
    }
  }, [cart.length, navigate]);

  const displayAddress =
    deliveryAddress || selectedDeliveryAddress || selectedAddressObj?.full_address || selectedAddressObj?.address || '';

  const targetOutlet = resolveOutletLocation(selectedOutlet);
  const distanceKm =
    selectedAddressObj?.latitude && selectedAddressObj?.longitude
      ? getDistanceInKm(selectedAddressObj.latitude, selectedAddressObj.longitude, targetOutlet)
      : null;

  const deliveryFee = calculateDeliveryFee(distanceKm);
  const packagingCharges = 0;
  const tipAmount = selectedTip != null ? Number(selectedTip) : (Number(customTip) > 0 ? Number(customTip) : 0);
  const baseTotal = subtotal + packagingCharges + gst + deliveryFee;
  const finalTotal = baseTotal + tipAmount;

  const handleProceedToPayment = (e) => {
    e.preventDefault();
    setError('');

    if (!displayAddress) {
      setError('Please select or add a delivery address before proceeding.');
      return;
    }

    const cleanPhone = String(customerPhone || '').replace(/\D/g, '').slice(-10);
    if (!String(customerName || '').trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    if (selectedAddressObj?.latitude && selectedAddressObj?.longitude && !deliveryAddress) {
      const coverage = checkDeliveryCoverage(
        selectedAddressObj.latitude,
        selectedAddressObj.longitude,
        selectedOutlet
      );
      if (!coverage.isEligible) {
        setCoverageModal(coverage);
        return;
      }
    }

    setCustomerName(customerName.trim());
    setCustomerPhone(cleanPhone);
    setDeliveryAddress(displayAddress.trim());

    navigate('/delivery-payment', {
      state: {
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        deliveryAddress: displayAddress.trim(),
        paymentMethod: paymentMethod || 'COD',
        instructions: String(deliveryInstructions || '').trim(),
        tipAmount,
        deliveryFee,
        distanceKm,
        finalTotal,
        baseTotal,
      },
    });
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/delivery')}>
            ← Back to Menu
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 2 • Delivery Checkout</span>
          <h1 className="md-title">Delivery Checkout</h1>
          <p className="md-subtitle">Confirm your delivery address, contact details, and rider instructions.</p>
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <form className="md-grid-2" onSubmit={handleProceedToPayment}>
          <div>
            {/* Delivery Address */}
            <div className="md-card">
              <div className="md-card-title">
                <span>Delivery Address</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="md-btn md-btn-secondary"
                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
                    onClick={() => navigate('/addresses')}
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    className="md-btn md-btn-primary"
                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
                    onClick={() => navigate('/addresses/new', { state: { returnTo: '/delivery-checkout' } })}
                  >
                    + New
                  </button>
                </div>
              </div>

              <div className="md-field" style={{ marginBottom: 0 }}>
                <label className="md-label" htmlFor="delivery-address-input">Delivery Address *</label>
                <input
                  id="delivery-address-input"
                  name="deliveryAddress"
                  type="text"
                  className="md-input"
                  placeholder="Enter delivery address (e.g. Chennai, Tamil Nadu)"
                  value={displayAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  required
                />
              </div>
              {displayAddress && selectedAddressObj?.type && (
                <div style={{ marginTop: '0.55rem' }}>
                  <span className="md-badge md-badge-gold">{selectedAddressObj.type}</span>
                </div>
              )}
              {distanceKm != null && Number.isFinite(distanceKm) && (
                <p style={{ margin: '0.45rem 0 0', fontSize: '0.85rem', color: '#a89f91' }}>
                  Distance from {targetOutlet.name}: {distanceKm.toFixed(1)} km ({DELIVERY_FEE_RATE_TEXT})
                </p>
              )}
            </div>

            {/* Customer Details */}
            <div className="md-card">
              <h2 className="md-card-title">Contact Information</h2>
              <div className="md-form-grid">
                <div className="md-field">
                  <label className="md-label">Full Name *</label>
                  <input
                    type="text"
                    className="md-input"
                    placeholder="Enter your name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div className="md-field">
                  <label className="md-label">Mobile Number *</label>
                  <input
                    type="tel"
                    className="md-input"
                    placeholder="10-digit mobile number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="md-field full">
                  <label className="md-label">Delivery Instructions (Optional)</label>
                  <input
                    type="text"
                    className="md-input"
                    placeholder="e.g. Leave with security, Ring bell once..."
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Payment Method (Voice-Synced & Manual Selection) */}
            <div className="md-card">
              <h2 className="md-card-title">Payment Method</h2>
              <div className="md-pill-group">
                {[
                  { id: 'COD', label: 'Cash (Cash on Delivery)' },
                  { id: 'UPI', label: 'UPI (GPay / PhonePe)' },
                  { id: 'Card', label: 'Credit / Debit Card' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={paymentMethod === opt.id}
                    className={`md-pill ${paymentMethod === opt.id ? 'selected' : ''}`}
                    onClick={() => setPaymentMethod(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tip Your Delivery Partner */}
            <div className="md-card">
              <h2 className="md-card-title">Tip Your Delivery Partner</h2>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.88rem', color: '#b7afa1' }}>
                100% of the tip goes directly to your rider.
              </p>
              <div className="md-pill-group" style={{ alignItems: 'center' }}>
                {[10, 20, 30].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`md-pill ${selectedTip === amt ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedTip(selectedTip === amt ? null : amt);
                      setCustomTip('');
                    }}
                  >
                    ₹{amt}
                  </button>
                ))}
                <input
                  type="number"
                  min="0"
                  className="md-input"
                  style={{ width: '130px', padding: '0.5rem 0.75rem' }}
                  placeholder="Custom ₹"
                  value={customTip}
                  onChange={(e) => {
                    setCustomTip(e.target.value);
                    setSelectedTip(null);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: Order & Bill Summary */}
          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Order Summary</h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
                {cart.map((item) => (
                  <div key={item.id} className="md-bill-row" style={{ padding: '0.25rem 0' }}>
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <strong>₹{(Number(item.price) * Number(item.quantity)).toFixed(2)}</strong>
                  </div>
                ))}
              </div>

              <div className="md-bill-divider" />
              <div className="md-bill-row">
                <span>Item Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="md-bill-row">
                <span>Delivery Fee</span>
                <span>₹{deliveryFee.toFixed(2)}</span>
              </div>
              <div className="md-bill-row">
                <span>Packaging Charges</span>
                <span>₹{packagingCharges.toFixed(2)}</span>
              </div>
              {gst > 0 && (
                <div className="md-bill-row">
                  <span>GST & Taxes</span>
                  <span>₹{gst.toFixed(2)}</span>
                </div>
              )}
              {tipAmount > 0 && (
                <div className="md-bill-row">
                  <span>Rider Tip</span>
                  <span>₹{tipAmount.toFixed(2)}</span>
                </div>
              )}

              <div className="md-bill-divider" />
              <div className="md-bill-total">
                <span>To Pay</span>
                <span style={{ color: '#f4be5e' }}>₹{Math.max(finalTotal, 0).toFixed(2)}</span>
              </div>

              <button type="submit" className="md-btn md-btn-primary md-btn-block" style={{ marginTop: '1.25rem' }}>
                Continue to Payment
              </button>
            </div>
          </aside>
        </form>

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
                <button
                  type="button"
                  className="md-btn md-btn-secondary"
                  onClick={() => {
                    setCoverageModal(null);
                    navigate('/addresses/new', { state: { returnTo: '/delivery-checkout' } });
                  }}
                >
                  Change Address
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
