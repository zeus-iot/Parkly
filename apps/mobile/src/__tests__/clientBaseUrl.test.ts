jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { hostUri: undefined as string | undefined },
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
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
import api, { resolveBaseUrl } from '../api/client';
import { clearRestoreCredentialState } from '../services/restoreCredentials';

describe('resolveBaseUrl — environment and host discovery', () => {
  const originalEnvUrl = process.env['EXPO_PUBLIC_API_URL'];
  const originalOS = Platform.OS;

  afterEach(() => {
    process.env['EXPO_PUBLIC_API_URL'] = originalEnvUrl;
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    (Constants.expoConfig as { hostUri?: string }).hostUri = undefined;
  });

  it('prefers explicit EXPO_PUBLIC_API_URL when configured', () => {
    process.env['EXPO_PUBLIC_API_URL'] = 'https://api.parkly.example/api/v1 ';
    expect(resolveBaseUrl()).toBe('https://api.parkly.example/api/v1');
  });

  it('derives LAN API URL from Expo hostUri when running on physical device', () => {
    delete process.env['EXPO_PUBLIC_API_URL'];
    (Constants.expoConfig as { hostUri?: string }).hostUri = '192.168.1.42:8081';
    expect(resolveBaseUrl()).toBe('http://192.168.1.42:4000/api/v1');
  });

  it('falls back to Android emulator loopback 10.0.2.2 without hardcoded Tailscale IPs', () => {
    delete process.env['EXPO_PUBLIC_API_URL'];
    (Constants.expoConfig as { hostUri?: string }).hostUri = 'localhost:8081';
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    const resolved = resolveBaseUrl();
    expect(resolved).toBe('http://10.0.2.2:4000/api/v1');
    expect(resolved).not.toContain('100.116.89.14');
  });

  it('falls back to localhost on iOS/web', () => {
    delete process.env['EXPO_PUBLIC_API_URL'];
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(resolveBaseUrl()).toBe('http://localhost:4000/api/v1');
  });

  it('clears tokens and restore credentials when 401 refresh fails', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const rejectedHandler = (api.interceptors.response as unknown as {
      handlers: Array<{ rejected: (err: unknown) => Promise<unknown> }>;
    }).handlers[0]!.rejected;

    await expect(
      rejectedHandler({
        response: { status: 401 },
        config: { url: '/bookings', headers: {} },
      }),
    ).rejects.toBeDefined();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('clears tokens and restore credentials when a retried request (_retry: true) still returns 401', async () => {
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

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('clears tokens and restore credentials when /auth/refresh itself returns 401', async () => {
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

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
    expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
  });

  it('runs full Axios retry loop: clears tokens when retried request still returns 401 after refresh succeeds', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'access_token' ? 'old-access' : key === 'refresh_token' ? 'old-refresh' : null,
    );

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { data: { tokens: { accessToken: 'new-access', refreshToken: 'new-refresh' } } },
    });

    const originalAdapter = api.defaults.adapter;
    let attempt = 0;
    api.defaults.adapter = async (config) => {
      attempt += 1;
      const err = new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: {},
      });
      throw err;
    };

    try {
      await expect(api.get('/auth/me')).rejects.toThrow();
      expect(attempt).toBe(2);
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith('access_token', 'new-access');
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(clearRestoreCredentialState).toHaveBeenCalledTimes(1);
    } finally {
      api.defaults.adapter = originalAdapter;
      postSpy.mockRestore();
    }
  });

  it('runs full Axios retry loop: preserves refreshed tokens when retried request fails with 500', async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'access_token' ? 'old-access' : key === 'refresh_token' ? 'old-refresh' : null,
    );

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { data: { tokens: { accessToken: 'fresh-access', refreshToken: 'fresh-refresh' } } },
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
      await expect(api.get('/bookings')).rejects.toThrow();
      expect(attempt).toBe(2);
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith('access_token', 'fresh-access');
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith('refresh_token', 'fresh-refresh');
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
      expect(clearRestoreCredentialState).not.toHaveBeenCalled();
    } finally {
      api.defaults.adapter = originalAdapter;
      postSpy.mockRestore();
    }
  });
});
