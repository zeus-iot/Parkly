import { create } from 'zustand';
import { hostApi } from '../api/client';
import { useHostAuthStore } from './hostAuth.store';
import { cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';
import { createDemoHostRevenue } from '../data/hostDemoFixtures';

export interface MonthlyRevenuePoint {
  month: string;
  gross: number;
  fees: number;
  net: number;
  bookings: number;
}

export interface HostPayoutItem {
  id: string;
  amount: number;
  currency?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  processedAt?: string | null;
}

export interface HostRevenueSummary {
  totalEarnings: number;
  totalPayouts: number;
  availableBalance: number;
  grossRevenue: number;
  platformFees: number;
  netRevenue: number;
  monthlyBreakdown: MonthlyRevenuePoint[];
  recentPayouts: HostPayoutItem[];
}

const EMPTY_REVENUE: HostRevenueSummary = {
  totalEarnings: 0,
  totalPayouts: 0,
  availableBalance: 0,
  grossRevenue: 0,
  platformFees: 0,
  netRevenue: 0,
  monthlyBreakdown: [],
  recentPayouts: [],
};

interface HostRevenueState {
  summary: HostRevenueSummary;
  loading: boolean;
  requestingPayout: boolean;

  loadRevenue: () => Promise<HostRevenueSummary>;
  requestPayout: (amount: number) => Promise<HostPayoutItem>;
}

export const useHostRevenueStore = create<HostRevenueState>((set, get) => ({
  summary: EMPTY_REVENUE,
  loading: false,
  requestingPayout: false,

  loadRevenue: async () => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ loading: true });

    try {
      if (isDemo) {
        const cached = await cacheGet<HostRevenueSummary>(CACHE_KEYS.HOST_REVENUE);
        const demoRev = cached || createDemoHostRevenue();
        if (!cached) {
          await cacheSet(CACHE_KEYS.HOST_REVENUE, demoRev);
        }
        set({ summary: demoRev, loading: false });
        return demoRev;
      }

      const cached = await cacheGet<HostRevenueSummary>(CACHE_KEYS.HOST_REVENUE);
      if (cached && get().summary.totalEarnings === 0) {
        set({ summary: cached });
      }

      const resp = await hostApi.getRevenue();
      const raw = resp.data?.data || {};
      const next: HostRevenueSummary = {
        totalEarnings: Number(raw.totalEarnings || 0),
        totalPayouts: Number(raw.totalPayouts || 0),
        availableBalance: Number(raw.availableBalance || 0),
        grossRevenue: Number(raw.grossRevenue || 0),
        platformFees: Number(raw.platformFees || 0),
        netRevenue: Number(raw.netRevenue || 0),
        monthlyBreakdown: Array.isArray(raw.monthlyBreakdown) ? raw.monthlyBreakdown : [],
        recentPayouts: Array.isArray(raw.recentPayouts) ? raw.recentPayouts : [],
      };
      await cacheSet(CACHE_KEYS.HOST_REVENUE, next);
      set({ summary: next, loading: false });
      return next;
    } catch {
      const cached = (await cacheGet<HostRevenueSummary>(CACHE_KEYS.HOST_REVENUE)) || EMPTY_REVENUE;
      set({ summary: cached, loading: false });
      return cached;
    }
  },

  requestPayout: async (amount: number) => {
    const cleanAmount = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error('Enter a valid payout amount greater than ₹0.');
    }

    const current = get().summary;
    if (cleanAmount > current.availableBalance) {
      throw new Error(
        `Requested amount ₹${cleanAmount} exceeds available balance ₹${current.availableBalance.toFixed(2)}.`,
      );
    }

    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ requestingPayout: true });

    try {
      let payout: HostPayoutItem;
      if (isDemo) {
        payout = {
          id: `pay-host-${Date.now()}`,
          amount: cleanAmount,
          currency: 'INR',
          status: 'processing',
          createdAt: new Date().toISOString(),
          processedAt: null,
        };
      } else {
        const { data } = await hostApi.requestPayout(cleanAmount);
        payout = data?.data?.payout as HostPayoutItem;
        if (!payout || !payout.id) {
          throw new Error('Invalid payout response from host service.');
        }
      }

      const nextSummary: HostRevenueSummary = {
        ...current,
        totalPayouts: Number((current.totalPayouts + cleanAmount).toFixed(2)),
        availableBalance: Math.max(0, Number((current.availableBalance - cleanAmount).toFixed(2))),
        recentPayouts: [payout, ...current.recentPayouts],
      };

      await cacheSet(CACHE_KEYS.HOST_REVENUE, nextSummary);
      set({ summary: nextSummary, requestingPayout: false });
      return payout;
    } catch (err) {
      set({ requestingPayout: false });
      throw err;
    }
  },
}));
