import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useAuthStore } from '../../store/useAuthStore';
import { useAddressStore } from '../../store/useAddressStore';
import { customerApi } from '../../services/apiService';
import '../../styles/deliveryCatering.css';

export default function Addresses() {
  const navigate = useNavigate();
  const { customerId } = useAuthStore();
  const {
    addresses,
    selectedAddressId,
    setAddresses,
    setSelectedDeliveryAddress,
  } = useAddressStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAddresses = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError('');
    try {
      const data = await customerApi.getAddresses(customerId);
      if (Array.isArray(data)) {
        const formatted = data.map((item) => ({
          id: item.id,
          type: item.address_type || 'Home',
          address:
            item.full_address ||
            [item.flat_house_no, item.building_apartment_name, item.landmark].filter(Boolean).join(', '),
          full_address: item.full_address || '',
          latitude: item.latitude != null ? Number(item.latitude) : undefined,
          longitude: item.longitude != null ? Number(item.longitude) : undefined,
          flat_house_no: item.flat_house_no,
          building_apartment_name: item.building_apartment_name,
          floor: item.floor,
          landmark: item.landmark,
          contact_name: item.contact_name,
          contact_phone: item.contact_phone,
          isDefault: item.is_default,
        }));
        setAddresses(formatted);
      }
    } catch (e) {
      setError(e.message || 'Failed to load saved addresses.');
    } finally {
      setLoading(false);
    }
  }, [customerId, setAddresses]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const handleSelect = (addr) => {
    setSelectedDeliveryAddress(addr.full_address || addr.address, addr.id);
    navigate('/delivery');
  };

  const handleDelete = async (id) => {
    if (customerId && Number.isFinite(Number(id)) && Number(id) < 2147483647) {
      try {
        await customerApi.deleteAddress(customerId, Number(id));
      } catch (e) {
        setError(e.message || 'Could not delete address.');
        return;
      }
    }
    setAddresses(addresses.filter((a) => String(a.id) !== String(id)));
  };

  return (
    <div className="md-page">
      <Header hideTableIndicator />
      <main className="md-main">
        <div className="md-top-bar">
          <button type="button" className="md-back-link" onClick={() => navigate('/delivery')}>
            ← Back to Delivery
          </button>
          <button type="button" className="md-btn md-btn-primary" onClick={() => navigate('/addresses/new')}>
            + Add New Address
          </button>
        </div>

        <div className="md-page-header">
          <span className="md-eyebrow">Delivery Locations</span>
          <h1 className="md-title">My Delivery Addresses</h1>
          <p className="md-subtitle">Select an address for delivery or add a new location.</p>
        </div>

        {error && <div className="md-alert md-alert-error">{error}</div>}

        {loading ? (
          <div className="md-card">Loading your saved addresses...</div>
        ) : addresses.length === 0 ? (
          <div className="md-card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>No Saved Addresses</h3>
            <p style={{ color: '#b7afa1', marginBottom: '1.5rem' }}>
              Add your delivery address to check delivery availability and place your order.
            </p>
            <button type="button" className="md-btn md-btn-primary" onClick={() => navigate('/addresses/new')}>
              Add Delivery Address
            </button>
          </div>
        ) : (
          <div className="md-grid-cards">
            {addresses.map((item) => {
              const isSelected = String(item.id) === String(selectedAddressId);
              return (
                <div
                  key={item.id}
                  className={`md-card ${isSelected ? 'md-card-highlight' : ''}`}
                  style={{ marginTop: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <span className="md-badge md-badge-gold">{item.type || 'Home'}</span>
                      {item.isDefault && <span className="md-badge md-badge-green">Default</span>}
                    </div>
                    <p style={{ margin: 0, color: '#f4f1ea', lineHeight: 1.5 }}>
                      {item.full_address || item.address}
                    </p>
                    {item.landmark && (
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#9e9587' }}>
                        Landmark: {item.landmark}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="md-btn md-btn-primary"
                      style={{ flex: 1, padding: '0.65rem 1rem' }}
                      onClick={() => handleSelect(item)}
                    >
                      {isSelected ? 'Selected — Order Now' : 'Deliver Here'}
                    </button>
                    <button
                      type="button"
                      className="md-btn md-btn-danger"
                      style={{ padding: '0.65rem 0.9rem' }}
                      onClick={() => handleDelete(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
