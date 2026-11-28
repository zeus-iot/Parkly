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

import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  HOST_ACCESS_TOKEN_KEY,
  HOST_REFRESH_TOKEN_KEY,
  resolveBaseUrl,
  tokenStorage,
} from '../api/client';
import { CACHE_KEYS } from '../utils/cache';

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
});
