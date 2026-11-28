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

import { bookingGateApi, hostApi } from '../api/client';
import { useHostAuthStore } from '../store/hostAuth.store';
import {
  computeOverstaySettlement,
  useHostBookingsStore,
} from '../store/hostBookings.store';

describe('useHostBookingsStore — Gate PIN / QR check-in, check-out & overstay math', () => {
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
    useHostBookingsStore.setState({
      allBookings: [],
      bookings: [],
      activeFilter: 'all',
      loading: false,
      verifying: false,
      actionBusyId: null,
      lastGateResult: null,
    });
  });

  it('enforces 10-minute grace period and prorates overstay with 5% platform fee beyond grace', () => {
    const endTime = '2026-11-28T12:00:00.000Z';
    const endMs = Date.parse(endTime);

    // 8 mins past endTime -> within 10-min grace period
    expect(computeOverstaySettlement(endTime, 60, endMs + 8 * 60_000)).toEqual({
      overstayMinutes: 0,
      overstayAmount: 0,
    });

    // 30 mins past endTime at ₹60/hr -> 30 + 5% fee = ₹31.50
    expect(computeOverstaySettlement(endTime, 60, endMs + 30 * 60_000)).toEqual({
      overstayMinutes: 30,
      overstayAmount: 31.5,
    });
  });

  it('verifies 4-digit Gate PIN, checks in confirmed booking, and checks out via QR token', async () => {
    const list = await useHostBookingsStore.getState().loadBookings('all');
    const confirmed = list.find((b) => b.status === 'confirmed')!;
    expect(confirmed).toBeDefined();
    expect(confirmed.gateCode).toBe('7319');

    // Invalid PIN returns valid=false cleanly
    const bad = await useHostBookingsStore.getState().verifyGatePass({
      input: '9999',
      action: 'verify',
    });
    expect(bad.valid).toBe(false);

    // Valid PIN + check_in transitions confirmed -> active
    const checkedIn = await useHostBookingsStore.getState().verifyGatePass({
      input: '7319',
      action: 'check_in',
    });
    expect(checkedIn.valid).toBe(true);
    expect(checkedIn.booking?.status).toBe('active');
    expect(checkedIn.booking?.checkedInAt).toBeDefined();

    // Check out via QR token transitions active -> completed
    const checkedOut = await useHostBookingsStore.getState().verifyGatePass({
      input: confirmed.qrToken!,
      action: 'check_out',
    });
    expect(checkedOut.valid).toBe(true);
    expect(checkedOut.booking?.status).toBe('completed');
    expect(checkedOut.booking?.checkedOutAt).toBeDefined();
  });

  it('computes overstay on checkOut when an active booking is past grace window', async () => {
    const now = Date.now();
    useHostBookingsStore.setState({
      bookings: [
        {
          id: 'bk-overstay-1',
          spaceId: 'sp-1',
          spaceName: 'T Nagar Driveway',
          driverName: 'Vikram Nair',
          vehiclePlate: 'TN01AB1234',
          gateCode: '5512',
          startTime: new Date(now - 3 * 3600_000).toISOString(),
          endTime: new Date(now - 30 * 60_000).toISOString(),
          checkedInAt: new Date(now - 3 * 3600_000).toISOString(),
          hourlyRate: 40,
          totalAmount: 84,
          overstayMinutes: 0,
          overstayAmount: 0,
          status: 'active',
        },
      ],
    });

    const completed = await useHostBookingsStore.getState().checkOut('bk-overstay-1');
    expect(completed.status).toBe('completed');
    expect(completed.overstayMinutes).toBeGreaterThanOrEqual(30);
    expect(completed.overstayAmount).toBeGreaterThan(0);
    expect(completed.totalAmount).toBeGreaterThan(84);
  });

  it('verifies Gate PIN for confirmed booking and preserves cache even when UI is filtered to active', async () => {
    await useHostBookingsStore.getState().loadBookings('all');
    const activeOnly = await useHostBookingsStore.getState().loadBookings('active');
    expect(activeOnly.every((b) => b.status === 'active')).toBe(true);

    // Driver with confirmed booking PIN 7319 arrives while host has Parked Now ('active') filter selected
    const verified = await useHostBookingsStore.getState().verifyGatePass({
      input: '7319',
      action: 'check_in',
    });
    expect(verified.valid).toBe(true);
    expect(verified.booking?.status).toBe('active');

    // Switching back to 'all' must still include the previously completed booking (not wiped by filtered check-in)
    const allAfter = await useHostBookingsStore.getState().loadBookings('all');
    expect(allAfter.some((b) => b.status === 'completed')).toBe(true);
    expect(allAfter.find((b) => b.gateCode === '7319')?.status).toBe('active');
  });

  it('fetches full bookings in live mode when PIN is missing from filtered state and upserts check-in', async () => {
    useHostAuthStore.setState({ isDemoMode: false });
    useHostBookingsStore.setState({
      allBookings: [],
      bookings: [
        {
          id: 'bk-live-active',
          spaceId: 'sp-1',
          spaceName: 'Bay 1',
          driverName: 'Existing Driver',
          vehiclePlate: 'TN01AA0001',
          gateCode: '1111',
          startTime: new Date().toISOString(),
          endTime: new Date(Date.now() + 3600_000).toISOString(),
          totalAmount: 50,
          overstayMinutes: 0,
          overstayAmount: 0,
          status: 'active',
        },
      ],
      activeFilter: 'active',
    });

    const getBookingsSpy = jest.spyOn(hostApi, 'getBookings').mockResolvedValueOnce({
      data: {
        data: {
          bookings: [
            {
              id: 'bk-live-confirmed',
              spaceId: 'sp-1',
              spaceName: 'Bay 1',
              driverName: 'Arriving Driver',
              vehiclePlate: 'TN09BB9999',
              gateCode: '4321',
              startTime: new Date().toISOString(),
              endTime: new Date(Date.now() + 3600_000).toISOString(),
              totalAmount: 80,
              status: 'confirmed',
            },
          ],
        },
      },
    } as any);

    const verifyPassSpy = jest.spyOn(bookingGateApi, 'verifyPass').mockResolvedValueOnce({
      data: {
        data: {
          valid: true,
          booking: {
            id: 'bk-live-confirmed',
            spaceId: 'sp-1',
            spaceName: 'Bay 1',
            driverName: 'Arriving Driver',
            vehiclePlate: 'TN09BB9999',
            gateCode: '4321',
            startTime: new Date().toISOString(),
            endTime: new Date(Date.now() + 3600_000).toISOString(),
            totalAmount: 80,
            status: 'active',
            checkedInAt: new Date().toISOString(),
          },
        },
      },
    } as any);

    const res = await useHostBookingsStore.getState().verifyGatePass({
      input: '4321',
      action: 'check_in',
    });

    expect(getBookingsSpy).toHaveBeenCalledWith(undefined);
    expect(verifyPassSpy).toHaveBeenCalledWith({
      gateCode: '4321',
      bookingId: 'bk-live-confirmed',
      action: 'check_in',
    });
    expect(res.valid).toBe(true);
    expect(useHostBookingsStore.getState().allBookings.some((b) => b.id === 'bk-live-confirmed' && b.status === 'active')).toBe(true);

    getBookingsSpy.mockRestore();
    verifyPassSpy.mockRestore();
  });
});
