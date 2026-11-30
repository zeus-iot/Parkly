import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { useLocalSearchParams, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostBookingsStore, type HostBookingItem } from '../../src/store/hostBookings.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { classifyApiError } from '../../src/utils/apiErrors';
import { isSafeResourceId, sanitizePhoneForTel, sanitizeRouteParam } from '../../src/utils/deepLink';

export default function HostBookingDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = sanitizeRouteParam(params.id) ?? '';
  const { bookings, actionBusyId, loadBookings, checkIn, checkOut } = useHostBookingsStore();
  const [booking, setBooking] = useState<HostBookingItem | null>(null);
  const [loading, setLoading] = useState(true);
  const insets = useSafeAreaInsets();

  const syncBooking = useCallback(async () => {
    if (!isSafeResourceId(id)) {
      setBooking(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const currentAll = useHostBookingsStore.getState().allBookings;
      let found = currentAll.find((b) => b.id === id) || null;
      if (!found) {
        const pool = await loadBookings('all');
        found = pool.find((b) => b.id === id) || null;
      }
      setBooking(found);
    } finally {
      setLoading(false);
    }
  }, [id, loadBookings]);

  useFocusEffect(
    useCallback(() => {
      syncBooking();
    }, [syncBooking]),
  );

  useEffect(() => {
    if (id && bookings.length > 0) {
      const updated = bookings.find((b) => b.id === id);
      if (updated) setBooking(updated);
    }
  }, [id, bookings]);

  const handleCheckIn = async () => {
    if (!booking) return;
    triggerHaptic('medium');
    try {
      const updated = await checkIn(booking.id);
      setBooking(updated);
      triggerHaptic('success');
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to check in driver.');
      Alert.alert('Check-In Failed', classified.message);
    }
  };

  const handleCheckOut = async () => {
    if (!booking) return;
    triggerHaptic('medium');
    try {
      const updated = await checkOut(booking.id);
      setBooking(updated);
      triggerHaptic('success');
      if (updated.overstayMinutes > 0) {
        Alert.alert(
          'Checked Out with Overstay',
          `Overstay: ${updated.overstayMinutes} mins (+₹${updated.overstayAmount}). Bay is now open.`,
        );
      } else {
        Alert.alert('Checked Out On Time', 'Bay released cleanly.');
      }
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to check out driver.');
      Alert.alert('Check-Out Failed', classified.message);
    }
  };

  const busy = Boolean(booking && actionBusyId === booking.id);

  return (
    <View style={styles.container}>
      <StatusBar style="light" backgroundColor={colors.navy} />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <PressScale
          style={styles.backBtn}
          contentStyle={styles.backBtnInner}
          rippleColor={colors.rippleLight}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/bookings'))}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </PressScale>
        <Text style={styles.headerTitle}>Gate Session Details</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : !booking ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={38} color={colors.textMuted} />
          <Text style={styles.notFoundTitle}>Reservation Not Found</Text>
          <PressScale style={styles.primaryBtn} contentStyle={styles.btnInner} onPress={() => router.replace('/(tabs)/bookings')}>
            <Text style={styles.primaryBtnText}>Back to Gate &amp; Bookings</Text>
          </PressScale>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom + 24, 36),
            gap: 14,
          }}
        >
          <Animated.View entering={ENTER_FADE_UP} style={styles.heroCard}>
            <View style={styles.topBadges}>
              <View style={styles.platePill}>
                <Text style={styles.plateText}>{booking.vehiclePlate}</Text>
              </View>
              <View style={styles.statusPill}>
                <Text style={styles.statusText}>{booking.status.toUpperCase()}</Text>
              </View>
            </View>

            <Text style={styles.driverTitle}>{booking.driverName}</Text>
            <Text style={styles.spaceSub}>{booking.spaceName}</Text>

            <View style={styles.pinBanner}>
              <View>
                <Text style={styles.pinLabel}>4-DIGIT GATE PIN</Text>
                <Text style={styles.pinValue}>{booking.gateCode || '—'}</Text>
              </View>
              {sanitizePhoneForTel(booking.driverPhone) ? (
                <PressScale
                  style={styles.callBtn}
                  contentStyle={styles.callBtnInner}
                  onPress={() => {
                    const safePhone = sanitizePhoneForTel(booking.driverPhone);
                    if (safePhone) {
                      Linking.openURL(`tel:${safePhone}`).catch(() => {});
                    }
                  }}
                >
                  <Ionicons name="call-outline" size={16} color={colors.navy} />
                  <Text style={styles.callBtnText}>Call Driver</Text>
                </PressScale>
              ) : null}
            </View>
          </Animated.View>

          {booking.leavingNotifiedAt && booking.status === 'active' && (
            <View style={styles.leavingCard}>
              <Ionicons name="notifications-outline" size={18} color={colors.warning} />
              <Text style={styles.leavingText}>
                Driver notified &quot;Leaving Soon&quot; at{' '}
                {new Date(booking.leavingNotifiedAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                .
              </Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Session &amp; Settlement Breakdown</Text>
            {[
              ['Reservation ID', `#${booking.id.slice(0, 10)}`],
              ['Driver Phone', booking.driverPhone || '—'],
              [
                'Planned Window',
                `${new Date(booking.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} → ${new Date(booking.endTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
              ],
              [
                'Checked In At',
                booking.checkedInAt ? new Date(booking.checkedInAt).toLocaleString('en-IN') : 'Pending arrival',
              ],
              [
                'Checked Out At',
                booking.checkedOutAt ? new Date(booking.checkedOutAt).toLocaleString('en-IN') : 'Still parked / upcoming',
              ],
              ['Total Settlement', `₹${booking.totalAmount}`],
              ...(booking.overstayMinutes > 0
                ? [['Overstay Settlement', `${booking.overstayMinutes} mins (+₹${booking.overstayAmount})`]]
                : []),
            ].map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={styles.rowVal}>{value}</Text>
              </View>
            ))}
          </View>

          {booking.status === 'confirmed' && (
            <PressScale
              style={[styles.primaryBtn, busy && { opacity: 0.65 }]}
              contentStyle={styles.btnInner}
              rippleColor={colors.rippleLight}
              disabled={busy}
              onPress={handleCheckIn}
            >
              {busy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Ionicons name="enter-outline" size={18} color={colors.white} />
                  <Text style={styles.primaryBtnText}>Confirm Arrival &amp; Check In</Text>
                </>
              )}
            </PressScale>
          )}

          {booking.status === 'active' && (
            <PressScale
              style={[styles.primaryBtn, busy && { opacity: 0.65 }]}
              contentStyle={styles.btnInner}
              rippleColor={colors.rippleLight}
              disabled={busy}
              onPress={handleCheckOut}
            >
              {busy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Ionicons name="exit-outline" size={18} color={colors.white} />
                  <Text style={styles.primaryBtnText}>Confirm Exit &amp; Check Out</Text>
                </>
              )}
            </PressScale>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
    backgroundColor: colors.navy,
  },
  backBtn: { borderRadius: 12, backgroundColor: colors.navySurface, overflow: 'hidden' },
  backBtnInner: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: colors.white, fontSize: 17, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  notFoundTitle: { color: colors.navy, fontSize: 18, fontWeight: '800' },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 8,
    ...theme.elevation.card,
  },
  topBadges: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  platePill: { backgroundColor: colors.navy, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  plateText: { color: colors.white, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statusPill: {
    backgroundColor: colors.infoLight,
    borderColor: colors.infoBorder,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusText: { color: colors.info, fontSize: 11, fontWeight: '800' },
  driverTitle: { color: colors.navy, fontSize: 20, fontWeight: '800', marginTop: 4 },
  spaceSub: { color: colors.textSecondary, fontSize: 13.5, fontWeight: '600' },
  pinBanner: {
    marginTop: 8,
    backgroundColor: colors.cardElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pinLabel: { color: colors.textMuted, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  pinValue: { color: colors.primary, fontSize: 24, fontWeight: '900', fontVariant: ['tabular-nums'] },
  callBtn: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  callBtnInner: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  callBtnText: { color: colors.navy, fontSize: 13, fontWeight: '700' },
  leavingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: 12,
    padding: 12,
  },
  leavingText: { flex: 1, color: colors.warning, fontSize: 12.5, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 8,
    ...theme.elevation.card,
  },
  cardTitle: { color: colors.navy, fontSize: 15.5, fontWeight: '800', marginBottom: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardElevated,
  },
  rowLabel: { color: colors.textMuted, fontSize: 13 },
  rowVal: { color: colors.navy, fontSize: 13, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden' },
  btnInner: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  primaryBtnText: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
});
