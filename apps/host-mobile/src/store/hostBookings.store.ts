import { create } from 'zustand';
import { bookingGateApi, hostApi } from '../api/client';
import { useHostAuthStore } from './hostAuth.store';
import { cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';
import { createDemoHostBookings } from '../data/hostDemoFixtures';

export type HostBookingStatusFilter = 'all' | 'confirmed' | 'active' | 'completed' | 'cancelled';

export interface HostBookingItem {
  id: string;
  spaceId: string;
  spaceName: string;
  spaceAddress?: string;
  spaceType?: string;
  entryInstructions?: string;
  driverName: string;
  driverPhone?: string;
  vehiclePlate: string;
  vehicleType?: string;
  gateCode?: string;
  qrToken?: string;
  startTime: string;
  endTime: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  leavingNotifiedAt?: string;
  hourlyRate?: number;
  totalAmount: number;
  overstayMinutes: number;
  overstayAmount: number;
  status: string;
}

export interface GateVerificationResult {
  valid: boolean;
  action: 'verify' | 'check_in' | 'check_out';
  booking?: HostBookingItem;
  reason?: string;
}

const OVERSTAY_GRACE_MINUTES = 10;
const PLATFORM_FEE_RATE = 0.05;

export function computeOverstaySettlement(
  endTimeIso: string,
  hourlyRate: number,
  nowMs: number = Date.now(),
): { overstayMinutes: number; overstayAmount: number } {
  const endMs = new Date(endTimeIso).getTime();
  const graceCutoffMs = endMs + OVERSTAY_GRACE_MINUTES * 60_000;
  if (!Number.isFinite(endMs) || nowMs <= graceCutoffMs) {
    return { overstayMinutes: 0, overstayAmount: 0 };
  }
  const overstayMinutes = Math.ceil((nowMs - endMs) / 60_000);
  const rate = hourlyRate > 0 ? hourlyRate : 40;
  const overstayBase = rate * (overstayMinutes / 60);
  const overstayAmount = Math.round(overstayBase * (1 + PLATFORM_FEE_RATE) * 100) / 100;
  return { overstayMinutes, overstayAmount };
}

function mapServerHostBooking(raw: any): HostBookingItem {
  return {
    id: String(raw.id),
    spaceId: String(raw.spaceId || raw.space?.id || ''),
    spaceName: String(raw.space?.name || raw.spaceName || 'Parking Space'),
    spaceAddress: raw.space?.address || raw.spaceAddress || undefined,
    spaceType: raw.space?.spaceType || raw.spaceType || undefined,
    entryInstructions: raw.space?.entryInstructions || raw.entryInstructions || undefined,
    driverName: String(raw.user?.name || raw.driverName || 'Driver'),
    driverPhone: raw.user?.phone || raw.driverPhone || undefined,
    vehiclePlate: String(raw.vehicle?.licensePlate || raw.vehiclePlate || '—'),
    vehicleType: raw.vehicle?.vehicleType || raw.vehicleType || undefined,
    gateCode: raw.gateCode || undefined,
    qrToken: raw.qrToken || undefined,
    startTime: String(raw.startTime || new Date().toISOString()),
    endTime: String(raw.endTime || new Date().toISOString()),
    checkedInAt: raw.checkedInAt || undefined,
    checkedOutAt: raw.checkedOutAt || undefined,
    leavingNotifiedAt: raw.leavingNotifiedAt || undefined,
    hourlyRate:
      raw.space?.hourlyRate !== undefined
        ? Number(raw.space.hourlyRate)
        : raw.hourlyRate !== undefined
          ? Number(raw.hourlyRate)
          : undefined,
    totalAmount: Number(raw.totalAmount || 0),
    overstayMinutes: Number(raw.overstayMinutes || 0),
    overstayAmount: Number(raw.overstayAmount || 0),
    status: String(raw.status || 'confirmed'),
  };
}

function filterBookingsByStatus(
  list: HostBookingItem[],
  status: HostBookingStatusFilter,
): HostBookingItem[] {
  return status === 'all' ? list : list.filter((b) => b.status === status);
}

function upsertBookingInList(list: HostBookingItem[], item: HostBookingItem): HostBookingItem[] {
  const exists = list.some((b) => b.id === item.id);
  return exists ? list.map((b) => (b.id === item.id ? item : b)) : [item, ...list];
}

interface HostBookingsState {
  allBookings: HostBookingItem[];
  bookings: HostBookingItem[];
  activeFilter: HostBookingStatusFilter;
  loading: boolean;
  verifying: boolean;
  actionBusyId: string | null;
  lastGateResult: GateVerificationResult | null;

  loadBookings: (status?: HostBookingStatusFilter) => Promise<HostBookingItem[]>;
  verifyGatePass: (params: {
    input: string;
    action?: 'verify' | 'check_in' | 'check_out';
    bookingId?: string;
  }) => Promise<GateVerificationResult>;
  checkIn: (bookingId: string, gateCode?: string) => Promise<HostBookingItem>;
  checkOut: (bookingId: string) => Promise<HostBookingItem>;
  clearGateResult: () => void;
}

export const useHostBookingsStore = create<HostBookingsState>((set, get) => ({
  allBookings: [],
  bookings: [],
  activeFilter: 'all',
  loading: false,
  verifying: false,
  actionBusyId: null,
  lastGateResult: null,

  loadBookings: async (status: HostBookingStatusFilter = 'all') => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ loading: true, activeFilter: status });

    try {
      if (isDemo) {
        const saved = await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS);
        const all = saved && saved.length > 0 ? saved : createDemoHostBookings();
        if (!saved) {
          await cacheSet(CACHE_KEYS.HOST_BOOKINGS, all);
        }
        const filtered = filterBookingsByStatus(all, status);
        set({ allBookings: all, bookings: filtered, loading: false });
        return filtered;
      }

      const cached = await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS);
      if (cached && cached.length > 0 && get().allBookings.length === 0) {
        set({ allBookings: cached, bookings: filterBookingsByStatus(cached, status) });
      }

      const resp = await hostApi.getBookings(status === 'all' ? undefined : status);
      const raw = resp.data?.data?.bookings ?? resp.data?.data;
      const mapped = Array.isArray(raw) ? raw.map(mapServerHostBooking) : [];
      if (status === 'all') {
        await cacheSet(CACHE_KEYS.HOST_BOOKINGS, mapped);
        set({ allBookings: mapped, bookings: mapped, loading: false });
      } else {
        const prevAll = get().allBookings;
        const nextAll = mapped.reduce(
          (acc, item) => upsertBookingInList(acc, item),
          prevAll,
        );
        set({ allBookings: nextAll, bookings: mapped, loading: false });
      }
      return mapped;
    } catch {
      const cached = (await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS)) || [];
      const fallbackAll = get().allBookings.length > 0 ? get().allBookings : cached;
      const filtered = filterBookingsByStatus(fallbackAll, status);
      set({ allBookings: fallbackAll, bookings: filtered, loading: false });
      return filtered;
    }
  },

  verifyGatePass: async ({ input, action = 'verify', bookingId }) => {
    const trimmed = input.trim();
    if (!trimmed) {
      const res: GateVerificationResult = {
        valid: false,
        action,
        reason: 'Enter the driver 4-digit Gate PIN or paste their QR token.',
      };
      set({ lastGateResult: res });
      return res;
    }

    const isPin = /^[0-9]{4}$/.test(trimmed);
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ verifying: true });

    try {
      if (isDemo) {
        let list =
          get().allBookings.length > 0
            ? get().allBookings
            : get().bookings.length > 0
              ? get().bookings
              : ((await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS)) ?? []);
        for (const item of get().bookings) {
          if (!list.some((b) => b.id === item.id)) {
            list = upsertBookingInList(list, item);
          }
        }
        if (list.length === 0) {
          list = createDemoHostBookings();
        }
        const match = isPin
          ? list.find(
              (b) =>
                (bookingId ? b.id === bookingId : true) &&
                b.gateCode === trimmed &&
                ['confirmed', 'active'].includes(b.status),
            ) ?? list.find((b) => (bookingId ? b.id === bookingId : true) && b.gateCode === trimmed)
          : list.find(
              (b) =>
                (b.qrToken && b.qrToken === trimmed) ||
                trimmed.includes(b.id),
            );

        if (!match) {
          const res: GateVerificationResult = {
            valid: false,
            action,
            reason: isPin
              ? `No active or upcoming booking matches Gate PIN ${trimmed}.`
              : 'No active or upcoming booking matches that QR token.',
          };
          set({ verifying: false, lastGateResult: res });
          return res;
        }

        if (!['confirmed', 'active'].includes(match.status)) {
          const res: GateVerificationResult = {
            valid: false,
            action,
            reason: `Booking #${match.id.slice(0, 8)} is already ${match.status}.`,
          };
          set({ verifying: false, lastGateResult: res });
          return res;
        }

        if (action === 'check_in') {
          const updated = await get().checkIn(match.id, isPin ? trimmed : undefined);
          const res: GateVerificationResult = { valid: true, action, booking: updated };
          set({ verifying: false, lastGateResult: res });
          return res;
        }

        if (action === 'check_out') {
          const updated = await get().checkOut(match.id);
          const res: GateVerificationResult = { valid: true, action, booking: updated };
          set({ verifying: false, lastGateResult: res });
          return res;
        }

        const res: GateVerificationResult = { valid: true, action, booking: match };
        set({ verifying: false, lastGateResult: res });
        return res;
      }

      let resolvedBookingId = bookingId;
      if (isPin && !resolvedBookingId) {
        let pool = get().allBookings.length > 0 ? get().allBookings : get().bookings;
        let matched =
          pool.find((b) => b.gateCode === trimmed && ['confirmed', 'active'].includes(b.status)) ??
          pool.find((b) => b.gateCode === trimmed);

        if (!matched) {
          const resp = await hostApi.getBookings(undefined);
          const raw = resp.data?.data?.bookings ?? resp.data?.data;
          const freshAll = Array.isArray(raw) ? raw.map(mapServerHostBooking) : [];
          await cacheSet(CACHE_KEYS.HOST_BOOKINGS, freshAll);
          set({
            allBookings: freshAll,
            bookings: filterBookingsByStatus(freshAll, get().activeFilter),
          });
          pool = freshAll;
          matched =
            pool.find((b) => b.gateCode === trimmed && ['confirmed', 'active'].includes(b.status)) ??
            pool.find((b) => b.gateCode === trimmed);
        }

        if (!matched) {
          const res: GateVerificationResult = {
            valid: false,
            action,
            reason: `No reservation found on your spaces for Gate PIN ${trimmed}.`,
          };
          set({ verifying: false, lastGateResult: res });
          return res;
        }
        resolvedBookingId = matched.id;
      }

      const resp = await bookingGateApi.verifyPass(
        isPin
          ? { gateCode: trimmed, bookingId: resolvedBookingId, action }
          : { qrToken: trimmed, action },
      );

      const data = resp.data?.data as { valid?: boolean; booking?: any; reason?: string } | undefined;
      if (!data?.valid || !data.booking) {
        const res: GateVerificationResult = {
          valid: false,
          action,
          reason: data?.reason || 'Gate pass could not be verified.',
        };
        set({ verifying: false, lastGateResult: res });
        return res;
      }

      const mapped = mapServerHostBooking(data.booking);
      if (action !== 'verify') {
        const baseAll = get().allBookings.length > 0 ? get().allBookings : get().bookings;
        const nextAll = upsertBookingInList(baseAll, mapped);
        await cacheSet(CACHE_KEYS.HOST_BOOKINGS, nextAll);
        set({
          allBookings: nextAll,
          bookings: filterBookingsByStatus(nextAll, get().activeFilter),
        });
      }

      const res: GateVerificationResult = { valid: true, action, booking: mapped };
      set({ verifying: false, lastGateResult: res });
      return res;
    } catch (err) {
      set({ verifying: false });
      throw err;
    }
  },

  checkIn: async (bookingId: string, gateCode?: string) => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ actionBusyId: bookingId });

    try {
      if (isDemo) {
        let pool =
          get().allBookings.length > 0
            ? get().allBookings
            : get().bookings.length > 0
              ? get().bookings
              : ((await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS)) ?? []);
        for (const item of get().bookings) {
          if (!pool.some((b) => b.id === item.id)) {
            pool = upsertBookingInList(pool, item);
          }
        }
        if (pool.length === 0) {
          pool = createDemoHostBookings();
        }
        const existing = pool.find((b) => b.id === bookingId);
        if (!existing) throw new Error('Booking not found');
        if (gateCode && existing.gateCode && gateCode.trim() !== existing.gateCode) {
          throw new Error('Invalid 4-digit Gate PIN');
        }
        if (existing.status !== 'confirmed' && existing.status !== 'active') {
          throw new Error(`Cannot check in a booking in ${existing.status} status`);
        }

        const updated: HostBookingItem = {
          ...existing,
          status: 'active',
          checkedInAt: existing.checkedInAt || new Date().toISOString(),
        };
        const nextAll = upsertBookingInList(pool, updated);
        await cacheSet(CACHE_KEYS.HOST_BOOKINGS, nextAll);
        set({
          allBookings: nextAll,
          bookings: filterBookingsByStatus(nextAll, get().activeFilter),
          actionBusyId: null,
        });
        return updated;
      }

      const { data } = await bookingGateApi.checkIn(bookingId, gateCode);
      const updated = mapServerHostBooking(data?.data || {});
      const baseAll = get().allBookings.length > 0 ? get().allBookings : get().bookings;
      const nextAll = upsertBookingInList(baseAll, updated);
      await cacheSet(CACHE_KEYS.HOST_BOOKINGS, nextAll);
      set({
        allBookings: nextAll,
        bookings: filterBookingsByStatus(nextAll, get().activeFilter),
        actionBusyId: null,
      });
      return updated;
    } catch (err) {
      set({ actionBusyId: null });
      throw err;
    }
  },

  checkOut: async (bookingId: string) => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ actionBusyId: bookingId });

    try {
      if (isDemo) {
        let pool =
          get().allBookings.length > 0
            ? get().allBookings
            : get().bookings.length > 0
              ? get().bookings
              : ((await cacheGet<HostBookingItem[]>(CACHE_KEYS.HOST_BOOKINGS)) ?? []);
        for (const item of get().bookings) {
          if (!pool.some((b) => b.id === item.id)) {
            pool = upsertBookingInList(pool, item);
          }
        }
        if (pool.length === 0) {
          pool = createDemoHostBookings();
        }
        const existing = pool.find((b) => b.id === bookingId);
        if (!existing) throw new Error('Booking not found');
        if (existing.status !== 'active' && existing.status !== 'confirmed') {
          throw new Error('Only active or confirmed bookings can be checked out');
        }

        const nowMs = Date.now();
        const { overstayMinutes, overstayAmount } = computeOverstaySettlement(
          existing.endTime,
          existing.hourlyRate || 40,
          nowMs,
        );
        const nowIso = new Date(nowMs).toISOString();
        const updated: HostBookingItem = {
          ...existing,
          status: 'completed',
          checkedInAt: existing.checkedInAt || existing.startTime,
          checkedOutAt: nowIso,
          overstayMinutes,
          overstayAmount,
          totalAmount: Math.round((existing.totalAmount + overstayAmount) * 100) / 100,
        };
        const nextAll = upsertBookingInList(pool, updated);
        await cacheSet(CACHE_KEYS.HOST_BOOKINGS, nextAll);
        set({
          allBookings: nextAll,
          bookings: filterBookingsByStatus(nextAll, get().activeFilter),
          actionBusyId: null,
        });
        return updated;
      }

      const { data } = await bookingGateApi.checkOut(bookingId);
      const updated = mapServerHostBooking(data?.data || {});
      const baseAll = get().allBookings.length > 0 ? get().allBookings : get().bookings;
      const nextAll = upsertBookingInList(baseAll, updated);
      await cacheSet(CACHE_KEYS.HOST_BOOKINGS, nextAll);
      set({
        allBookings: nextAll,
        bookings: filterBookingsByStatus(nextAll, get().activeFilter),
        actionBusyId: null,
      });
      return updated;
    } catch (err) {
      set({ actionBusyId: null });
      throw err;
    }
  },

  clearGateResult: () => set({ lastGateResult: null }),
}));
