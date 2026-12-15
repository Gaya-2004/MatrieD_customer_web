import React, { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { deliveryApi, orderApi } from '../../services/apiService';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { getSelectedRestaurantId, GOOGLE_MAPS_API_KEY } from '../../config/api';
import {
  DELIVERY_STATUS,
  getDeliveryContextText,
  getDeliveryProgressStep,
  getLabelForStatus,
  isDeliveredStatus,
  isTerminalStatus,
  resolveDeliveryStatus,
} from '../../utils/deliveryStatusUtils';
import '../../styles/deliveryCatering.css';

const STEPS = [
  'Order Received',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
];

export default function DeliveryTracking() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state || {};
  const { selectedOutlet } = useRestaurantStore();

  const dbOrderId = state.dbOrderId || localStorage.getItem('active_db_order_id') || '';
  const orderId = state.orderId || localStorage.getItem('active_order_id') || '';

  const [orderStatus, setOrderStatus] = useState('PENDING');
  const [deliveryStatus, setDeliveryStatus] = useState(null);
  const [riderInfo, setRiderInfo] = useState(null);
  const [riderLocation, setRiderLocation] = useState(null);
  const [customerLocation, setCustomerLocation] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [networkError, setNetworkError] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const lastDeliveryStatusRef = useRef('');
  const hasNavigatedRef = useRef(false);

  useEffect(() => {
    if (!dbOrderId) return;
    let interval;

    const fetchTracking = async () => {
      try {
        const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
        const [trackRes, orderRes] = await Promise.allSettled([
          deliveryApi.getOrderTracking(dbOrderId),
          orderApi.getOrderDetails(dbOrderId, restId),
        ]);

        const trackingData = trackRes.status === 'fulfilled' ? trackRes.value : null;
        const orderData = orderRes.status === 'fulfilled' ? orderRes.value : null;
        setNetworkError(trackRes.status === 'rejected' && orderRes.status === 'rejected');

        if (trackingData) {
          if (trackingData.rider) setRiderInfo(trackingData.rider);
          if (trackingData.rider_location?.latitude) {
            setRiderLocation({
              latitude: Number(trackingData.rider_location.latitude),
              longitude: Number(trackingData.rider_location.longitude),
            });
          }
          if (trackingData.delivery_address) {
            setCustomerLocation(trackingData.delivery_address);
          }
          if (Array.isArray(trackingData.timeline)) {
            setTimeline(trackingData.timeline);
          }
        }

        if (orderData?.order) {
          setOrderStatus((orderData.order.status || 'PENDING').toUpperCase());
          const rawDS = orderData.order.delivery_status;
          if (rawDS) {
            const resolvedDS = resolveDeliveryStatus(lastDeliveryStatusRef.current, rawDS);
            lastDeliveryStatusRef.current = resolvedDS;
            setDeliveryStatus(resolvedDS);

            if (isDeliveredStatus(resolvedDS) && !hasNavigatedRef.current) {
              hasNavigatedRef.current = true;
              clearInterval(interval);
              navigate('/delivery-completed', {
                replace: true,
                state: {
                  orderId,
                  dbOrderId,
                  cart: state.cart,
                  totalAmount: state.totalAmount,
                  paymentMethod: state.paymentMethod,
                },
              });
              return;
            }
            if (isTerminalStatus(resolvedDS)) {
              clearInterval(interval);
            }
          }
        }
      } catch {
        setNetworkError(true);
      }
    };

    fetchTracking();
    interval = setInterval(fetchTracking, 5000);
    return () => clearInterval(interval);
  }, [dbOrderId, selectedOutlet, navigate, orderId, state.cart, state.totalAmount, state.paymentMethod]);

  const activeStep = getDeliveryProgressStep(orderStatus, deliveryStatus);

  const handleCancelOrder = async () => {
    const rawId = dbOrderId || String(orderId).replace(/\D/g, '');
    if (!rawId) return;
    setCancelling(true);
    setCancelError('');
    try {
      const restId = Number(selectedOutlet?.restaurant_id || selectedOutlet?.id || getSelectedRestaurantId());
      await orderApi.cancelOrder(rawId, restId);
      setOrderStatus('CANCELLED');
      setDeliveryStatus(DELIVERY_STATUS.CANCELLED);
      localStorage.removeItem('active_order_id');
      localStorage.removeItem('active_order_type');
      localStorage.removeItem('active_db_order_id');
      navigate('/');
    } catch (err) {
      setCancelError(err?.message || 'Unable to cancel order at this stage.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/')}>
            ← Back to Home
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Live Delivery Tracking • {orderId || `#${dbOrderId}`}</span>
          <h1 className="md-title">{getLabelForStatus(deliveryStatus || orderStatus)}</h1>
          <p className="md-subtitle">{getDeliveryContextText(deliveryStatus || orderStatus)}</p>
        </div>

        {networkError && (
          <div className="md-alert md-alert-warning">
            Reconnecting to live tracking server...
          </div>
        )}
        {cancelError && <div className="md-alert md-alert-error">{cancelError}</div>}

        {/* 5-step progress */}
        <div className="md-stepper" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
          {STEPS.map((label, idx) => (
            <div key={label} className={`md-step ${idx <= activeStep ? 'active' : ''}`}>
              <div className="md-step-bar" />
              <span className="md-step-label">{label}</span>
            </div>
          ))}
        </div>

        <div className="md-grid-2">
          <div>
            {/* Map / Rider Coordinates */}
            <div className="md-card">
              <h2 className="md-card-title">Live Route & Rider Location</h2>
              {GOOGLE_MAPS_API_KEY && (riderLocation || customerLocation?.latitude) ? (
                <img
                  src={`https://maps.googleapis.com/maps/api/staticmap?size=700x320&zoom=14&center=${
                    riderLocation?.latitude || customerLocation?.latitude
                  },${riderLocation?.longitude || customerLocation?.longitude}${
                    riderLocation ? `&markers=color:orange%7Clabel:R%7C${riderLocation.latitude},${riderLocation.longitude}` : ''
                  }${
                    customerLocation?.latitude ? `&markers=color:green%7Clabel:C%7C${customerLocation.latitude},${customerLocation.longitude}` : ''
                  }&key=${GOOGLE_MAPS_API_KEY}`}
                  alt="Live delivery map"
                  style={{ width: '100%', height: '260px', objectFit: 'cover', borderRadius: '12px' }}
                />
              ) : (
                <div style={{ padding: '1.5rem', background: 'rgba(255,255,255,0.04)', borderRadius: '12px', color: '#b7afa1' }}>
                  {riderLocation
                    ? `Rider GPS: ${riderLocation.latitude.toFixed(4)}, ${riderLocation.longitude.toFixed(4)}`
                    : 'Waiting for rider GPS updates once order is picked up.'}
                </div>
              )}

              {customerLocation?.full_address && (
                <p style={{ margin: '0.85rem 0 0', color: '#d6cbb8', fontSize: '0.92rem' }}>
                  <strong>Delivering to:</strong> {customerLocation.full_address}
                </p>
              )}
            </div>

            {/* Timeline */}
            {timeline.length > 0 && (
              <div className="md-card">
                <h2 className="md-card-title">Status Timeline</h2>
                {timeline.map((ev, idx) => (
                  <div key={idx} className="md-bill-row">
                    <span>{getLabelForStatus(ev.status)}</span>
                    <span style={{ color: '#9e9587', fontSize: '0.84rem' }}>
                      {ev.created_at ? new Date(ev.created_at).toLocaleTimeString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="md-sticky-panel">
            <div className="md-card md-card-highlight">
              <h2 className="md-card-title">Delivery Partner</h2>
              {riderInfo ? (
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff' }}>{riderInfo.name || 'Assigned Rider'}</div>
                  {riderInfo.vehicle_type && (
                    <div style={{ fontSize: '0.88rem', color: '#b7afa1', marginTop: '0.25rem' }}>
                      {riderInfo.vehicle_type} {riderInfo.vehicle_number ? `• ${riderInfo.vehicle_number}` : ''}
                    </div>
                  )}
                  {riderInfo.phone && (
                    <a
                      href={`tel:${riderInfo.phone}`}
                      className="md-btn md-btn-primary md-btn-block"
                      style={{ marginTop: '1rem', textDecoration: 'none' }}
                    >
                      Call Rider ({riderInfo.phone})
                    </a>
                  )}
                </div>
              ) : (
                <p style={{ color: '#b7afa1', margin: 0 }}>
                  A delivery partner will be assigned shortly.
                </p>
              )}

              {orderStatus === 'PENDING' && (
                <button
                  type="button"
                  className="md-btn md-btn-danger md-btn-block"
                  style={{ marginTop: '1rem' }}
                  onClick={handleCancelOrder}
                  disabled={cancelling}
                >
                  {cancelling ? 'Cancelling...' : 'Cancel Order'}
                </button>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
