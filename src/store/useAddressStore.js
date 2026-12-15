import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAddressStore = create(
  persist(
    (set) => ({
      addresses: [],
      selectedDeliveryAddress: null,
      selectedAddressId: undefined,

      setAddresses: (addresses) => set({ addresses }),
      setSelectedDeliveryAddress: (selectedDeliveryAddress, selectedAddressId) =>
        set({ selectedDeliveryAddress, selectedAddressId }),
      addAddress: (address) => set((s) => ({ addresses: [...s.addresses, address] })),
      clearAddresses: () => set({ addresses: [], selectedDeliveryAddress: null, selectedAddressId: undefined }),
    }),
    { name: 'maitred-web-address-v1' }
  )
);
