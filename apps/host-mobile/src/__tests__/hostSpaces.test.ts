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

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('../services/notifications', () => ({
  registerForPushNotificationsAsync: jest.fn(async () => undefined),
}));

import { useHostAuthStore } from '../store/hostAuth.store';
import { useHostSpacesStore } from '../store/hostSpaces.store';

describe('useHostSpacesStore — space creation, updates & pause/resume', () => {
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
    useHostSpacesStore.setState({ mySpaces: [], loading: false, saving: false });
  });

  it('creates a private driveway space as pending_verification and rejects availability toggle until verified', async () => {
    const created = await useHostSpacesStore.getState().createSpace({
      name: '18 Lake View House Driveway',
      spaceType: 'private_house',
      entryInstructions: 'Ring bell at ground floor gate.',
      address: '18 Lake View Road',
      area: 'Adyar',
      pincode: '600020',
      totalCapacity: 1,
      hourlyRate: 30,
      evCharging: false,
      covered: true,
      gated: true,
      vehicleTypes: ['sedan', 'compact'],
      photoUrls: ['sample://parkly-kyc/plot-1.jpg'],
      ownershipProofUrl: 'sample://parkly-kyc/tax-receipt.jpg',
    });

    expect(created.spaceType).toBe('private_house');
    expect(created.status).toBe('pending_verification');
    expect(created.photoUrls).toEqual(['sample://parkly-kyc/plot-1.jpg']);

    await expect(useHostSpacesStore.getState().toggleSpaceAvailability(created.id)).rejects.toThrow(
      /active or paused/i,
    );
  });

  it('updates hourly rate/capacity and toggles verified space active <-> inactive', async () => {
    const spaces = await useHostSpacesStore.getState().loadMySpaces();
    const activeSpace = spaces.find((s) => s.status === 'active')!;
    expect(activeSpace).toBeDefined();

    const edited = await useHostSpacesStore.getState().updateSpace(activeSpace.id, {
      hourlyRate: 55,
      totalCapacity: 4,
    });
    expect(edited?.hourlyRate).toBe(55);
    expect(edited?.totalCapacity).toBe(4);

    const paused = await useHostSpacesStore.getState().toggleSpaceAvailability(activeSpace.id);
    expect(paused?.status).toBe('inactive');

    const resumed = await useHostSpacesStore.getState().toggleSpaceAvailability(activeSpace.id);
    expect(resumed?.status).toBe('active');
  });
});
