import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useCateringSessionStore = create(
  persist(
    (set) => ({
      orderType: 'Catering Order',
      eventName: '',
      date: '',
      time: '12:00 PM',
      occasion: '',
      guestCount: '50',
      serviceType: 'Delivery Only',
      address: '',
      customerName: '',
      customerPhone: '',
      specialRequirements: '',
      restaurantId: 1,
      restaurantName: 'MaitreD Restaurant',

      setOrderType: (orderType) => set({ orderType }),
      setRestaurant: (restaurantId, restaurantName) => set({ restaurantId, restaurantName: restaurantName || 'MaitreD Restaurant' }),
      setEventDetails: (details) => set((state) => ({ ...state, ...details })),
      reset: () =>
        set({
          orderType: 'Catering Order',
          eventName: '',
          date: '',
          time: '12:00 PM',
          occasion: '',
          guestCount: '50',
          serviceType: 'Delivery Only',
          address: '',
          specialRequirements: '',
        }),
    }),
    { name: 'maitred-web-catering-v1' }
  )
);
