import {
  isSafeResourceId,
  sanitizeHostNotificationRoute,
  sanitizePhoneForTel,
  sanitizeRouteParam,
} from '../utils/deepLink';

describe('Host deep-link & notification route validation', () => {
  it('accepts valid host resource IDs while rejecting traversal and query smuggling', () => {
    expect(isSafeResourceId('bk-host-9001')).toBe(true);
    expect(isSafeResourceId('00000000-0000-4000-8000-000000000101')).toBe(true);

    expect(isSafeResourceId(undefined)).toBe(false);
    expect(isSafeResourceId(['bk-1', 'bk-2'])).toBe(false);
    expect(isSafeResourceId('../payouts')).toBe(false);
    expect(isSafeResourceId('bk-1/../../admin')).toBe(false);
    expect(isSafeResourceId('bk-1?override=true')).toBe(false);
  });

  it('allows only allowlisted internal host routes from notification payloads', () => {
    expect(sanitizeHostNotificationRoute('/(tabs)/bookings')).toBe('/(tabs)/bookings');
    expect(sanitizeHostNotificationRoute('/booking/bk-host-9001')).toBe('/booking/bk-host-9001');
    expect(sanitizeHostNotificationRoute('/status/maintenance')).toBe('/status/maintenance');

    expect(sanitizeHostNotificationRoute('intent://evil')).toBeNull();
    expect(sanitizeHostNotificationRoute('//evil.example')).toBeNull();
    expect(sanitizeHostNotificationRoute('/booking/../kyc')).toBeNull();
    expect(sanitizeHostNotificationRoute('/status/unknown')).toBeNull();
    expect(sanitizeHostNotificationRoute('/status/permission-denied')).toBeNull();
  });

  it('normalizes scalar route params and rejects arrays', () => {
    expect(sanitizeRouteParam(' +919840123456 ')).toBe('+919840123456');
    expect(sanitizeRouteParam('   ')).toBeUndefined();
    expect(sanitizeRouteParam(['1', '2'])).toBeUndefined();
  });

  it('sanitizes driver phone numbers for tel: links', () => {
    expect(sanitizePhoneForTel('+91 98401-23456')).toBe('+919840123456');
    expect(sanitizePhoneForTel('9840123456')).toBe('9840123456');
    expect(sanitizePhoneForTel('tel:9840123456;ext=1')).toBeNull();
    expect(sanitizePhoneForTel('javascript:alert(1)')).toBeNull();
    expect(sanitizePhoneForTel('123')).toBeNull();
  });
});
