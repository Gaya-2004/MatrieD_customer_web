import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useCart, ORDER_TYPES } from '../../context/CartContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useAddressStore } from '../../store/useAddressStore';
import { useCheckoutStore } from '../../store/useCheckoutStore';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { orderApi, paymentApi } from '../../services/apiService';
import { getSelectedRestaurantId } from '../../config/api';
import '../../styles/deliveryCatering.css';

export default function DeliveryPayment() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};

  const { cart, subtotal, gst, serviceCharge, clearCart, setOrderType } = useCart();
  const { phone: authPhone } = useAuthStore();
  const { selectedDeliveryAddress, addresses, selectedAddressId } = useAddressStore();
  const {
    customerName: storeName,
    customerPhone: storePhone,
    deliveryAddress: storeAddress,
    paymentMethod: storeMethod,
    deliveryInstructions: storeInstructions,
    setPaymentMethod,
  } = useCheckoutStore();
  const { selectedOutlet } = useRestaurantStore();

  const selectedMethod = storeMethod || state.paymentMethod || 'COD';
  const setSelectedMethod = (m) => setPaymentMethod(m);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!storeMethod && state.paymentMethod) {
      setPaymentMethod(state.paymentMethod);
    }
  }, [state.paymentMethod, storeMethod, setPaymentMethod]);

  const deliveryFee = Number(state.deliveryFee ?? 100);
  const tipAmount = Number(state.tipAmount ?? 0);
  const instructions = state.instructions || storeInstructions || '';
  const customerPhone = state.customerPhone || storePhone || authPhone || sessionStorage.getItem('customer_phone') || '';
  const customerName = state.customerName || storeName || sessionStorage.getItem('customer_name') || 'Customer';

  const totalAmount = subtotal + gst + serviceCharge + deliveryFee + tipAmount;

  useEffect(() => {
    setOrderType(ORDER_TYPES.DELIVERY);
    if (cart.length === 0) {
      navigate('/delivery', { replace: true });
    }
  }, [cart.length, navigate]);

  const selectedAddressObj = addresses.find((a) => String(a.id) === String(selectedAddressId)) || addresses[0] || null;
  const savedAddrText = selectedAddressObj?.full_address || selectedAddressObj?.address || '';
  const fullAddress =
    storeAddress || state.deliveryAddress || selectedDeliveryAddress || savedAddrText || '';
  const matchesSavedObj =
    selectedAddressObj && savedAddrText && savedAddrText.toLowerCase() === fullAddress.toLowerCase();

  const buildOrderPayload = (paymentMethodLabel) => {
    const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
    const formattedCart = cart.map((item) => ({
      id: Number(item.id),
      quantity: Number(item.quantity || 1),
      price: Number(item.price || 0),
      name: item.name,
      image: item.image,
      note: item.note || '',
    }));

    const deliverySnapshot = matchesSavedObj
      ? {
          full_address: fullAddress,
          latitude: selectedAddressObj.latitude,
          longitude: selectedAddressObj.longitude,
          flat_house_no: selectedAddressObj.flat_house_no,
          landmark: selectedAddressObj.landmark,
          contact_name: selectedAddressObj.contact_name || customerName,
          contact_phone: selectedAddressObj.contact_phone || customerPhone,
          delivery_instructions: instructions || selectedAddressObj.delivery_instructions || '',
        }
      : {
          full_address: fullAddress,
          contact_name: customerName,
          contact_phone: customerPhone,
          delivery_instructions: instructions,
        };

    const rawAddrId = matchesSavedObj ? Number(selectedAddressId || selectedAddressObj?.id) : NaN;
    const validAddrId = !isNaN(rawAddrId) && rawAddrId > 0 && rawAddrId < 2147483647 ? Math.floor(rawAddrId) : null;

    return {
      restaurant_id: restId,
      table_number: null,
      order_type: 'DELIVERY',
      delivery_address: fullAddress || null,
      delivery_address_id: validAddrId,
      delivery_address_snapshot: deliverySnapshot,
      customer_latitude: selectedAddressObj?.latitude,
      customer_longitude: selectedAddressObj?.longitude,
      delivery_instructions: instructions || null,
      delivery_fee: deliveryFee,
      packaging_fee: 0,
      tip_amount: tipAmount,
      payment_method: paymentMethodLabel,
      phone: customerPhone,
      cart: formattedCart,
      subtotal,
      gst,
      service_charge: serviceCharge,
      discount_amount: 0,
      discount_code: null,
      total_amount: totalAmount,
    };
  };

  const finalizeSuccess = (resultData, paymentMethodLabel) => {
    const dbOrderId = resultData?.dbOrderId ? String(resultData.dbOrderId) : '';
    const orderId = resultData?.orderId || (dbOrderId ? `ORD-${dbOrderId.padStart(6, '0')}` : '');

    const snapshotCart = [...cart];
    clearCart();

    localStorage.setItem('active_order_id', orderId || dbOrderId);
    localStorage.setItem('active_order_type', 'delivery');
    if (dbOrderId) localStorage.setItem('active_db_order_id', dbOrderId);

    navigate('/delivery-success', {
      replace: true,
      state: {
        orderId,
        dbOrderId,
        total: totalAmount,
        paymentMethod: paymentMethodLabel,
        phone: customerPhone,
        cart: snapshotCart,
        itemCount: snapshotCart.length,
        orderType: 'Delivery',
      },
    });
  };

  const handleConfirmPayment = async () => {
    setError('');
    setLoading(true);

    if (selectedMethod === 'COD') {
      try {
        const payload = buildOrderPayload('Cash on Delivery');
        const res = await orderApi.createOrder(payload);
        finalizeSuccess(res, 'Cash on Delivery');
      } catch (e) {
        setError(e.message || 'Could not place delivery order. Please try again.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Online payment via Razorpay
    try {
      if (!window.Razorpay) {
        throw new Error('Razorpay SDK is not loaded. Please check your internet connection.');
      }

      const keyData = await paymentApi.getRazorpayKey();
      const rzpKey = keyData?.key || keyData?.razorpay_key;
      if (!rzpKey) throw new Error('Razorpay key is not configured on the server.');

      const payload = buildOrderPayload(selectedMethod);
      const orderRes = await orderApi.createOrder(payload);
      const dbOrderId = orderRes?.dbOrderId;

      const rzpOrder = await paymentApi.createRazorpayOrder({
        amount: Math.round(totalAmount * 100),
        currency: 'INR',
        receipt: orderRes?.orderId || `del_${Date.now()}`,
        order_id: Number(dbOrderId || 0),
      });

      const options = {
        key: rzpKey,
        amount: rzpOrder.amount || Math.round(totalAmount * 100),
        currency: rzpOrder.currency || 'INR',
        name: selectedOutlet?.name || 'MaitreD Bistro',
        description: 'Delivery Order Payment',
        order_id: rzpOrder.id || rzpOrder.order_id,
        prefill: {
          name: customerName,
          contact: customerPhone,
        },
        theme: { color: '#DF9B34' },
        handler: async (response) => {
          try {
            await paymentApi.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              order_id: dbOrderId ? Number(dbOrderId) : undefined,
            });
            finalizeSuccess(orderRes, selectedMethod);
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment verification failed.');
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed. Please try again.');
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
          <button type="button" className="md-back-link" onClick={() => navigate('/delivery-checkout')}>
            ← Back to Checkout
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Step 3 • Delivery Payment</span>
          <h1 className="md-title">Choose Payment Method</h1>
          <p className="md-subtitle">Delivering to: {fullAddress || 'Selected address'}</p>
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        <div className="md-grid-2">
          <div className="md-card">
            <h2 className="md-card-title">Payment Options</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {[
                { id: 'COD', title: 'Cash on Delivery (COD)', desc: 'Pay with cash or UPI when your rider arrives' },
                { id: 'UPI', title: 'UPI / QR (Razorpay)', desc: 'Instant payment via Google Pay, PhonePe, Paytm' },
                { id: 'Card', title: 'Credit / Debit Card', desc: 'Visa, Mastercard, RuPay via Razorpay' },
              ].map((opt) => {
                const active = selectedMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedMethod(opt.id)}
                    style={{
                      textAlign: 'left',
                      padding: '1rem 1.15rem',
                      borderRadius: '14px',
                      background: active ? 'rgba(223, 155, 52, 0.14)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${active ? '#df9b34' : 'rgba(255,255,255,0.12)'}`,
                      color: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1rem' }}>{opt.title}</div>
                      <div style={{ fontSize: '0.85rem', color: '#b7afa1', marginTop: '0.2rem' }}>{opt.desc}</div>
                    </div>
                    <span className={`md-badge ${active ? 'md-badge-gold' : ''}`}>
                      {active ? 'Selected' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Payment Summary</h2>
              <div className="md-bill-row">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="md-bill-row">
                <span>Delivery Fee</span>
                <span>₹{deliveryFee.toFixed(2)}</span>
              </div>
              {gst > 0 && (
                <div className="md-bill-row">
                  <span>GST</span>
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
                <span>Total Payable</span>
                <span style={{ color: '#f4be5e' }}>₹{totalAmount.toFixed(2)}</span>
              </div>

              <button
                type="button"
                className="md-btn md-btn-primary md-btn-block"
                style={{ marginTop: '1.25rem' }}
                onClick={handleConfirmPayment}
                disabled={loading}
              >
                {loading
                  ? 'Placing Order...'
                  : selectedMethod === 'COD'
                  ? `Place Delivery Order (₹${totalAmount.toFixed(0)})`
                  : `Pay ₹${totalAmount.toFixed(0)} Now`}
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
