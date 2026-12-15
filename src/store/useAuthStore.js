import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Customer authentication state (phone + OTP login against the shared backend).
 * Unlike the mobile app there is NO built-in guest token / demo login: a user is
 * authenticated only after the backend has verified them.
 */
export const useAuthStore = create(
  persist(
    (set, get) => ({
      customerId: null,
      customerName: null,
      phone: null,
      token: null,
      isAuthenticated: false,

      login: ({ customerId, customerName, phone, token }) => {
        set({ customerId, customerName, phone, token: token || null, isAuthenticated: true });
        // Keep the legacy dine-in / take-away pages (which read sessionStorage) in sync.
        try {
          if (customerName) sessionStorage.setItem('customer_name', customerName);
          if (phone) sessionStorage.setItem('customer_phone', phone);
        } catch { /* ignore */ }
      },
      updateName: (customerName) => set({ customerName }),
      logout: () => {
        set({ customerId: null, customerName: null, phone: null, token: null, isAuthenticated: false });
        try {
          sessionStorage.removeItem('customer_name');
          sessionStorage.removeItem('customer_phone');
        } catch { /* ignore */ }
      },
      getToken: () => get().token,
    }),
    { name: 'maitred-web-auth-v1' }
  )
);
