import { create } from 'zustand';
import {
  authApi,
  HOST_ACCESS_TOKEN_KEY,
  HOST_REFRESH_TOKEN_KEY,
  tokenStorage,
} from '../api/client';
import { cacheClearHostData, cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';
import { classifyApiError } from '../utils/apiErrors';
import {
  createDemoHostBookings,
  createDemoHostRevenue,
  createDemoHostSpaces,
  DEMO_HOST_USER,
} from '../data/hostDemoFixtures';
import { registerForPushNotificationsAsync } from '../services/notifications';
import { clearRestoreCredentialState } from '../services/restoreCredentials';

export interface HostAuthUser {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: 'driver' | 'host' | 'admin';
}

export interface HostAuthState {
  user: HostAuthUser | null;
  isAuthenticated: boolean;
  isHydrated: boolean;
  isLoading: boolean;
  isOffline: boolean;
  isDemoMode: boolean;
  error: string | null;

  setDemoMode: (enabled: boolean) => Promise<void>;
  enterDemoMode: (phone?: string, name?: string) => Promise<HostAuthUser>;
  requestOtp: (phone: string) => Promise<string | undefined>;
  verifyOtp: (phone: string, otp: string, name?: string) => Promise<HostAuthUser>;
  activateHostAccount: (payload?: {
    businessName?: string;
    bankAccount?: string;
    ifscCode?: string;
  }) => Promise<HostAuthUser>;
  updateProfile: (payload: { name?: string; email?: string | null }) => Promise<HostAuthUser>;
  deleteAccount: () => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  setOfflineStatus: (offline: boolean) => void;
  clearError: () => void;
}

export const useHostAuthStore = create<HostAuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isHydrated: false,
  isLoading: false,
  isOffline: false,
  isDemoMode: false,
  error: null,

  setDemoMode: async (enabled: boolean) => {
    await cacheSet(CACHE_KEYS.DEMO_MODE, enabled);
    set({ isDemoMode: enabled, error: null });
  },

  enterDemoMode: async (phone?: string, name?: string) => {
    const demoHost: HostAuthUser = {
      ...DEMO_HOST_USER,
      ...(phone ? { phone } : {}),
      ...(name?.trim() ? { name: name.trim() } : {}),
      role: 'host',
    };

    await cacheSet(CACHE_KEYS.DEMO_MODE, true);
    await cacheSet(CACHE_KEYS.USER_PROFILE, demoHost);

    const existingSpaces = await cacheGet(CACHE_KEYS.HOST_SPACES);
    if (!existingSpaces) {
      await cacheSet(CACHE_KEYS.HOST_SPACES, createDemoHostSpaces());
    }
    const existingBookings = await cacheGet(CACHE_KEYS.HOST_BOOKINGS);
    if (!existingBookings) {
      await cacheSet(CACHE_KEYS.HOST_BOOKINGS, createDemoHostBookings());
    }
    const existingRev = await cacheGet(CACHE_KEYS.HOST_REVENUE);
    if (!existingRev) {
      await cacheSet(CACHE_KEYS.HOST_REVENUE, createDemoHostRevenue());
    }

    set({
      user: demoHost,
      isAuthenticated: true,
      isHydrated: true,
      isDemoMode: true,
      isOffline: false,
      isLoading: false,
      error: null,
    });

    return demoHost;
  },

  requestOtp: async (phone: string) => {
    set({ isLoading: true, error: null });

    if (get().isDemoMode) {
      set({ isLoading: false });
      return '123456';
    }

    try {
      const { data } = await authApi.requestOtp(phone);
      return data?.data?.devOtp as string | undefined;
    } catch (err: unknown) {
      const classified = classifyApiError(err, 'Failed to send OTP');
      set({ error: classified.message, isOffline: classified.kind === 'offline' });
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  verifyOtp: async (phone: string, otp: string, name?: string) => {
    set({ isLoading: true, error: null });

    if (get().isDemoMode) {
      if (otp !== '123456') {
        const message = 'In Demo Mode, enter code 123456 to continue.';
        set({ error: message, isLoading: false });
        throw new Error(message);
      }
      return await get().enterDemoMode(phone, name);
    }

    try {
      const { data } = await authApi.verifyOtp(phone, otp, name);
      const { user, tokens } = data.data as {
        user: HostAuthUser;
        tokens: { accessToken: string; refreshToken?: string };
      };

      await tokenStorage.set(HOST_ACCESS_TOKEN_KEY, tokens.accessToken);
      if (tokens.refreshToken) {
        await tokenStorage.set(HOST_REFRESH_TOKEN_KEY, tokens.refreshToken);
      }
      await cacheSet(CACHE_KEYS.USER_PROFILE, user);
      await cacheSet(CACHE_KEYS.DEMO_MODE, false);

      set({
        user,
        isAuthenticated: true,
        isHydrated: true,
        isDemoMode: false,
        isOffline: false,
        isLoading: false,
      });

      registerForPushNotificationsAsync(true).catch(() => {});
      return user;
    } catch (err: unknown) {
      const classified = classifyApiError(err, 'Invalid OTP');
      set({
        error: classified.message,
        isOffline: classified.kind === 'offline',
        isLoading: false,
      });
      throw err;
    }
  },

  activateHostAccount: async (payload?: {
    businessName?: string;
    bankAccount?: string;
    ifscCode?: string;
  }) => {
    set({ isLoading: true, error: null });
    const current = get().user;

    if (get().isDemoMode) {
      const upgraded: HostAuthUser = {
        ...(current || DEMO_HOST_USER),
        role: 'host',
      };
      await cacheSet(CACHE_KEYS.USER_PROFILE, upgraded);
      set({ user: upgraded, isAuthenticated: true, isLoading: false });
      return upgraded;
    }

    try {
      const { data } = await authApi.becomeHost(payload);
      const nextUser = data?.data?.user as HostAuthUser | undefined;
      const nextTokens = data?.data?.tokens as
        | { accessToken: string; refreshToken?: string }
        | undefined;

      if (!nextUser || !nextTokens?.accessToken) {
        throw new Error('Invalid host activation response from auth service');
      }

      await tokenStorage.set(HOST_ACCESS_TOKEN_KEY, nextTokens.accessToken);
      if (nextTokens.refreshToken) {
        await tokenStorage.set(HOST_REFRESH_TOKEN_KEY, nextTokens.refreshToken);
      }
      await cacheSet(CACHE_KEYS.USER_PROFILE, nextUser);

      set({
        user: nextUser,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
      return nextUser;
    } catch (err: unknown) {
      const classified = classifyApiError(err, 'Unable to activate Host account.');
      set({ error: classified.message, isLoading: false });
      throw err;
    }
  },

  updateProfile: async (payload: { name?: string; email?: string | null }) => {
    const current = get().user;
    if (get().isDemoMode && current) {
      const updated: HostAuthUser = {
        ...current,
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.email !== undefined ? { email: payload.email || undefined } : {}),
      };
      await cacheSet(CACHE_KEYS.USER_PROFILE, updated);
      set({ user: updated });
      return updated;
    }

    const { data } = await authApi.updateMe(payload);
    const updatedUser = data?.data?.user as HostAuthUser;
    if (updatedUser) {
      await cacheSet(CACHE_KEYS.USER_PROFILE, updatedUser);
      set({ user: updatedUser });
    }
    return updatedUser;
  },

  deleteAccount: async () => {
    if (!get().isDemoMode) {
      await authApi.deleteMe();
    }
    await get().logout();
  },

  logout: async () => {
    try {
      await tokenStorage.remove(HOST_ACCESS_TOKEN_KEY);
      await tokenStorage.remove(HOST_REFRESH_TOKEN_KEY);
    } catch {
      // Ignore cleanup errors
    }
    await clearRestoreCredentialState().catch(() => false);
    await cacheClearHostData();
    set({
      user: null,
      isAuthenticated: false,
      isDemoMode: false,
      isOffline: false,
      error: null,
    });
  },

  loadUser: async () => {
    const [savedDemo, token, cachedUser] = await Promise.all([
      cacheGet<boolean>(CACHE_KEYS.DEMO_MODE).catch(() => null),
      tokenStorage.get(HOST_ACCESS_TOKEN_KEY).catch(() => null),
      cacheGet<HostAuthUser>(CACHE_KEYS.USER_PROFILE).catch(() => null),
    ]);

    if (savedDemo === true) {
      set({
        user: cachedUser || DEMO_HOST_USER,
        isAuthenticated: true,
        isDemoMode: true,
        isOffline: false,
        isHydrated: true,
      });
      return;
    }

    if (!token) {
      set({ user: null, isAuthenticated: false, isHydrated: true, isDemoMode: false });
      return;
    }

    const revalidate = async () => {
      try {
        const { data } = await authApi.getMe();
        const freshUser = data?.data?.user as HostAuthUser | undefined;
        if (freshUser) {
          await cacheSet(CACHE_KEYS.USER_PROFILE, freshUser);
          set({ user: freshUser, isAuthenticated: true, isOffline: false, isHydrated: true });
        } else {
          set({ isHydrated: true });
        }
      } catch (err: unknown) {
        const classified = classifyApiError(err);
        if (classified.kind === 'session-expired' || classified.kind === 'restricted') {
          await Promise.all([
            tokenStorage.remove(HOST_ACCESS_TOKEN_KEY),
            tokenStorage.remove(HOST_REFRESH_TOKEN_KEY),
            clearRestoreCredentialState().catch(() => false),
          ]);
          set({ user: null, isAuthenticated: false, isOffline: false, isHydrated: true });
        } else if (cachedUser) {
          set({ isOffline: true, isHydrated: true });
        } else {
          set({ user: null, isAuthenticated: false, isOffline: true, isHydrated: true });
        }
      }
    };

    // Stale-while-revalidate: unblock UI immediately when cached session exists
    if (cachedUser) {
      set({
        user: cachedUser,
        isAuthenticated: true,
        isOffline: false,
        isDemoMode: false,
        isHydrated: true,
      });
      void revalidate();
      return;
    }

    await revalidate();
  },

  setOfflineStatus: (offline: boolean) => set({ isOffline: offline }),

  clearError: () => set({ error: null }),
}));
