import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const sanitizeName = (s = '') =>
  s.replace(/Data\s*Udi?p+i/gi, 'MaitreD').replace(/Grand\s*Udipi/gi, 'MaitreD');

export const DEFAULT_OUTLET = {
  id: '1',
  restaurant_id: 1,
  name: 'MaitreD Restaurant',
  address: '',
  open: true,
  comingSoon: false,
};

/**
 * Selected outlet + menu cache. Mirrors the mobile `useRestaurantStore` and keeps the
 * legacy `selected_restaurant_id` / `selected_restaurant_name` localStorage keys in sync
 * so the existing dine-in / take-away pages keep working.
 */
export const useRestaurantStore = create(
  persist(
    (set) => ({
      selectedOutlet: DEFAULT_OUTLET,
      categories: [{ id: 'all', label: 'All Menu' }],
      menuItems: [],

      setSelectedOutlet: (outlet) => {
        const o = outlet || DEFAULT_OUTLET;
        const sanitized = o.name ? { ...o, name: sanitizeName(o.name), address: sanitizeName(o.address || '') } : o;
        const rid = sanitized.restaurant_id ?? sanitized.id;
        try {
          localStorage.setItem('selected_restaurant_id', String(rid));
          localStorage.setItem('selected_restaurant_name', sanitized.name || 'MaitreD Restaurant');
        } catch { /* ignore */ }
        set({ selectedOutlet: sanitized });
      },
      setCategories: (categories) => set({ categories }),
      setMenuItems: (menuItems) => set({ menuItems }),
    }),
    {
      name: 'maitred-web-restaurant-v1',
      partialize: (s) => ({ selectedOutlet: s.selectedOutlet }),
    }
  )
);
