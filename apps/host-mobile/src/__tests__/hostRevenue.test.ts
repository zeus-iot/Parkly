const mockMemoryMap = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockMemoryMap.get(key) ?? null),
  setItem: jest.fn(async (key: string, val: string) => {
    mockMemoryMap.set(key, val);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockMemoryMap.delete(key);
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('../services/notifications', () => ({
  registerForPushNotificationsAsync: jest.fn(async () => undefined),
}));

import { useHostAuthStore } from '../store/hostAuth.store';
import { useHostRevenueStore } from '../store/hostRevenue.store';

describe('useHostRevenueStore — earnings & payout requests', () => {
  beforeEach(() => {
    mockMemoryMap.clear();
    useHostAuthStore.setState({
      isDemoMode: true,
      isAuthenticated: true,
      user: {
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Karthik Subramanian',
        phone: '+919840123456',
        role: 'host',
      },
    });
    useHostRevenueStore.setState({
      summary: {
        totalEarnings: 0,
        totalPayouts: 0,
        availableBalance: 0,
        grossRevenue: 0,
        platformFees: 0,
        netRevenue: 0,
        monthlyBreakdown: [],
        recentPayouts: [],
      },
      loading: false,
      requestingPayout: false,
    });
  });

  it('loads revenue and processes valid payout transfers while rejecting overdrafts', async () => {
    const rev = await useHostRevenueStore.getState().loadRevenue();
    expect(rev.availableBalance).toBe(18450);

    await expect(useHostRevenueStore.getState().requestPayout(0)).rejects.toThrow(/greater than/i);
    await expect(useHostRevenueStore.getState().requestPayout(25000)).rejects.toThrow(/exceeds available/i);

    const payout = await useHostRevenueStore.getState().requestPayout(5000);
    expect(payout.amount).toBe(5000);
    expect(payout.status).toBe('processing');

    const updated = useHostRevenueStore.getState().summary;
    expect(updated.availableBalance).toBe(13450);
    expect(updated.totalPayouts).toBe(29500);
    expect(updated.recentPayouts[0]?.id).toBe(payout.id);
  });
});
