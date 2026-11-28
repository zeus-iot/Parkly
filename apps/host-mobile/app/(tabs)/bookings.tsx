import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useHostBookingsStore,
  type HostBookingItem,
  type HostBookingStatusFilter,
} from '../../src/store/hostBookings.store';
import { useHostAuthStore } from '../../src/store/hostAuth.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { OfflineBanner } from '../../src/components/OfflineBanner';
import { classifyApiError } from '../../src/utils/apiErrors';

const FILTERS: Array<{ value: HostBookingStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'confirmed', label: 'Upcoming' },
  { value: 'active', label: 'Parked Now' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function formatSessionBadge(b: HostBookingItem, nowMs: number): {
  label: string;
  bg: string;
  border: string;
  fg: string;
} {
  const startMs = new Date(b.startTime).getTime();
  const endMs = new Date(b.endTime).getTime();

  if (b.status === 'completed') {
    if (b.overstayMinutes > 0) {
      return {
        label: `+${b.overstayMinutes}m overstay (₹${b.overstayAmount})`,
        bg: colors.warningLight,
        border: colors.warningBorder,
        fg: colors.warning,
      };
    }
    return {
      label: 'Completed on time',
      bg: colors.successLight,
      border: colors.successBorder,
      fg: colors.success,
    };
  }

  if (b.status === 'cancelled' || b.status === 'refunded') {
    return {
      label: 'Cancelled',
      bg: colors.dangerLight,
      border: colors.dangerBorder,
      fg: colors.danger,
    };
  }

  if (b.status === 'confirmed') {
    const minsToStart = Math.round((startMs - nowMs) / 60_000);
    return {
      label: minsToStart > 0 ? `Arrives in ${minsToStart}m` : 'Ready for Check-In',
      bg: colors.infoLight,
      border: colors.infoBorder,
      fg: colors.info,
    };
  }

  const diffMins = Math.round((endMs - nowMs) / 60_000);
  if (diffMins >= 0) {
    const h = Math.floor(diffMins / 60);
    const m = diffMins % 60;
    return {
      label: h > 0 ? `${h}h ${m}m left` : `${m}m left`,
      bg: colors.infoLight,
      border: colors.infoBorder,
      fg: colors.info,
    };
  }

  const overMins = Math.abs(diffMins);
  if (overMins <= 10) {
    return {
      label: `Grace (${overMins}/10m)`,
      bg: colors.warningLight,
      border: colors.warningBorder,
      fg: colors.warning,
    };
  }
  return {
    label: `Overstay +${overMins}m`,
    bg: colors.dangerLight,
    border: colors.dangerBorder,
    fg: colors.danger,
  };
}

export default function HostBookingsScreen() {
  const isOffline = useHostAuthStore((s) => s.isOffline);
  const {
    bookings,
    loading,
    verifying,
    actionBusyId,
    lastGateResult,
    loadBookings,
    verifyGatePass,
    checkIn,
    checkOut,
    clearGateResult,
  } = useHostBookingsStore();

  const [filter, setFilter] = useState<HostBookingStatusFilter>('all');
  const [gateInput, setGateInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBookings(filter).catch(() => {});
    }, [loadBookings, filter]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadBookings(filter).catch(() => []);
    setRefreshing(false);
  };

  const handleGateAction = async (action: 'verify' | 'check_in' | 'check_out') => {
    triggerHaptic('selection');
    try {
      const res = await verifyGatePass({ input: gateInput, action });
      if (res.valid) {
        triggerHaptic('success');
        if (action !== 'verify') {
          setGateInput('');
          await loadBookings(filter).catch(() => []);
        }
      }
    } catch (err) {
      const classified = classifyApiError(err, 'Gate verification failed.');
      Alert.alert('Gate Handshake Failed', classified.message);
    }
  };

  const handleRowCheckIn = async (b: HostBookingItem) => {
    triggerHaptic('medium');
    try {
      await checkIn(b.id);
      triggerHaptic('success');
      await loadBookings(filter).catch(() => []);
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to check in driver.');
      Alert.alert('Check-In Failed', classified.message);
    }
  };

  const handleRowCheckOut = async (b: HostBookingItem) => {
    triggerHaptic('medium');
    try {
      const updated = await checkOut(b.id);
      triggerHaptic('success');
      if (updated.overstayMinutes > 0) {
        Alert.alert(
          'Checked Out with Overstay',
          `${updated.vehiclePlate} exited with ${updated.overstayMinutes}m overstay (+₹${updated.overstayAmount}). Bay is now open.`,
        );
      } else {
        Alert.alert('Checked Out On Time', `${updated.vehiclePlate} checked out cleanly. Bay is now open.`);
      }
      await loadBookings(filter).catch(() => []);
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to check out driver.');
      Alert.alert('Check-Out Failed', classified.message);
    }
  };

  return (
    <View style={styles.container}>
      <OfflineBanner visible={isOffline} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 14,
        }}
      >
        {/* Gate Handshake Card */}
        <Animated.View entering={ENTER_FADE_UP} style={styles.gateCard}>
          <View style={styles.gateHeader}>
            <View style={styles.gateIcon}>
              <Ionicons name="qr-code-outline" size={20} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gateTitle}>Gate Handshake · PIN or QR</Text>
              <Text style={styles.gateSub}>
                Enter the driver&apos;s 4-digit Gate PIN (e.g. 7319) or paste their QR pass token.
              </Text>
            </View>
          </View>

          <TextInput
            style={styles.gateInput}
            placeholder="4-digit PIN (e.g. 4821) or PARKLY.v1..."
            placeholderTextColor={colors.textMuted}
            value={gateInput}
            onChangeText={(t) => {
              setGateInput(t);
              if (lastGateResult) clearGateResult();
            }}
            autoCapitalize="none"
          />

          <View style={styles.gateBtnRow}>
            <PressScale
              style={styles.gateOutlineBtn}
              contentStyle={styles.gateBtnInner}
              disabled={verifying}
              onPress={() => handleGateAction('verify')}
            >
              <Text style={styles.gateOutlineText}>Verify</Text>
            </PressScale>
            <PressScale
              style={styles.gatePrimaryBtn}
              contentStyle={styles.gateBtnInner}
              rippleColor={colors.rippleLight}
              disabled={verifying}
              onPress={() => handleGateAction('check_in')}
            >
              {verifying ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.gatePrimaryText}>Verify &amp; Check In</Text>
              )}
            </PressScale>
            <PressScale
              style={styles.gateOutlineBtn}
              contentStyle={styles.gateBtnInner}
              disabled={verifying}
              onPress={() => handleGateAction('check_out')}
            >
              <Text style={styles.gateOutlineText}>Check Out</Text>
            </PressScale>
          </View>

          {lastGateResult && (
            <View
              style={[
                styles.resultBanner,
                {
                  backgroundColor: lastGateResult.valid ? colors.successLight : colors.dangerLight,
                  borderColor: lastGateResult.valid ? colors.successBorder : colors.dangerBorder,
                },
              ]}
            >
              <Ionicons
                name={lastGateResult.valid ? 'checkmark-circle' : 'alert-circle'}
                size={18}
                color={lastGateResult.valid ? colors.success : colors.danger}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.resultText,
                    { color: lastGateResult.valid ? colors.success : colors.danger },
                  ]}
                >
                  {lastGateResult.valid && lastGateResult.booking
                    ? `${lastGateResult.action === 'check_in' ? 'Checked In' : lastGateResult.action === 'check_out' ? 'Checked Out' : 'Verified'}: ${lastGateResult.booking.vehiclePlate} · ${lastGateResult.booking.driverName}`
                    : lastGateResult.reason || 'Verification failed'}
                </Text>
                {lastGateResult.valid && lastGateResult.booking && (
                  <Text style={styles.resultSub}>
                    {lastGateResult.booking.spaceName} · Ends{' '}
                    {new Date(lastGateResult.booking.endTime).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {lastGateResult.booking.overstayMinutes > 0
                      ? ` · Overstay +${lastGateResult.booking.overstayMinutes}m (₹${lastGateResult.booking.overstayAmount})`
                      : ''}
                  </Text>
                )}
              </View>
            </View>
          )}
        </Animated.View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <PressScale
                key={item.value}
                style={[styles.filterChip, active && styles.filterChipActive]}
                contentStyle={styles.filterChipInner}
                haptic="selection"
                onPress={() => setFilter(item.value)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {item.label}
                </Text>
              </PressScale>
            );
          })}
        </ScrollView>

        {/* Session Cards */}
        {loading && bookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.emptySub}>Loading gate schedule...</Text>
          </View>
        ) : bookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={34} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Reservations in This Filter</Text>
            <Text style={styles.emptySub}>
              Incoming driver bookings for your active driveways and parking bays will appear here automatically.
            </Text>
          </View>
        ) : (
          bookings.map((b) => {
            const timerBadge = formatSessionBadge(b, nowTick);
            const busy = actionBusyId === b.id;
            return (
              <View key={b.id} style={styles.sessionCard}>
                <View style={styles.sessionTop}>
                  <View style={styles.platePill}>
                    <Text style={styles.plateText}>{b.vehiclePlate}</Text>
                  </View>
                  <View
                    style={[
                      styles.timerPill,
                      { backgroundColor: timerBadge.bg, borderColor: timerBadge.border },
                    ]}
                  >
                    <Text style={[styles.timerPillText, { color: timerBadge.fg }]}>
                      {timerBadge.label}
                    </Text>
                  </View>
                </View>

                {b.leavingNotifiedAt && b.status === 'active' && (
                  <View style={styles.leavingBanner}>
                    <Ionicons name="notifications-outline" size={15} color={colors.warning} />
                    <Text style={styles.leavingBannerText}>
                      Driver Leaving Soon · Tap Confirm Exit when car clears gate
                    </Text>
                  </View>
                )}

                <View style={styles.sessionBody}>
                  <Text style={styles.driverName}>{b.driverName}</Text>
                  <Text style={styles.spaceName}>{b.spaceName}</Text>
                  <View style={styles.metaRow}>
                    <Text style={styles.windowText}>
                      {new Date(b.startTime).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      →{' '}
                      {new Date(b.endTime).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                    <Text style={styles.pinText}>PIN: {b.gateCode || '—'}</Text>
                    <Text style={styles.amountText}>₹{b.totalAmount}</Text>
                  </View>
                </View>

                <View style={styles.sessionActions}>
                  {b.status === 'confirmed' && (
                    <PressScale
                      style={[styles.checkInBtn, busy && { opacity: 0.65 }]}
                      contentStyle={styles.actionBtnInner}
                      rippleColor={colors.rippleLight}
                      disabled={busy}
                      onPress={() => handleRowCheckIn(b)}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.white} />
                      ) : (
                        <>
                          <Ionicons name="enter-outline" size={16} color={colors.white} />
                          <Text style={styles.primaryActionLabel}>Check In</Text>
                        </>
                      )}
                    </PressScale>
                  )}

                  {b.status === 'active' && (
                    <PressScale
                      style={[styles.checkOutBtn, busy && { opacity: 0.65 }]}
                      contentStyle={styles.actionBtnInner}
                      rippleColor={colors.rippleLight}
                      disabled={busy}
                      onPress={() => handleRowCheckOut(b)}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.white} />
                      ) : (
                        <>
                          <Ionicons name="exit-outline" size={16} color={colors.white} />
                          <Text style={styles.primaryActionLabel}>Confirm Exit &amp; Check Out</Text>
                        </>
                      )}
                    </PressScale>
                  )}

                  <PressScale
                    style={styles.detailBtn}
                    contentStyle={styles.actionBtnInner}
                    onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
                  >
                    <Text style={styles.detailBtnLabel}>Details</Text>
                  </PressScale>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  gateCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
    ...theme.elevation.card,
  },
  gateHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gateIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: { color: colors.navy, fontSize: 15.5, fontWeight: '800' },
  gateSub: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 1 },
  gateInput: {
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 48,
    color: colors.navy,
    fontSize: 14.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  gateBtnRow: { flexDirection: 'row', gap: 8 },
  gateOutlineBtn: {
    flex: 0.9,
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  gatePrimaryBtn: {
    flex: 1.4,
    backgroundColor: colors.primary,
    borderRadius: 10,
    overflow: 'hidden',
  },
  gateBtnInner: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  gateOutlineText: { color: colors.navy, fontSize: 12.5, fontWeight: '800' },
  gatePrimaryText: { color: colors.white, fontSize: 12.5, fontWeight: '800' },
  resultBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  resultText: { fontSize: 12.5, fontWeight: '800' },
  resultSub: { color: colors.textSecondary, fontSize: 11.5, marginTop: 2 },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  filterChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  filterChipInner: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' },
  filterChipText: { color: colors.navy, fontSize: 12.5, fontWeight: '700' },
  filterChipTextActive: { color: colors.white, fontWeight: '800' },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { color: colors.navy, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptySub: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  sessionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    ...theme.elevation.card,
  },
  sessionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  platePill: { backgroundColor: colors.navy, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  plateText: { color: colors.white, fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timerPill: { borderRadius: 7, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  timerPillText: { fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  leavingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  leavingBannerText: { flex: 1, color: colors.warning, fontSize: 12, fontWeight: '700' },
  sessionBody: { gap: 3 },
  driverName: { color: colors.navy, fontSize: 16, fontWeight: '800' },
  spaceName: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4, flexWrap: 'wrap' },
  windowText: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pinText: { color: colors.navy, fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  amountText: { color: colors.success, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sessionActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  checkInBtn: { flex: 1.5, backgroundColor: colors.navy, borderRadius: 10, overflow: 'hidden' },
  checkOutBtn: { flex: 1.8, backgroundColor: colors.primary, borderRadius: 10, overflow: 'hidden' },
  detailBtn: {
    flex: 0.8,
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  actionBtnInner: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  primaryActionLabel: { color: colors.white, fontSize: 13, fontWeight: '800' },
  detailBtnLabel: { color: colors.navy, fontSize: 13, fontWeight: '700' },
});
