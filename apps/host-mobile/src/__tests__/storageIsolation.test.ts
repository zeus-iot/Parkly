const mockMemoryStorage = new Map<string, string>();

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { hostUri: undefined as string | undefined },
  },
}));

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
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('../services/restoreCredentials', () => ({
  clearRestoreCredentialState: jest.fn(async () => true),
}));

import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import api, {
  HOST_ACCESS_TOKEN_KEY,
  HOST_REFRESH_TOKEN_KEY,
  resolveBaseUrl,
  tokenStorage,
} from '../api/client';
import { CACHE_KEYS } from '../utils/cache';
import { clearRestoreCredentialState } from '../services/restoreCredentials';

describe('host-mobile storage isolation & baseUrl resolution', () => {
  const originalEnvUrl = process.env['EXPO_PUBLIC_API_URL'];
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockMemoryStorage.clear();
  });

  afterEach(() => {
    process.env['EXPO_PUBLIC_API_URL'] = originalEnvUrl;
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    (Constants.expoConfig as { hostUri?: string }).hostUri = undefined;
  });

  it('namespaces all cache keys under @parkly_host_cache/ and uses host token keys', async () => {
    for (const key of Object.values(CACHE_KEYS)) {
      expect(key.startsWith('@parkly_host_cache/')).toBe(true);
    }
    expect(HOST_ACCESS_TOKEN_KEY).toBe('host_access_token');
    expect(HOST_REFRESH_TOKEN_KEY).toBe('host_refresh_token');

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    await tokenStorage.set(HOST_ACCESS_TOKEN_KEY, 'host-jwt-123');
    expect(mockMemoryStorage.get('@parkly_host_sec/host_access_token')).toBe('host-jwt-123');
    expect(await tokenStorage.get(HOST_ACCESS_TOKEN_KEY)).toBe('host-jwt-123');
  });

  it('derives LAN API URL or Android emulator 10.0.2.2 fallback', () => {
    delete process.env['EXPO_PUBLIC_API_URL'];
    (Constants.expoConfig as { hostUri?: string }).hostUri = '192.168.1.50:8081';
    expect(resolveBaseUrl()).toBe('http://192.168.1.50:4000/api/v1');

    (Constants.expoConfig as { hostUri?: string }).hostUri = 'localhost:8081';
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    expect(resolveBaseUrl()).toBe('http://10.0.2.2:4000/api/v1');
  });

  it('clears host tokens and restore credentials when 401 refresh fails', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const rejectedHandler = (api.interceptors.response as unknown as {
      handlers: Array<{ rejected: (err: unknown) => Promise<unknown> }>;
    }).handlers[0]!.rejected;

    await expect(
      rejectedHandler({
        response: { status: 401 },
        config: { url: '/host/listings', headers: {} },
      }),
    ).rejects.toBeDefined();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY);
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('clears host tokens and restore credentials when a retried request (_retry: true) still returns 401', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const rejectedHandler = (api.interceptors.response as unknown as {
      handlers: Array<{ rejected: (err: unknown) => Promise<unknown> }>;
    }).handlers[0]!.rejected;

    await expect(
      rejectedHandler({
        response: { status: 401 },
        config: { url: '/auth/me', _retry: true, headers: {} },
      }),
    ).rejects.toBeDefined();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY);
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('clears host tokens and restore credentials when /auth/refresh itself returns 401', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const rejectedHandler = (api.interceptors.response as unknown as {
      handlers: Array<{ rejected: (err: unknown) => Promise<unknown> }>;
    }).handlers[0]!.rejected;

    await expect(
      rejectedHandler({
        response: { status: 401 },
        config: { url: '/auth/refresh', headers: {} },
      }),
    ).rejects.toBeDefined();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY);
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('runs full Axios retry loop: clears host tokens when retried request still returns 401 after refresh succeeds', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === HOST_ACCESS_TOKEN_KEY
        ? 'old-host-access'
        : key === HOST_REFRESH_TOKEN_KEY
          ? 'old-host-refresh'
          : null,
    );

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { data: { tokens: { accessToken: 'new-host-access', refreshToken: 'new-host-refresh' } } },
    });

    const originalAdapter = api.defaults.adapter;
    let attempt = 0;
    api.defaults.adapter = async (config) => {
      attempt += 1;
      throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: {},
      });
    };

    try {
      await expect(api.get('/auth/me')).rejects.toThrow();
      expect(attempt).toBe(2);
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY, 'new-host-access');
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY);
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY);
      expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
    } finally {
      api.defaults.adapter = originalAdapter;
      postSpy.mockRestore();
    }
  });

  it('runs full Axios retry loop: preserves refreshed host tokens when retried request fails with 500', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === HOST_ACCESS_TOKEN_KEY
        ? 'old-host-access'
        : key === HOST_REFRESH_TOKEN_KEY
          ? 'old-host-refresh'
          : null,
    );

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { data: { tokens: { accessToken: 'fresh-host-access', refreshToken: 'fresh-host-refresh' } } },
    });

    const originalAdapter = api.defaults.adapter;
    let attempt = 0;
    api.defaults.adapter = async (config) => {
      attempt += 1;
      const status = attempt === 1 ? 401 : 500;
      throw new axios.AxiosError(
        status === 401 ? 'Unauthorized' : 'Server Error',
        'ERR_BAD_RESPONSE',
        config,
        undefined,
        {
          status,
          statusText: status === 401 ? 'Unauthorized' : 'Internal Server Error',
          headers: {},
          config,
          data: {},
        },
      );
    };

    try {
      await expect(api.get('/host/bookings')).rejects.toThrow();
      expect(attempt).toBe(2);
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(HOST_ACCESS_TOKEN_KEY, 'fresh-host-access');
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(HOST_REFRESH_TOKEN_KEY, 'fresh-host-refresh');
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
      expect(clearRestoreCredentialState).not.toHaveBeenCalled();
    } finally {
      api.defaults.adapter = originalAdapter;
      postSpy.mockRestore();
    }
  });
});
