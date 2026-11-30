const mockMemoryMap = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockMemoryMap.get(key) ?? null),
  setItem: jest.fn(async (key: string, val: string) => {
    mockMemoryMap.set(key, val);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockMemoryMap.delete(key);
  }),
  multiRemove: jest.fn(async (keys: string[]) => {
    keys.forEach((k) => mockMemoryMap.delete(k));
  }),
}));

import {
  CACHE_KEYS,
  MAX_CACHE_ENTRY_CHARS,
  cacheGet,
  cacheSet,
  cacheClearParklyData,
} from '../utils/cache';

describe('Parkly AsyncStorage cache utility', () => {
  beforeEach(() => {
    mockMemoryMap.clear();
    jest.clearAllMocks();
  });

  it('defines distinct storage keys for every Parkly cache domain', () => {
    const values = Object.values(CACHE_KEYS);
    const unique = new Set(values);
    expect(unique.size).toBe(values.length);
  });

  it('persists values and expires them cleanly past TTL', async () => {
    await cacheSet(CACHE_KEYS.LAST_SEARCH, { query: 'T Nagar', count: 3 }, 5000);
    expect(await cacheGet(CACHE_KEYS.LAST_SEARCH)).toEqual({ query: 'T Nagar', count: 3 });

    mockMemoryMap.set(
      CACHE_KEYS.NOTIFICATION_INBOX,
      JSON.stringify({ timestamp: Date.now() - 10_000, ttlMs: 1000, data: ['stale'] }),
    );
    expect(await cacheGet(CACHE_KEYS.NOTIFICATION_INBOX)).toBeNull();
  });

  it('clears all Parkly keys via multiRemove', async () => {
    await cacheSet(CACHE_KEYS.USER_PROFILE, { id: 'u1' });
    await cacheSet(CACHE_KEYS.VEHICLES, [{ id: 'v1' }]);
    await cacheClearParklyData();
    expect(await cacheGet(CACHE_KEYS.USER_PROFILE)).toBeNull();
    expect(await cacheGet(CACHE_KEYS.VEHICLES)).toBeNull();
  });

  it('evicts oversized or malformed cache entries instead of stalling startup JSON parse', async () => {
    const oversized = 'x'.repeat(MAX_CACHE_ENTRY_CHARS + 100);
    await cacheSet(CACHE_KEYS.CACHED_SPACES, oversized);
    expect(mockMemoryMap.has(CACHE_KEYS.CACHED_SPACES)).toBe(false);

    mockMemoryMap.set(CACHE_KEYS.CACHED_SPACES, oversized);
    expect(await cacheGet(CACHE_KEYS.CACHED_SPACES)).toBeNull();
    expect(mockMemoryMap.has(CACHE_KEYS.CACHED_SPACES)).toBe(false);

    mockMemoryMap.set(CACHE_KEYS.USER_PROFILE, '42');
    expect(await cacheGet(CACHE_KEYS.USER_PROFILE)).toBeNull();
    expect(mockMemoryMap.has(CACHE_KEYS.USER_PROFILE)).toBe(false);

    mockMemoryMap.set(CACHE_KEYS.SAVED_PLACES, '{corrupted-json');
    expect(await cacheGet(CACHE_KEYS.SAVED_PLACES)).toBeNull();
    expect(mockMemoryMap.has(CACHE_KEYS.SAVED_PLACES)).toBe(false);
  });
});
