import { create } from 'zustand';
import {
  hostApi,
  type GovIdType,
  type HostKycPayload,
  type KycVerificationStatus,
  type OwnershipProofType,
} from '../api/client';
import { useHostAuthStore } from './hostAuth.store';
import { cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';

export interface StoredHostKyc extends HostKycPayload {
  id: string;
  userId: string;
  verificationStatus: KycVerificationStatus;
  reviewNotes?: string;
  submittedAt: string;
  updatedAt: string;
}

interface HostKycState {
  hostKyc: StoredHostKyc | null;
  loading: boolean;
  saving: boolean;

  loadKyc: () => Promise<void>;
  submitHostKyc: (payload: HostKycPayload) => Promise<StoredHostKyc>;
}

export function maskGovIdNumber(govIdType: GovIdType, rawValue: string): string {
  const clean = rawValue.trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  if (govIdType === 'aadhaar' && clean.length >= 8) {
    return `XXXX-XXXX-${clean.slice(-4)}`;
  }
  return `${'X'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatOwnershipProofLabel(type?: OwnershipProofType | string): string {
  switch (type) {
    case 'property_tax':
      return 'Property Tax Receipt';
    case 'electricity_bill':
      return 'Electricity / EB Bill';
    case 'sale_deed':
      return 'Registered Sale Deed';
    case 'noc_society':
      return 'Apartment / Society NOC';
    case 'rental_agreement':
      return 'Rental Agreement + Owner NOC';
    default:
      return 'Property Proof';
  }
}

export const useHostKycStore = create<HostKycState>((set) => ({
  hostKyc: null,
  loading: false,
  saving: false,

  loadKyc: async () => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ loading: true });

    try {
      if (isDemo) {
        const cached = await cacheGet<StoredHostKyc>(CACHE_KEYS.HOST_KYC);
        set({ hostKyc: cached, loading: false });
        return;
      }

      const hRes = await hostApi.getKyc().catch(() => null);
      const rawHost = hRes?.data?.data?.kyc as any;
      const serverHost: StoredHostKyc | null =
        rawHost && rawHost.submittedAt
          ? {
              id: String(rawHost.id),
              userId: String(rawHost.userId),
              kycFullName: rawHost.kycFullName || '',
              kycPhone: rawHost.kycPhone || undefined,
              businessName: rawHost.businessName || undefined,
              panNumber: rawHost.panNumber || undefined,
              govIdType: (rawHost.govIdType || 'aadhaar') as GovIdType,
              govIdNumberMasked: rawHost.govIdNumberMasked || '',
              govIdDocumentUrl: rawHost.govIdDocumentUrl || '',
              ownershipProofType: (rawHost.ownershipProofType || 'property_tax') as OwnershipProofType,
              ownershipDocumentUrl: rawHost.ownershipDocumentUrl || '',
              addressProofUrl: rawHost.addressProofUrl || undefined,
              plotPhotoUrls: Array.isArray(rawHost.plotPhotoUrls) ? rawHost.plotPhotoUrls : [],
              bankAccountNumber: rawHost.bankAccountNumber || undefined,
              ifscCode: rawHost.ifscCode || undefined,
              upiId: rawHost.upiId || undefined,
              kycNotes: rawHost.kycNotes || undefined,
              verificationStatus: (rawHost.verificationStatus || 'pending') as KycVerificationStatus,
              reviewNotes: rawHost.reviewNotes || undefined,
              submittedAt: String(rawHost.submittedAt),
              updatedAt: String(rawHost.updatedAt || rawHost.submittedAt),
            }
          : null;

      const cached = await cacheGet<StoredHostKyc>(CACHE_KEYS.HOST_KYC);
      const nextH = serverHost ?? cached ?? null;
      if (nextH) await cacheSet(CACHE_KEYS.HOST_KYC, nextH);
      set({ hostKyc: nextH, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  submitHostKyc: async (payload: HostKycPayload) => {
    const auth = useHostAuthStore.getState();
    set({ saving: true });

    try {
      const normalized: HostKycPayload = {
        ...payload,
        kycFullName: payload.kycFullName.trim(),
        panNumber: payload.panNumber?.trim().toUpperCase() || undefined,
        ifscCode: payload.ifscCode?.trim().toUpperCase() || undefined,
        govIdNumberMasked: maskGovIdNumber(payload.govIdType, payload.govIdNumberMasked),
      };

      let saved: StoredHostKyc;
      if (auth.isDemoMode) {
        const now = new Date().toISOString();
        saved = {
          ...normalized,
          id: `hkyc-${Date.now()}`,
          userId: auth.user?.id || 'demo-host',
          verificationStatus: 'pending',
          reviewNotes: 'Host ID, ownership document, and plot photos stored for team verification.',
          submittedAt: now,
          updatedAt: now,
        };
      } else {
        if (auth.user && auth.user.role === 'driver') {
          await auth.activateHostAccount({
            businessName: payload.businessName,
            bankAccount: payload.bankAccountNumber,
            ifscCode: payload.ifscCode,
          }).catch(() => {});
        }
        const { data } = await hostApi.submitKyc(normalized);
        const raw = data?.data?.kyc || {};
        saved = {
          ...normalized,
          id: String(raw.id || `hkyc-${Date.now()}`),
          userId: String(raw.userId || auth.user?.id || ''),
          verificationStatus: (raw.verificationStatus || 'pending') as KycVerificationStatus,
          reviewNotes: raw.reviewNotes || undefined,
          submittedAt: String(raw.submittedAt || new Date().toISOString()),
          updatedAt: String(raw.updatedAt || new Date().toISOString()),
        };
      }

      await cacheSet(CACHE_KEYS.HOST_KYC, saved);
      set({ hostKyc: saved, saving: false });
      return saved;
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },
}));
