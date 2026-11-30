// ============================================================
// Parkly Host Mobile — Type-safe AsyncStorage Cache Utility
// Strictly isolated under @parkly_host_cache/ to avoid colliding with
// the Driver Mobile app (@parkly/) on shared Expo Web / Android runtimes.
// ============================================================

import AsyncStorage from '@react-native-async-storage/async-storage';

export const CACHE_KEYS = {
  USER_PROFILE: '@parkly_host_cache/user_profile',
  DEMO_MODE: '@parkly_host_cache/demo_mode',
  HOST_SPACES: '@parkly_host_cache/spaces',
  HOST_BOOKINGS: '@parkly_host_cache/bookings',
  HOST_KYC: '@parkly_host_cache/kyc',
  HOST_REVENUE: '@parkly_host_cache/revenue',
  HOST_OCCUPANCY: '@parkly_host_cache/occupancy',
  NOTIFICATION_PREFS: '@parkly_host_cache/notification_prefs',
  NOTIFICATION_INBOX: '@parkly_host_cache/notification_inbox',
} as const;

export type CacheKey = (typeof CACHE_KEYS)[keyof typeof CACHE_KEYS];

export interface CacheEnvelope<T> {
  timestamp: number;
  ttlMs?: number;
  data: T;
}

export const MAX_CACHE_ENTRY_CHARS = 512 * 1024;

export async function cacheSet<T>(key: string, data: T, ttlMs?: number): Promise<void> {
  try {
    const envelope: CacheEnvelope<T> = {
      timestamp: Date.now(),
      ttlMs,
      data,
    };
    const serialized = JSON.stringify(envelope);
    if (serialized.length > MAX_CACHE_ENTRY_CHARS) {
      console.warn(`[HostCache] Skipping oversized cache write for "${key}" (${serialized.length} chars)`);
      return;
    }
    await AsyncStorage.setItem(key, serialized);
  } catch (err) {
    console.warn(`[HostCache] Error setting key "${key}":`, err);
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;

    if (raw.length > MAX_CACHE_ENTRY_CHARS) {
      console.warn(`[HostCache] Evicting oversized key "${key}" (${raw.length} chars)`);
      await AsyncStorage.removeItem(key);
      return null;
    }

    let envelope: CacheEnvelope<T> | null = null;
    try {
      envelope = JSON.parse(raw) as CacheEnvelope<T> | null;
    } catch {
      await AsyncStorage.removeItem(key);
      return null;
    }
    if (!envelope || typeof envelope !== 'object' || !('data' in envelope)) {
      await AsyncStorage.removeItem(key);
      return null;
    }
    if (envelope.ttlMs && Date.now() - envelope.timestamp > envelope.ttlMs) {
      await AsyncStorage.removeItem(key);
      return null;
    }
    return envelope.data;
  } catch (err) {
    console.warn(`[HostCache] Error getting key "${key}":`, err);
    return null;
  }
}

export async function cacheRemove(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch (err) {
    console.warn(`[HostCache] Error removing key "${key}":`, err);
  }
}

export async function cacheClearHostData(): Promise<void> {
  try {
    const keys = Object.values(CACHE_KEYS);
    if (typeof AsyncStorage.multiRemove === 'function') {
      await AsyncStorage.multiRemove(keys);
    } else {
      await Promise.all(keys.map((k) => AsyncStorage.removeItem(k)));
    }
  } catch (err) {
    console.warn('[HostCache] Error clearing Parkly Host cache keys:', err);
  }
}
