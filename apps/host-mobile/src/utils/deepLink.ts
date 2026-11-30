const SAFE_RESOURCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

const HOST_STATIC_ROUTES = new Set<string>([
  '/(tabs)',
  '/(tabs)/spaces',
  '/(tabs)/bookings',
  '/(tabs)/gate',
  '/(tabs)/account',
  '/spaces/create',
  '/kyc/index',
  '/kyc',
  '/payouts/index',
  '/payouts',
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

export function sanitizeHostNotificationRoute(rawRoute: unknown): string | null {
  if (typeof rawRoute !== 'string') return null;
  const route = rawRoute.trim();
  if (!route.startsWith('/') || route.startsWith('//') || route.includes('..') || route.includes('?')) {
    return null;
  }
  if (HOST_STATIC_ROUTES.has(route)) {
    return route;
  }
  if (route.startsWith('/booking/')) {
    const id = route.slice('/booking/'.length);
    return isSafeResourceId(id) ? `/booking/${id}` : null;
  }
  if (route.startsWith('/status/')) {
    const type = route.slice('/status/'.length);
    return ALLOWED_STATUS_TYPES.has(type) ? `/status/${type}` : null;
  }
  return null;
}

export function sanitizePhoneForTel(rawPhone: unknown): string | null {
  if (typeof rawPhone !== 'string') return null;
  const trimmed = rawPhone.trim();
  if (!/^[\d\s()+-]+$/.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[^\d+]/g, '');
  if (!/^\+?\d{7,15}$/.test(cleaned)) return null;
  return cleaned;
}
