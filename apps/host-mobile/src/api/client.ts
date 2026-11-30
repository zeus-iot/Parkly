// ============================================================
// Parkly Host Mobile — API Client
// Isolated token storage (@parkly_host_sec/ + host_access_token /
// host_refresh_token) and full Host Ops endpoints.
// ============================================================

import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { clearRestoreCredentialState } from '../services/restoreCredentials';

export const HOST_ACCESS_TOKEN_KEY = 'host_access_token';
export const HOST_REFRESH_TOKEN_KEY = 'host_refresh_token';

export function resolveBaseUrl(): string {
  const configured = process.env['EXPO_PUBLIC_API_URL'];
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== '127.0.0.1' && host !== 'localhost') {
      return `http://${host}:4000/api/v1`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api/v1';
  }
  return 'http://localhost:4000/api/v1';
}

export const BASE_URL = resolveBaseUrl();

export const tokenStorage = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return AsyncStorage.getItem(`@parkly_host_sec/${key}`);
    }
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(`@parkly_host_sec/${key}`, value);
      return;
    }
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Ignore secure store errors on unsupported runtimes
    }
  },
  async remove(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(`@parkly_host_sec/${key}`);
      return;
    }
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore cleanup errors
    }
  },
};

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await tokenStorage.get(HOST_ACCESS_TOKEN_KEY);
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config as
      | (typeof error.config & { _retry?: boolean; url?: string })
      | undefined;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      let newAccessToken: string | undefined;
      try {
        const refreshToken = await tokenStorage.get(HOST_REFRESH_TOKEN_KEY);
        if (!refreshToken) {
          throw new Error('No host refresh token available');
        }
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });
        newAccessToken = data?.data?.tokens?.accessToken;
        const newRefreshToken = data?.data?.tokens?.refreshToken;
        if (!newAccessToken) {
          throw new Error('Invalid refresh response');
        }
        await tokenStorage.set(HOST_ACCESS_TOKEN_KEY, newAccessToken);
        if (newRefreshToken) {
          await tokenStorage.set(HOST_REFRESH_TOKEN_KEY, newRefreshToken);
        }
      } catch {
        await Promise.all([
          tokenStorage.remove(HOST_ACCESS_TOKEN_KEY),
          tokenStorage.remove(HOST_REFRESH_TOKEN_KEY),
          clearRestoreCredentialState().catch(() => false),
        ]);
        return Promise.reject(error);
      }
      original.headers = original.headers ?? {};
      original.headers['Authorization'] = `Bearer ${newAccessToken}`;
      return api(original);
    } else if (
      error.response?.status === 401 &&
      (original?._retry || original?.url?.includes('/auth/refresh'))
    ) {
      await Promise.all([
        tokenStorage.remove(HOST_ACCESS_TOKEN_KEY),
        tokenStorage.remove(HOST_REFRESH_TOKEN_KEY),
        clearRestoreCredentialState().catch(() => false),
      ]);
    }
    return Promise.reject(error);
  },
);

// ============================================================
// Shared Host Domain Types & API Functions
// ============================================================

export type VehiclePayloadType = 'motorcycle' | 'compact' | 'sedan' | 'suv' | 'van' | 'truck';
export type SpaceType = 'commercial' | 'private_house' | 'apartment_bay' | 'gated_compound';
export type GovIdType = 'aadhaar' | 'pan' | 'passport' | 'voter_id';
export type OwnershipProofType =
  | 'property_tax'
  | 'electricity_bill'
  | 'sale_deed'
  | 'noc_society'
  | 'rental_agreement';
export type KycVerificationStatus = 'pending' | 'approved' | 'rejected';

export interface NotificationPreferencesPayload {
  bookingReminders: boolean;
  gateAlerts: boolean;
  paymentReceipts: boolean;
  promoOffers: boolean;
}

export interface CreateHostSpacePayload {
  name: string;
  description?: string;
  spaceType: SpaceType;
  entryInstructions?: string;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  state: string;
  pincode: string;
  totalCapacity: number;
  vehicleTypes: VehiclePayloadType[];
  evCharging: boolean;
  covered: boolean;
  securityLevel: 'none' | 'basic' | 'monitored' | 'staffed' | 'gated';
  hourlyRate: number;
  photoUrls?: string[];
  ownershipProofUrl?: string;
}

export interface HostKycPayload {
  kycFullName: string;
  kycPhone?: string;
  businessName?: string;
  panNumber?: string;
  govIdType: GovIdType;
  govIdNumberMasked: string;
  govIdDocumentUrl: string;
  ownershipProofType: OwnershipProofType;
  ownershipDocumentUrl: string;
  addressProofUrl?: string;
  plotPhotoUrls: string[];
  bankAccountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  kycNotes?: string;
}

export const authApi = {
  requestOtp: (phone: string) => api.post('/auth/otp/request', { phone }, { timeout: 4500 }),
  verifyOtp: (phone: string, otp: string, name?: string) =>
    api.post('/auth/otp/verify', { phone, otp, name }, { timeout: 5000 }),
  getMe: () => api.get('/auth/me', { timeout: 2500 }),
  updateMe: (payload: { name?: string; email?: string | null }) =>
    api.patch('/auth/me', payload),
  deleteMe: () => api.delete('/auth/me'),
  refresh: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),
  becomeHost: (payload?: { businessName?: string; bankAccount?: string; ifscCode?: string }) =>
    api.post('/auth/become-host', payload || {}),
};

export const hostApi = {
  listSpaces: () => api.get('/host/listings', { timeout: 4500 }),
  createSpace: (payload: CreateHostSpacePayload) => api.post('/host/listings', payload),
  updateSpace: (
    id: string,
    payload: Partial<CreateHostSpacePayload> & { status?: 'active' | 'inactive' },
  ) => api.patch(`/host/listings/${id}`, payload),
  deleteSpace: (id: string) => api.delete(`/host/listings/${id}`),
  getUploadUrl: (id: string, filename: string) =>
    api.post(`/host/listings/${id}/upload-url`, { filename }),
  aiVerify: (id: string, payload?: { documentUrls?: string[]; photoUrls?: string[] }) =>
    api.post(`/host/listings/${id}/ai-verify`, payload || {}),
  getBookings: (status?: string) => api.get('/host/bookings', { params: { status }, timeout: 4500 }),
  getRevenue: () => api.get('/host/revenue', { timeout: 4500 }),
  getPayouts: () => api.get('/host/payouts', { timeout: 4500 }),
  requestPayout: (amount: number) => api.post('/host/payouts', { amount }),
  getKyc: () => api.get('/host/kyc', { timeout: 4500 }),
  submitKyc: (payload: HostKycPayload) => api.put('/host/kyc', payload),
};

export const bookingGateApi = {
  verifyPass: (payload: {
    qrToken?: string;
    bookingId?: string;
    gateCode?: string;
    action?: 'verify' | 'check_in' | 'check_out';
  }) => api.post('/bookings/verify-pass', payload),
  verifyQr: (token: string, action?: 'verify' | 'check_in' | 'check_out') =>
    api.get('/bookings/verify-qr', { params: { token, ...(action ? { action } : {}) } }),
  checkIn: (id: string, gateCode?: string) =>
    api.post(`/bookings/${id}/check-in`, gateCode ? { gateCode } : {}),
  checkOut: (id: string) => api.post(`/bookings/${id}/check-out`, {}),
};

export const occupancyApi = {
  getCurrent: (spaceId: string) => api.get(`/occupancy/current/${spaceId}`, { timeout: 2500 }),
  ingest: (payload: {
    spaceId: string;
    occupiedSlots: number;
    totalSlots: number;
    source: 'sensor' | 'manual' | 'simulator';
    sensorId?: string;
  }) => api.post('/occupancy/ingest', payload),
};

export const notificationApi = {
  list: () => api.get('/notifications'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  registerDevice: (token: string, platform: string = 'expo') =>
    api.post('/notifications/devices', { token, platform }),
  getPreferences: () => api.get('/notifications/preferences'),
  updatePreferences: (prefs: NotificationPreferencesPayload) =>
    api.put('/notifications/preferences', prefs),
};

export default api;
