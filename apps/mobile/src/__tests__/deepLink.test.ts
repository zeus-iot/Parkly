import {
  isSafeExternalNavUrl,
  isSafeResourceId,
  sanitizeDriverNotificationRoute,
  sanitizeRouteParam,
} from '../utils/deepLink';

describe('Driver deep-link & notification route validation', () => {
  it('accepts valid UUID and slug resource IDs while rejecting traversal and injection', () => {
    expect(isSafeResourceId('00000000-0000-4000-8000-000000001001')).toBe(true);
    expect(isSafeResourceId('bk_demo-9001')).toBe(true);

    expect(isSafeResourceId(undefined)).toBe(false);
    expect(isSafeResourceId('')).toBe(false);
    expect(isSafeResourceId(['a', 'b'])).toBe(false);
    expect(isSafeResourceId('../auth/login')).toBe(false);
    expect(isSafeResourceId('123/../../admin')).toBe(false);
    expect(isSafeResourceId('123?admin=true')).toBe(false);
    expect(isSafeResourceId(' 123 ')).toBe(false);
  });

  it('allows only allowlisted internal routes from push notification payloads', () => {
    expect(sanitizeDriverNotificationRoute('/(tabs)/bookings')).toBe('/(tabs)/bookings');
    expect(sanitizeDriverNotificationRoute('/booking/00000000-0000-4000-8000-000000000010')).toBe(
      '/booking/00000000-0000-4000-8000-000000000010',
    );
    expect(sanitizeDriverNotificationRoute('/space/space-1')).toBe('/space/space-1');
    expect(sanitizeDriverNotificationRoute('/status/offline')).toBe('/status/offline');
    expect(sanitizeDriverNotificationRoute('/status/location-denied')).toBe('/status/location-denied');

    expect(sanitizeDriverNotificationRoute('https://evil.example/phish')).toBeNull();
    expect(sanitizeDriverNotificationRoute('//evil.example')).toBeNull();
    expect(sanitizeDriverNotificationRoute('/booking/../legal')).toBeNull();
    expect(sanitizeDriverNotificationRoute('/status/arbitrary')).toBeNull();
    expect(sanitizeDriverNotificationRoute('/status/permission-denied')).toBeNull();
    expect(sanitizeDriverNotificationRoute('/(tabs)/bookings?inject=1')).toBeNull();
  });

  it('restricts external navigation links to safe map/https schemes', () => {
    expect(isSafeExternalNavUrl('https://maps.google.com/?q=Chennai')).toBe(true);
    expect(isSafeExternalNavUrl('geo:13.0418,80.2341?q=Parkly')).toBe(true);
    expect(isSafeExternalNavUrl('maps:0,0?q=Chennai')).toBe(true);

    expect(isSafeExternalNavUrl('intent://scan/#Intent;scheme=parkly;end')).toBe(false);
    expect(isSafeExternalNavUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalNavUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeExternalNavUrl(undefined)).toBe(false);
  });

  it('normalizes scalar route params and rejects arrays', () => {
    expect(sanitizeRouteParam(' +919876543210 ')).toBe('+919876543210');
    expect(sanitizeRouteParam('')).toBeUndefined();
    expect(sanitizeRouteParam(['a', 'b'])).toBeUndefined();
  });
});
