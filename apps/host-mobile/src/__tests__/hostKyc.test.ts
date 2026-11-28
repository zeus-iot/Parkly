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
import { maskGovIdNumber, useHostKycStore } from '../store/hostKyc.store';

describe('useHostKycStore — Host identity, ownership proof & plot photos', () => {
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
    useHostKycStore.setState({ hostKyc: null, loading: false, saving: false });
  });

  it('masks sensitive government IDs while preserving trailing 4 characters', () => {
    expect(maskGovIdNumber('aadhaar', '1234 5678 9012')).toBe('XXXX-XXXX-9012');
    expect(maskGovIdNumber('pan', 'abcde1234f')).toBe('XXXXXX234F');
  });

  it('stores and reloads Host KYC (ID, ownership proof, and plot photos)', async () => {
    const saved = await useHostKycStore.getState().submitHostKyc({
      kycFullName: 'Karthik Subramanian',
      govIdType: 'pan',
      govIdNumberMasked: 'ABCDE1234F',
      govIdDocumentUrl: 'sample://parkly-kyc/host-pan.jpg',
      ownershipProofType: 'property_tax',
      ownershipDocumentUrl: 'sample://parkly-kyc/tax.jpg',
      plotPhotoUrls: ['sample://parkly-kyc/plot-1.jpg', 'sample://parkly-kyc/plot-2.jpg'],
      ifscCode: 'sbin0001234',
      upiId: 'karthik@oksbi',
    });

    expect(saved.verificationStatus).toBe('pending');
    expect(saved.govIdNumberMasked).toBe('XXXXXX234F');
    expect(saved.ifscCode).toBe('SBIN0001234');
    expect(saved.plotPhotoUrls).toHaveLength(2);

    useHostKycStore.setState({ hostKyc: null });
    await useHostKycStore.getState().loadKyc();
    expect(useHostKycStore.getState().hostKyc?.plotPhotoUrls).toHaveLength(2);
    expect(useHostKycStore.getState().hostKyc?.upiId).toBe('karthik@oksbi');
  });
});
