import { create } from 'zustand';
import {
  authApi,
  type DriverKycPayload,
  type GovIdType,
  type KycVerificationStatus,
} from '../api/client';
import { useAuthStore } from './auth.store';
import { cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';

export interface StoredDriverKyc extends DriverKycPayload {
  id: string;
  userId: string;
  status: KycVerificationStatus;
  reviewNotes?: string;
  submittedAt: string;
  updatedAt: string;
}

interface KycState {
  driverKyc: StoredDriverKyc | null;
  loading: boolean;
  saving: boolean;

  loadKycs: () => Promise<void>;
  submitDriverKyc: (payload: DriverKycPayload) => Promise<StoredDriverKyc>;
}

export function maskGovIdNumber(govIdType: GovIdType, rawValue: string): string {
  const clean = rawValue.trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  if (govIdType === 'aadhaar' && clean.length >= 8) {
    return `XXXX-XXXX-${clean.slice(-4)}`;
  }
  return `${'X'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export const useKycStore = create<KycState>((set) => ({
  driverKyc: null,
  loading: false,
  saving: false,

  loadKycs: async () => {
    const isDemo = useAuthStore.getState().isDemoMode;
    set({ loading: true });

    try {
      if (isDemo) {
        const cached = await cacheGet<StoredDriverKyc>(CACHE_KEYS.DRIVER_KYC);
        set({ driverKyc: cached, loading: false });
        return;
      }

      const dRes = await authApi.getDriverKyc().catch(() => null);
      const serverDriver = dRes?.data?.data?.kyc as StoredDriverKyc | null | undefined;
      const cachedD = await cacheGet<StoredDriverKyc>(CACHE_KEYS.DRIVER_KYC);

      const nextD = serverDriver ?? cachedD ?? null;
      if (nextD) await cacheSet(CACHE_KEYS.DRIVER_KYC, nextD);
      set({ driverKyc: nextD, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  submitDriverKyc: async (payload: DriverKycPayload) => {
    const auth = useAuthStore.getState();
    set({ saving: true });
    try {
      const normalized: DriverKycPayload = {
        ...payload,
        fullName: payload.fullName.trim(),
        drivingLicenseNumber: payload.drivingLicenseNumber.trim().toUpperCase().replace(/\s+/g, ''),
        vehiclePlate: payload.vehiclePlate.trim().toUpperCase().replace(/\s+/g, ''),
        rcNumber: payload.rcNumber.trim().toUpperCase().replace(/\s+/g, ''),
        govIdNumberMasked: maskGovIdNumber(payload.govIdType, payload.govIdNumberMasked),
      };

      let saved: StoredDriverKyc;
      if (auth.isDemoMode) {
        const now = new Date().toISOString();
        saved = {
          ...normalized,
          id: `dkyc-${Date.now()}`,
          userId: auth.user?.id || 'demo-driver',
          status: 'pending',
          reviewNotes: 'Documents stored locally and queued for Parkly Verification Team review.',
          submittedAt: now,
          updatedAt: now,
        };
      } else {
        const { data } = await authApi.submitDriverKyc(normalized);
        saved = data?.data?.kyc as StoredDriverKyc;
      }

      await cacheSet(CACHE_KEYS.DRIVER_KYC, saved);
      set({ driverKyc: saved, saving: false });
      return saved;
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },
}));
