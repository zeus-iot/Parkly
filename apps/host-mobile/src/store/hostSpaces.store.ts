import { create } from 'zustand';
import {
  hostApi,
  occupancyApi,
  type SpaceType,
  type VehiclePayloadType,
} from '../api/client';
import { useHostAuthStore } from './hostAuth.store';
import { cacheGet, cacheSet, CACHE_KEYS } from '../utils/cache';
import { createDemoHostSpaces, DEMO_HOST_ID } from '../data/hostDemoFixtures';

export interface HostOwnedSpace {
  id: string;
  hostId: string;
  name: string;
  spaceType: SpaceType;
  entryInstructions?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  coordinates: { lat: number; lng: number };
  totalCapacity: number;
  occupiedSlots?: number;
  hourlyRate: number;
  vehicleTypes: VehiclePayloadType[];
  amenities: {
    evCharging: boolean;
    covered: boolean;
    securityLevel: 'none' | 'basic' | 'monitored' | 'staffed' | 'gated';
  };
  status: 'draft' | 'pending_verification' | 'active' | 'inactive' | 'suspended';
  photoUrls?: string[];
  ownershipProofUrl?: string;
  reviewNotes?: string;
  createdAt: string;
}

export interface CreateHostSpaceInput {
  name: string;
  spaceType: SpaceType;
  entryInstructions?: string;
  address: string;
  area: string;
  pincode: string;
  totalCapacity: number;
  hourlyRate: number;
  evCharging: boolean;
  covered: boolean;
  gated: boolean;
  vehicleTypes: VehiclePayloadType[];
  photoUrls?: string[];
  ownershipProofUrl?: string;
  coordinates?: { lat: number; lng: number };
}

export interface UpdateHostSpaceInput {
  name?: string;
  entryInstructions?: string;
  totalCapacity?: number;
  hourlyRate?: number;
  evCharging?: boolean;
  covered?: boolean;
  gated?: boolean;
}

const AREA_COORDS: Record<string, { lat: number; lng: number }> = {
  'T Nagar': { lat: 13.0418, lng: 80.2341 },
  'Anna Nagar': { lat: 13.0849, lng: 80.2101 },
  Adyar: { lat: 13.0067, lng: 80.2566 },
  Velachery: { lat: 12.9791, lng: 80.2204 },
  OMR: { lat: 12.9345, lng: 80.2361 },
  Mylapore: { lat: 13.0339, lng: 80.2676 },
};

function mapServerHostSpace(raw: any): HostOwnedSpace {
  return {
    id: String(raw.id),
    hostId: String(raw.hostId || ''),
    name: String(raw.name || 'My Parking Space'),
    spaceType: (raw.spaceType || 'private_house') as SpaceType,
    entryInstructions: raw.entryInstructions || undefined,
    address: String(raw.address || ''),
    city: String(raw.city || 'Chennai'),
    state: String(raw.state || 'Tamil Nadu'),
    pincode: String(raw.pincode || '600017'),
    coordinates: {
      lat: Number(raw.coordinates?.lat ?? raw.latitude ?? 13.0418),
      lng: Number(raw.coordinates?.lng ?? raw.longitude ?? 80.2341),
    },
    totalCapacity: Number(raw.totalCapacity || 1),
    occupiedSlots: typeof raw.occupiedSlots === 'number' ? raw.occupiedSlots : undefined,
    hourlyRate: Number(raw.pricing?.hourlyRate ?? raw.hourlyRate ?? 30),
    vehicleTypes: Array.isArray(raw.vehicleTypes) ? raw.vehicleTypes : ['sedan'],
    amenities: {
      evCharging: Boolean(raw.amenities?.evCharging ?? raw.evCharging),
      covered: Boolean(raw.amenities?.covered ?? raw.covered),
      securityLevel: raw.amenities?.securityLevel ?? raw.securityLevel ?? 'gated',
    },
    status: raw.status || 'pending_verification',
    photoUrls: Array.isArray(raw.photoUrls) ? raw.photoUrls : [],
    ownershipProofUrl: raw.ownershipProofUrl || undefined,
    reviewNotes: raw.reviewNotes || undefined,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

interface HostSpacesState {
  mySpaces: HostOwnedSpace[];
  loading: boolean;
  saving: boolean;
  loadMySpaces: () => Promise<HostOwnedSpace[]>;
  createSpace: (input: CreateHostSpaceInput) => Promise<HostOwnedSpace>;
  updateSpace: (id: string, input: UpdateHostSpaceInput) => Promise<HostOwnedSpace | null>;
  toggleSpaceAvailability: (id: string) => Promise<HostOwnedSpace | null>;
  deleteSpace: (id: string) => Promise<void>;
}

export const useHostSpacesStore = create<HostSpacesState>((set, get) => ({
  mySpaces: [],
  loading: false,
  saving: false,

  loadMySpaces: async () => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ loading: true });

    try {
      if (isDemo) {
        const saved = await cacheGet<HostOwnedSpace[]>(CACHE_KEYS.HOST_SPACES);
        const list = saved && saved.length > 0 ? saved : createDemoHostSpaces();
        if (!saved) {
          await cacheSet(CACHE_KEYS.HOST_SPACES, list);
        }
        set({ mySpaces: list, loading: false });
        return list;
      }

      const cached = await cacheGet<HostOwnedSpace[]>(CACHE_KEYS.HOST_SPACES);
      if (cached && cached.length > 0 && get().mySpaces.length === 0) {
        set({ mySpaces: cached });
      }

      const spacesResp = await hostApi.listSpaces();
      const rawList = Array.isArray(spacesResp.data?.data) ? spacesResp.data.data : [];
      const mapped: HostOwnedSpace[] = await Promise.all(
        rawList.map(async (raw: any) => {
          const base = mapServerHostSpace(raw);
          try {
            const occResp = await occupancyApi.getCurrent(base.id);
            const occData = occResp.data?.data;
            if (occData && typeof occData.occupiedSlots === 'number') {
              base.occupiedSlots = occData.occupiedSlots;
            }
          } catch {
            // Optional live occupancy telemetry
          }
          return base;
        }),
      );

      await cacheSet(CACHE_KEYS.HOST_SPACES, mapped);
      set({ mySpaces: mapped, loading: false });
      return mapped;
    } catch {
      const cached = (await cacheGet<HostOwnedSpace[]>(CACHE_KEYS.HOST_SPACES)) || [];
      set({ mySpaces: cached, loading: false });
      return cached;
    }
  },

  createSpace: async (input: CreateHostSpaceInput) => {
    const authState = useHostAuthStore.getState();
    const coords = input.coordinates || AREA_COORDS[input.area] || AREA_COORDS['T Nagar'];
    set({ saving: true });

    try {
      if (authState.isDemoMode) {
        const newSpace: HostOwnedSpace = {
          id: `host-space-${Date.now()}`,
          hostId: DEMO_HOST_ID,
          name: input.name.trim(),
          spaceType: input.spaceType,
          entryInstructions: input.entryInstructions?.trim() || undefined,
          address: `${input.address.trim()}, ${input.area}`,
          city: 'Chennai',
          state: 'Tamil Nadu',
          pincode: input.pincode.trim() || '600017',
          coordinates: coords,
          totalCapacity: Math.max(1, input.totalCapacity),
          occupiedSlots: 0,
          hourlyRate: Math.max(10, input.hourlyRate),
          vehicleTypes: input.vehicleTypes.length > 0 ? input.vehicleTypes : ['sedan'],
          amenities: {
            evCharging: input.evCharging,
            covered: input.covered,
            securityLevel: input.gated ? 'gated' : 'basic',
          },
          status: 'pending_verification',
          photoUrls: input.photoUrls || [],
          ownershipProofUrl: input.ownershipProofUrl,
          reviewNotes: 'Stored with plot pictures — awaiting Parkly Review Team approval.',
          createdAt: new Date().toISOString(),
        };

        const updated = [newSpace, ...get().mySpaces];
        await cacheSet(CACHE_KEYS.HOST_SPACES, updated);
        set({ mySpaces: updated, saving: false });
        return newSpace;
      }

      if (authState.user && authState.user.role === 'driver') {
        await authState.activateHostAccount({
          businessName: `${authState.user.name} · Parkly Host`,
        });
      }

      const { data } = await hostApi.createSpace({
        name: input.name.trim(),
        spaceType: input.spaceType,
        entryInstructions: input.entryInstructions?.trim() || undefined,
        latitude: coords.lat,
        longitude: coords.lng,
        address: `${input.address.trim()}, ${input.area}`,
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: input.pincode.trim() || '600017',
        totalCapacity: Math.max(1, input.totalCapacity),
        vehicleTypes: input.vehicleTypes.length > 0 ? input.vehicleTypes : ['sedan'],
        evCharging: input.evCharging,
        covered: input.covered,
        securityLevel: input.gated ? 'gated' : 'basic',
        hourlyRate: Math.max(10, input.hourlyRate),
        photoUrls: input.photoUrls,
        ownershipProofUrl: input.ownershipProofUrl,
      });

      const created = mapServerHostSpace(data?.data || {});
      const updated = [created, ...get().mySpaces];
      await cacheSet(CACHE_KEYS.HOST_SPACES, updated);
      set({ mySpaces: updated, saving: false });
      return created;
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },

  updateSpace: async (id: string, input: UpdateHostSpaceInput) => {
    const target = get().mySpaces.find((s) => s.id === id);
    if (!target) return null;

    set({ saving: true });
    try {
      const isDemo = useHostAuthStore.getState().isDemoMode;
      let next: HostOwnedSpace;

      if (isDemo) {
        next = {
          ...target,
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.entryInstructions !== undefined
            ? { entryInstructions: input.entryInstructions.trim() || undefined }
            : {}),
          ...(input.totalCapacity !== undefined
            ? { totalCapacity: Math.max(1, input.totalCapacity) }
            : {}),
          ...(input.hourlyRate !== undefined ? { hourlyRate: Math.max(10, input.hourlyRate) } : {}),
          amenities: {
            evCharging: input.evCharging ?? target.amenities.evCharging,
            covered: input.covered ?? target.amenities.covered,
            securityLevel:
              input.gated !== undefined
                ? input.gated
                  ? 'gated'
                  : 'basic'
                : target.amenities.securityLevel,
          },
        };
      } else {
        const { data } = await hostApi.updateSpace(id, {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.entryInstructions !== undefined
            ? { entryInstructions: input.entryInstructions.trim() }
            : {}),
          ...(input.totalCapacity !== undefined ? { totalCapacity: input.totalCapacity } : {}),
          ...(input.hourlyRate !== undefined ? { hourlyRate: input.hourlyRate } : {}),
          ...(input.evCharging !== undefined ? { evCharging: input.evCharging } : {}),
          ...(input.covered !== undefined ? { covered: input.covered } : {}),
          ...(input.gated !== undefined
            ? { securityLevel: input.gated ? 'gated' : 'basic' }
            : {}),
        });
        next = mapServerHostSpace(data?.data || { ...target, ...input });
      }

      const updated = get().mySpaces.map((s) => (s.id === id ? next : s));
      await cacheSet(CACHE_KEYS.HOST_SPACES, updated);
      set({ mySpaces: updated, saving: false });
      return next;
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },

  toggleSpaceAvailability: async (id: string) => {
    const target = get().mySpaces.find((s) => s.id === id);
    if (!target) return null;

    if (target.status !== 'active' && target.status !== 'inactive') {
      throw new Error('Only verified active or paused spaces can toggle availability.');
    }

    const nextStatus = target.status === 'active' ? 'inactive' : 'active';
    const isDemo = useHostAuthStore.getState().isDemoMode;

    if (!isDemo) {
      await hostApi.updateSpace(id, { status: nextStatus });
    }

    const updated = get().mySpaces.map((s) =>
      s.id === id ? { ...s, status: nextStatus as HostOwnedSpace['status'] } : s,
    );
    await cacheSet(CACHE_KEYS.HOST_SPACES, updated);
    set({ mySpaces: updated });
    return updated.find((s) => s.id === id) || null;
  },

  deleteSpace: async (id: string) => {
    const isDemo = useHostAuthStore.getState().isDemoMode;
    set({ saving: true });
    try {
      if (!isDemo) {
        await hostApi.deleteSpace(id);
      }
      const updated = get().mySpaces.filter((s) => s.id !== id);
      await cacheSet(CACHE_KEYS.HOST_SPACES, updated);
      set({ mySpaces: updated, saving: false });
    } catch (err) {
      set({ saving: false });
      throw err;
    }
  },
}));
