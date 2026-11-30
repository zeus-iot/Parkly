const mockMemoryStorage = new Map<string, string>();
const mockSecureMemory = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockMemoryStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, val: string) => {
    mockMemoryStorage.set(key, val);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockMemoryStorage.delete(key);
  }),
  multiRemove: jest.fn(async (keys: string[]) => {
    keys.forEach((k) => mockMemoryStorage.delete(k));
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockSecureMemory.set(key, val);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureMemory.delete(key);
  }),
}));

jest.mock('../services/notifications', () => ({
  registerForPushNotificationsAsync: jest.fn(async () => ({
    granted: true,
    platform: 'android',
    registeredOnServer: true,
  })),
}));

jest.mock('../services/restoreCredentials', () => ({
  clearRestoreCredentialState: jest.fn(async () => true),
}));

jest.mock('../api/client', () => {
  const realTokenStorage = {
    get: jest.fn(async (key: string) => mockSecureMemory.get(key) ?? null),
    set: jest.fn(async (key: string, val: string) => {
      mockSecureMemory.set(key, val);
    }),
    remove: jest.fn(async (key: string) => {
      mockSecureMemory.delete(key);
    }),
  };
  return {
    HOST_ACCESS_TOKEN_KEY: 'host_access_token',
    HOST_REFRESH_TOKEN_KEY: 'host_refresh_token',
    tokenStorage: realTokenStorage,
    authApi: {
      requestOtp: jest.fn(),
      verifyOtp: jest.fn(),
      getMe: jest.fn(),
      updateMe: jest.fn(),
      deleteMe: jest.fn(),
      becomeHost: jest.fn(),
    },
  };
});

import {
  authApi,
  HOST_ACCESS_TOKEN_KEY,
  HOST_REFRESH_TOKEN_KEY,
  tokenStorage,
} from '../api/client';
import { useHostAuthStore } from '../store/hostAuth.store';
import { DEMO_HOST_USER } from '../data/hostDemoFixtures';
import { clearRestoreCredentialState } from '../services/restoreCredentials';

describe('useHostAuthStore — host login, role upgrade & token isolation', () => {
  beforeEach(() => {
    mockMemoryStorage.clear();
    mockSecureMemory.clear();
    jest.clearAllMocks();
    useHostAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isHydrated: false,
      isLoading: false,
      isOffline: false,
      isDemoMode: false,
      error: null,
    });
  });

  it('rejects honestly when live requestOtp fails offline', async () => {
    (authApi.requestOtp as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));

    await expect(useHostAuthStore.getState().requestOtp('+919840123456')).rejects.toThrow(
      'Network Error',
    );
    expect(useHostAuthStore.getState().isOffline).toBe(true);
    expect(useHostAuthStore.getState().isDemoMode).toBe(false);
  });

  it('persists isolated host tokens on verifyOtp and upgrades driver -> host via becomeHost', async () => {
    const driverUser = {
      id: 'usr-100',
      name: 'Karthik S',
      phone: '+919840123456',
      role: 'driver' as const,
    };
    (authApi.verifyOtp as jest.Mock).mockResolvedValueOnce({
      data: {
        data: {
          user: driverUser,
          tokens: { accessToken: 'drv-jwt', refreshToken: 'drv-ref' },
        },
      },
    });

    const verified = await useHostAuthStore.getState().verifyOtp('+919840123456', '654321', 'Karthik S');
    expect(verified.role).toBe('driver');
    expect(tokenStorage.set).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY, 'drv-jwt');
    expect(tokenStorage.set).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY, 'drv-ref');

    const hostUser = { ...driverUser, role: 'host' as const };
    (authApi.becomeHost as jest.Mock).mockResolvedValueOnce({
      data: {
        data: {
          user: hostUser,
          tokens: { accessToken: 'host-jwt-fresh', refreshToken: 'host-ref-fresh' },
        },
      },
    });

    const upgraded = await useHostAuthStore.getState().activateHostAccount({
      businessName: 'Thirumalai Driveway',
      ifscCode: 'SBIN0001234',
    });

    expect(upgraded.role).toBe('host');
    expect(mockSecureMemory.get('host_access_token')).toBe('host-jwt-fresh');
    expect(mockSecureMemory.get('host_refresh_token')).toBe('host-ref-fresh');
    expect(useHostAuthStore.getState().user?.role).toBe('host');
  });

  it('requires 123456 in Host Demo Mode and authenticates as DEMO_HOST_USER', async () => {
    await useHostAuthStore.getState().setDemoMode(true);
    const devOtp = await useHostAuthStore.getState().requestOtp('+919840123456');
    expect(devOtp).toBe('123456');

    await expect(useHostAuthStore.getState().verifyOtp('+919840123456', '000000')).rejects.toThrow(
      /123456/,
    );

    const host = await useHostAuthStore.getState().verifyOtp('+919840123456', '123456', 'Karthik Host');
    expect(host.id).toBe(DEMO_HOST_USER.id);
    expect(host.role).toBe('host');
    expect(useHostAuthStore.getState().isDemoMode).toBe(true);
  });

  it('clears expired host tokens when loadUser receives 401', async () => {
    mockSecureMemory.set(HOST_ACCESS_TOKEN_KEY, 'stale-host-jwt');
    mockSecureMemory.set(HOST_REFRESH_TOKEN_KEY, 'stale-host-ref');
    (authApi.getMe as jest.Mock).mockRejectedValueOnce({
      response: { status: 401, data: { error: { message: 'Session expired' } } },
    });

    await useHostAuthStore.getState().loadUser();

    expect(mockSecureMemory.has(HOST_ACCESS_TOKEN_KEY)).toBe(false);
    expect(useHostAuthStore.getState().isAuthenticated).toBe(false);
    expect(useHostAuthStore.getState().isHydrated).toBe(true);
  });

  it('clears all host tokens and @parkly_host_cache/* entries on logout', async () => {
    await useHostAuthStore.getState().enterDemoMode('+919840123456');
    mockSecureMemory.set(HOST_ACCESS_TOKEN_KEY, 'host-jwt');
    mockMemoryStorage.set('@parkly_host_cache/occupancy', '{"data":1}');

    await useHostAuthStore.getState().logout();

    expect(mockSecureMemory.has(HOST_ACCESS_TOKEN_KEY)).toBe(false);
    expect(mockMemoryStorage.size).toBe(0);
    expect(clearRestoreCredentialState).toHaveBeenCalled();
    expect(useHostAuthStore.getState().isAuthenticated).toBe(false);
    expect(useHostAuthStore.getState().isDemoMode).toBe(false);
  });

  it('calls authApi.deleteMe and clears host tokens, cache, and restore credentials on deleteAccount', async () => {
    mockSecureMemory.set(HOST_ACCESS_TOKEN_KEY, 'host-live-jwt');
    mockMemoryStorage.set('@parkly_host_cache/spaces', '{"data":[]}');
    (authApi.deleteMe as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
    useHostAuthStore.setState({
      user: { id: 'h1', name: 'Karthik', phone: '+919840123456', role: 'host' },
      isAuthenticated: true,
      isDemoMode: false,
    });

    await useHostAuthStore.getState().deleteAccount();

    expect(authApi.deleteMe).toHaveBeenCalledTimes(1);
    expect(clearRestoreCredentialState).toHaveBeenCalled();
    expect(mockSecureMemory.has(HOST_ACCESS_TOKEN_KEY)).toBe(false);
    expect(mockMemoryStorage.size).toBe(0);
    expect(useHostAuthStore.getState().isAuthenticated).toBe(false);
    expect(useHostAuthStore.getState().user).toBeNull();
  });

  it('hydrates cached host session immediately without blocking on /auth/me', async () => {
    const cachedHost = {
      id: 'usr-host-fast',
      name: 'Karthik Fast',
      phone: '+919840123456',
      role: 'host',
    };
    mockSecureMemory.set(HOST_ACCESS_TOKEN_KEY, 'cached-host-jwt');
    mockMemoryStorage.set(
      '@parkly_host_cache/user_profile',
      JSON.stringify({ timestamp: Date.now(), data: cachedHost }),
    );
    (authApi.getMe as jest.Mock).mockReturnValueOnce(new Promise(() => {}));

    await useHostAuthStore.getState().loadUser();

    const state = useHostAuthStore.getState();
    expect(state.isHydrated).toBe(true);
    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toEqual(cachedHost);
  });
});
