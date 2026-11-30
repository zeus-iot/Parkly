const SAFE_RESOURCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

const DRIVER_STATIC_ROUTES = new Set<string>([
  '/(tabs)/home',
  '/(tabs)/map',
  '/(tabs)/concierge',
  '/(tabs)/bookings',
  '/(tabs)/profile',
  '/booking/create',
  '/booking/expired',
  '/booking/payment-failed',
  '/profile/vehicles',
  '/profile/driver-kyc',
  '/profile/saved-places',
  '/profile/notifications',
  '/profile/payment-methods',
  '/legal',
  '/delete-account',
  '/support',
]);

const ALLOWED_STATUS_TYPES = new Set<string>([
  'offline',
  'maintenance',
  'server-error',
  'session-expired',
  'restricted',
  'location-denied',
]);

export function sanitizeRouteParam(value: string | string[] | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function isSafeResourceId(value: string | string[] | undefined): value is string {
  const normalized = sanitizeRouteParam(value);
  if (!normalized || normalized !== value) return false;
  return SAFE_RESOURCE_ID_RE.test(normalized);
}

export function sanitizeDriverNotificationRoute(rawRoute: unknown): string | null {
  if (typeof rawRoute !== 'string') return null;
  const route = rawRoute.trim();
  if (!route.startsWith('/') || route.startsWith('//') || route.includes('..') || route.includes('?')) {
    return null;
  }
  if (DRIVER_STATIC_ROUTES.has(route)) {
    return route;
  }
  if (route.startsWith('/booking/')) {
    const id = route.slice('/booking/'.length);
    return isSafeResourceId(id) ? `/booking/${id}` : null;
  }
  if (route.startsWith('/space/')) {
    const id = route.slice('/space/'.length);
    return isSafeResourceId(id) ? `/space/${id}` : null;
  }
  if (route.startsWith('/status/')) {
    const type = route.slice('/status/'.length);
    return ALLOWED_STATUS_TYPES.has(type) ? `/status/${type}` : null;
  }
  return null;
}

export function isSafeExternalNavUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  return /^(https:\/\/|geo:|maps:|comgooglemaps:\/\/)/i.test(trimmed);
}
