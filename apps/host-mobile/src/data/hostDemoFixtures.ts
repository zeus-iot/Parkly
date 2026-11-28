import type { SpaceType, VehiclePayloadType } from '../api/client';
import type { HostAuthUser } from '../store/hostAuth.store';
import type { HostOwnedSpace } from '../store/hostSpaces.store';
import type { HostBookingItem } from '../store/hostBookings.store';
import type { HostRevenueSummary } from '../store/hostRevenue.store';

export const DEMO_HOST_ID = '00000000-0000-4000-8000-000000000101';

export const DEMO_HOST_USER: HostAuthUser = {
  id: '00000000-0000-4000-8000-000000000004',
  name: 'Karthik Subramanian (Host Demo)',
  phone: '+919840123456',
  email: 'karthik.host@parkly.in',
  role: 'host',
};

export function getSpaceTypeMeta(spaceType?: SpaceType | string): {
  label: string;
  shortLabel: string;
  isPrivate: boolean;
} {
  switch (spaceType) {
    case 'private_house':
      return { label: 'Private House / Driveway', shortLabel: 'Private Home', isPrivate: true };
    case 'apartment_bay':
      return { label: 'Apartment Visitor Bay', shortLabel: 'Apartment Bay', isPrivate: true };
    case 'gated_compound':
      return { label: 'Gated Private Compound', shortLabel: 'Gated Private', isPrivate: true };
    default:
      return { label: 'Official Commercial Lot', shortLabel: 'Official Lot', isPrivate: false };
  }
}

export function createDemoHostSpaces(): HostOwnedSpace[] {
  const nowIso = '2026-11-20T09:00:00.000Z';
  return [
    {
      id: 'host-sp-tng-001',
      hostId: DEMO_HOST_ID,
      name: '14B Thirumalai House Driveway',
      spaceType: 'private_house',
      entryInstructions: 'Ring bell at wooden gate or verify 4-digit Gate PIN on arrival.',
      address: '14B, Thirumalai Pillai Road, T Nagar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600017',
      coordinates: { lat: 13.0452, lng: 80.2372 },
      totalCapacity: 2,
      occupiedSlots: 1,
      hourlyRate: 30,
      vehicleTypes: ['motorcycle', 'compact', 'sedan'] as VehiclePayloadType[],
      amenities: { evCharging: false, covered: true, securityLevel: 'gated' },
      status: 'active',
      photoUrls: ['sample://parkly-kyc/thirumalai-gate.jpg'],
      ownershipProofUrl: 'sample://parkly-kyc/property-tax-600017.jpg',
      createdAt: nowIso,
    },
    {
      id: 'host-sp-ana-002',
      hostId: DEMO_HOST_ID,
      name: 'Anna Nagar 2nd Ave Covered Hub',
      spaceType: 'commercial',
      entryInstructions: 'Scan Parkly QR at Boom Barrier 1; security guard on duty 24x7.',
      address: '42, 2nd Avenue, Anna Nagar East',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600102',
      coordinates: { lat: 13.0849, lng: 80.2101 },
      totalCapacity: 18,
      occupiedSlots: 12,
      hourlyRate: 50,
      vehicleTypes: ['motorcycle', 'compact', 'sedan', 'suv'] as VehiclePayloadType[],
      amenities: { evCharging: true, covered: true, securityLevel: 'staffed' },
      status: 'active',
      photoUrls: ['sample://parkly-kyc/anna-nagar-hub.jpg'],
      createdAt: nowIso,
    },
    {
      id: 'host-sp-ady-003',
      hostId: DEMO_HOST_ID,
      name: 'Besant Ave Stilt Visitor Bay',
      spaceType: 'apartment_bay',
      entryInstructions: 'Show Gate PIN to apartment watchman; park in Bay G-02.',
      address: '8, Besant Avenue, Adyar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600020',
      coordinates: { lat: 13.0038, lng: 80.2598 },
      totalCapacity: 1,
      occupiedSlots: 0,
      hourlyRate: 25,
      vehicleTypes: ['compact', 'sedan'] as VehiclePayloadType[],
      amenities: { evCharging: false, covered: true, securityLevel: 'gated' },
      status: 'pending_verification',
      photoUrls: ['sample://parkly-kyc/adyar-stilt.jpg'],
      reviewNotes: 'Queued for Parkly Verification Team visual clearance check.',
      createdAt: nowIso,
    },
  ];
}

export function createDemoHostBookings(nowMs: number = Date.now()): HostBookingItem[] {
  const h = 3600_000;
  return [
    {
      id: 'bk-host-9001',
      spaceId: 'host-sp-tng-001',
      spaceName: '14B Thirumalai House Driveway',
      spaceType: 'private_house',
      driverName: 'Ananya Krishnan',
      driverPhone: '+919840112233',
      vehiclePlate: 'TN01CD4512',
      vehicleType: 'sedan',
      gateCode: '4821',
      qrToken: 'PARKLY.v1.bk-host-9001.demo-sig-9001',
      startTime: new Date(nowMs - 1.5 * h).toISOString(),
      endTime: new Date(nowMs + 0.5 * h).toISOString(),
      checkedInAt: new Date(nowMs - 1.45 * h).toISOString(),
      leavingNotifiedAt: new Date(nowMs - 4 * 60_000).toISOString(),
      hourlyRate: 30,
      totalAmount: 63,
      overstayMinutes: 0,
      overstayAmount: 0,
      status: 'active',
    },
    {
      id: 'bk-host-9002',
      spaceId: 'host-sp-ana-002',
      spaceName: 'Anna Nagar 2nd Ave Covered Hub',
      spaceType: 'commercial',
      driverName: 'Rohan Sundaram',
      driverPhone: '+919840223344',
      vehiclePlate: 'TN09EF8821',
      vehicleType: 'suv',
      gateCode: '7319',
      qrToken: 'PARKLY.v1.bk-host-9002.demo-sig-9002',
      startTime: new Date(nowMs + 10 * 60_000).toISOString(),
      endTime: new Date(nowMs + 3 * h).toISOString(),
      hourlyRate: 50,
      totalAmount: 158,
      overstayMinutes: 0,
      overstayAmount: 0,
      status: 'confirmed',
    },
    {
      id: 'bk-host-9003',
      spaceId: 'host-sp-ana-002',
      spaceName: 'Anna Nagar 2nd Ave Covered Hub',
      spaceType: 'commercial',
      driverName: 'Meenakshi Iyer',
      driverPhone: '+919840334455',
      vehiclePlate: 'TN10AB3309',
      vehicleType: 'compact',
      gateCode: '2194',
      qrToken: 'PARKLY.v1.bk-host-9003.demo-sig-9003',
      startTime: new Date(nowMs - 6 * h).toISOString(),
      endTime: new Date(nowMs - 3 * h).toISOString(),
      checkedInAt: new Date(nowMs - 5.9 * h).toISOString(),
      checkedOutAt: new Date(nowMs - 3 * h).toISOString(),
      hourlyRate: 50,
      totalAmount: 158,
      overstayMinutes: 0,
      overstayAmount: 0,
      status: 'completed',
    },
  ];
}

export function createDemoHostRevenue(nowMs: number = Date.now()): HostRevenueSummary {
  const day = 24 * 3600_000;
  return {
    totalEarnings: 42950,
    totalPayouts: 24500,
    availableBalance: 18450,
    grossRevenue: 47722,
    platformFees: 4772,
    netRevenue: 42950,
    monthlyBreakdown: [
      { month: '2026-11', gross: 17400, fees: 1740, net: 15660, bookings: 81 },
      { month: '2026-10', gross: 16100, fees: 1610, net: 14490, bookings: 74 },
      { month: '2026-09', gross: 14222, fees: 1422, net: 12800, bookings: 66 },
    ],
    recentPayouts: [
      {
        id: 'pay-host-8801',
        amount: 24500,
        currency: 'INR',
        status: 'completed',
        createdAt: new Date(nowMs - 14 * day).toISOString(),
        processedAt: new Date(nowMs - 13 * day).toISOString(),
      },
    ],
  };
}
