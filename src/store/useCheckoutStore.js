/**
 * useCheckoutStore.js
 *
 * Single authoritative shared Zustand store synchronizing customer checkout & payment
 * details across:
 * - Vapi AI Voice Agent (tool calls & final transcript extraction)
 * - Web Customer MCP Chatbot (ui_actions)
 * - DeliveryCheckout, DeliveryPayment, Checkout (Dine-In/Takeaway), Payment
 *
 * Persisted in sessionStorage so navigation, component re-renders, and switching
 * between voice and manual edits never lose customer-provided values.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useAddressStore } from './useAddressStore.js';

export function normalizePaymentMethod(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'cod' || s.includes('cash')) return 'COD';
  if (s.includes('upi') || s.includes('gpay') || s.includes('google pay') || s.includes('phonepe') || s.includes('paytm') || s === 'qr' || s === 'online') {
    return 'UPI';
  }
  if (s.includes('card') || s.includes('credit') || s.includes('debit') || s.includes('visa') || s.includes('mastercard')) {
    return 'Card';
  }
  return '';
}

export function normalizePhoneNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export const useCheckoutStore = create(
  persist(
    (set, get) => ({
      customerName: '',
      customerPhone: '',
      deliveryAddress: '',
      paymentMethod: '', // 'COD' | 'UPI' | 'Card' | ''
      deliveryInstructions: '',

      setCustomerName: (name) => {
        const clean = String(name ?? '').trim();
        set({ customerName: clean });
        try {
          if (clean) sessionStorage.setItem('customer_name', clean);
        } catch {}
      },

      setCustomerPhone: (phone) => {
        const normalized = normalizePhoneNumber(phone);
        set({ customerPhone: normalized });
        try {
          if (normalized) sessionStorage.setItem('customer_phone', normalized);
        } catch {}
      },

      setDeliveryAddress: (address) => {
        const clean = String(address ?? '').trim();
        set({ deliveryAddress: clean });
        try {
          if (clean) {
            sessionStorage.setItem('delivery_address', clean);
            const addrStore = useAddressStore.getState();
            if (addrStore.selectedDeliveryAddress !== clean) {
              const matched = (addrStore.addresses || []).find(
                (a) =>
                  (a.full_address || '').toLowerCase() === clean.toLowerCase() ||
                  (a.address || '').toLowerCase() === clean.toLowerCase()
              );
              addrStore.setSelectedDeliveryAddress(clean, matched ? Number(matched.id) : undefined);
            }
          }
        } catch {}
      },

      setPaymentMethod: (method) => {
        const normalized = normalizePaymentMethod(method);
        if (!normalized && method !== '') return;
        set({ paymentMethod: normalized });
        try {
          if (normalized) {
            sessionStorage.setItem('selected_payment_method', normalized);
            document.dispatchEvent(
              new CustomEvent('select-payment', {
                detail: { method: normalized === 'COD' ? 'Cash' : normalized },
              })
            );
          }
        } catch {}
      },

      setDeliveryInstructions: (instructions) => {
        set({ deliveryInstructions: String(instructions ?? '') });
      },

      setCheckoutFields: (fields = {}) => {
        const state = get();
        if (fields.name !== undefined || fields.customerName !== undefined) {
          const val = String(fields.name ?? fields.customerName ?? '').trim();
          if (val) state.setCustomerName(val);
        }
        if (fields.phone !== undefined || fields.customerPhone !== undefined || fields.mobile !== undefined) {
          const rawP = fields.phone ?? fields.customerPhone ?? fields.mobile;
          const normP = normalizePhoneNumber(rawP);
          if (normP) state.setCustomerPhone(normP);
        }
        if (fields.address !== undefined || fields.deliveryAddress !== undefined || fields.delivery_address !== undefined) {
          const val = String(fields.address ?? fields.deliveryAddress ?? fields.delivery_address ?? '').trim();
          if (val) state.setDeliveryAddress(val);
        }
        if (fields.paymentMethod !== undefined || fields.payment_method !== undefined || fields.method !== undefined) {
          const normM = normalizePaymentMethod(fields.paymentMethod ?? fields.payment_method ?? fields.method);
          if (normM) state.setPaymentMethod(normM);
        }
        if (fields.instructions !== undefined || fields.deliveryInstructions !== undefined) {
          state.setDeliveryInstructions(fields.instructions ?? fields.deliveryInstructions ?? '');
        }
      },

      clearCheckoutFields: () => {
        set({
          customerName: '',
          customerPhone: '',
          deliveryAddress: '',
          paymentMethod: '',
          deliveryInstructions: '',
        });
        try {
          sessionStorage.removeItem('selected_payment_method');
        } catch {}
      },
    }),
    {
      name: 'maitred-web-checkout-v1',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
