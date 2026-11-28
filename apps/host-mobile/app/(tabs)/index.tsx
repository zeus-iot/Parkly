import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostAuthStore } from '../../src/store/hostAuth.store';
import { useHostSpacesStore } from '../../src/store/hostSpaces.store';
import { useHostBookingsStore } from '../../src/store/hostBookings.store';
import { useHostKycStore } from '../../src/store/hostKyc.store';
import { useHostRevenueStore } from '../../src/store/hostRevenue.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, SkeletonBlock } from '../../src/components/Motion';
import { OfflineBanner } from '../../src/components/OfflineBanner';
import { ParklyBrandBadge } from '../../src/components/ParklyBrandBadge';

export default function HostCommandScreen() {
  const user = useHostAuthStore((s) => s.user);
  const isDemoMode = useHostAuthStore((s) => s.isDemoMode);
  const isOffline = useHostAuthStore((s) => s.isOffline);

  const { mySpaces, loadMySpaces } = useHostSpacesStore();
  const { bookings, loadBookings } = useHostBookingsStore();
  const { hostKyc, loadKyc } = useHostKycStore();
  const { summary, loadRevenue } = useHostRevenueStore();

  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(
    () => mySpaces.length === 0 && bookings.length === 0 && summary.totalEarnings === 0,
  );
  const insets = useSafeAreaInsets();

  const refreshAll = useCallback(async () => {
    const clearSpinner = setTimeout(() => setInitialLoading(false), 180);
    await Promise.all([
      loadMySpaces().catch(() => []),
      loadBookings('all').catch(() => []),
      loadKyc().catch(() => {}),
      loadRevenue().catch(() => {}),
    ]);
    clearTimeout(clearSpinner);
    setInitialLoading(false);
  }, [loadMySpaces, loadBookings, loadKyc, loadRevenue]);

  useFocusEffect(
    useCallback(() => {
      refreshAll();
    }, [refreshAll]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  };

  const nowMs = Date.now();
  const activeParkedNow = bookings.filter((b) => b.status === 'active').length;
  const arrivingNext60m = bookings.filter((b) => {
    if (b.status !== 'confirmed') return false;
    const diffMins = (new Date(b.startTime).getTime() - nowMs) / 60_000;
    return diffMins >= -15 && diffMins <= 60;
  }).length;
  const leavingSoonAlerts = bookings.filter(
    (b) => b.status === 'active' && Boolean(b.leavingNotifiedAt),
  );
  const pendingSpaces = mySpaces.filter((s) => s.status === 'pending_verification');
  const activeSpaces = mySpaces.filter((s) => s.status === 'active');

  const kycBanner = (() => {
    if (!hostKyc) {
      return {
        tone: 'warn' as const,
        icon: 'document-attach-outline' as const,
        title: 'Complete Host KYC & Property Proof',
        body: 'Upload Owner ID, property proof, and plot pictures so the review team can activate your spaces.',
        cta: 'Submit KYC',
        route: '/kyc' as const,
      };
    }
    if (hostKyc.verificationStatus === 'rejected') {
      return {
        tone: 'danger' as const,
        icon: 'alert-circle-outline' as const,
        title: 'Action Required · Host KYC Needs Update',
        body: hostKyc.reviewNotes || 'Please re-upload clearer ID or plot clearance photos.',
        cta: 'Fix KYC',
        route: '/kyc' as const,
      };
    }
    if (hostKyc.verificationStatus === 'pending') {
      return {
        tone: 'warn' as const,
        icon: 'time-outline' as const,
        title: 'Pending Team Review',
        body:
          hostKyc.reviewNotes ||
          `${hostKyc.plotPhotoUrls.length} plot photo(s) submitted. Admin review typically clears within 2 hours.`,
        cta: 'View KYC',
        route: '/kyc' as const,
      };
    }
    return {
      tone: 'ok' as const,
      icon: 'shield-checkmark-outline' as const,
      title: 'Verified Host Partner',
      body: `${activeSpaces.length} active space(s) live for Chennai drivers${pendingSpaces.length > 0 ? ` · ${pendingSpaces.length} space awaiting review` : ''}.`,
      cta: 'Payouts',
      route: '/payouts' as const,
    };
  })();

  const bannerPalette =
    kycBanner.tone === 'ok'
      ? { bg: colors.successLight, border: colors.successBorder, fg: colors.success }
      : kycBanner.tone === 'danger'
        ? { bg: colors.dangerLight, border: colors.dangerBorder, fg: colors.danger }
        : { bg: colors.warningLight, border: colors.warningBorder, fg: colors.warning };

  return (
    <View style={styles.container}>
      {isDemoMode ? (
        <View style={styles.demoStrip}>
          <Ionicons name="sparkles-outline" size={14} color={colors.navy} />
          <Text style={styles.demoStripText} textBreakStrategy="simple" android_hyphenationFrequency="none">
            HOST DEMO MODE · Offline Chennai partner preview
          </Text>
        </View>
      ) : (
        <OfflineBanner visible={isOffline} />
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 14,
        }}
      >
        {/* Harbor Navy Partner Header */}
        <Animated.View entering={ENTER_FADE_UP} style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <ParklyBrandBadge size="md" darkSurface />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroEyebrow}>TODAY&apos;S HOST COMMAND</Text>
              <Text style={styles.heroName} textBreakStrategy="simple" android_hyphenationFrequency="none">
                {user?.name || 'Parkly Host Partner'}
              </Text>
              <Text style={styles.heroSub} textBreakStrategy="simple" android_hyphenationFrequency="none">
                {activeSpaces.length} live space{activeSpaces.length === 1 ? '' : 's'} ·{' '}
                {mySpaces.reduce((sum, s) => sum + s.totalCapacity, 0)} total bays
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Host KYC & Space Approval Banner */}
        <PressScale
          style={[styles.kycBanner, { backgroundColor: bannerPalette.bg, borderColor: bannerPalette.border }]}
          contentStyle={styles.kycBannerInner}
          onPress={() => router.push(kycBanner.route)}
        >
          <Ionicons name={kycBanner.icon} size={22} color={bannerPalette.fg} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.kycTitle, { color: bannerPalette.fg }]} textBreakStrategy="simple">
              {kycBanner.title}
            </Text>
            <Text style={styles.kycBody} textBreakStrategy="simple" android_hyphenationFrequency="none">
              {kycBanner.body}
            </Text>
          </View>
          <View style={styles.kycCtaPill}>
            <Text style={[styles.kycCtaText, { color: bannerPalette.fg }]}>{kycBanner.cta}</Text>
          </View>
        </PressScale>

        {/* Live KPI Grid */}
        {initialLoading ? (
          <View style={styles.kpiGrid}>
            <SkeletonBlock height={94} style={{ flex: 1 }} />
            <SkeletonBlock height={94} style={{ flex: 1 }} />
          </View>
        ) : (
          <View style={styles.kpiGrid}>
            <PressScale style={styles.kpiCard} contentStyle={styles.kpiCardInner} onPress={() => router.push('/(tabs)/bookings')}>
              <Text style={styles.kpiLabel}>ACTIVE PARKED NOW</Text>
              <Text style={[styles.kpiValue, { color: colors.info }]}>{activeParkedNow}</Text>
              <Text style={styles.kpiHint}>In-bay right now</Text>
            </PressScale>

            <PressScale style={styles.kpiCard} contentStyle={styles.kpiCardInner} onPress={() => router.push('/(tabs)/bookings')}>
              <Text style={styles.kpiLabel}>ARRIVING NEXT 60M</Text>
              <Text style={[styles.kpiValue, { color: colors.primary }]}>{arrivingNext60m}</Text>
              <Text style={styles.kpiHint}>Ready for PIN/QR</Text>
            </PressScale>

            <PressScale style={styles.kpiCard} contentStyle={styles.kpiCardInner} onPress={() => router.push('/(tabs)/bookings')}>
              <Text style={styles.kpiLabel}>LEAVING SOON ALERTS</Text>
              <Text style={[styles.kpiValue, { color: colors.warning }]}>{leavingSoonAlerts.length}</Text>
              <Text style={styles.kpiHint}>Drivers exiting</Text>
            </PressScale>

            <PressScale style={styles.kpiCard} contentStyle={styles.kpiCardInner} onPress={() => router.push('/payouts')}>
              <Text style={styles.kpiLabel}>AVAILABLE BALANCE</Text>
              <Text style={[styles.kpiValue, { color: colors.success }]}>
                ₹{Math.round(summary.availableBalance).toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiHint}>Ready for payout</Text>
            </PressScale>
          </View>
        )}

        {/* Quick Actions */}
        <Text style={styles.sectionLabel}>QUICK GATE &amp; SUPPLY ACTIONS</Text>
        <View style={styles.actionsList}>
          <PressScale
            style={styles.primaryAction}
            contentStyle={styles.primaryActionInner}
            rippleColor={colors.rippleLight}
            haptic="medium"
            onPress={() => router.push('/(tabs)/bookings')}
          >
            <Ionicons name="qr-code-outline" size={20} color={colors.white} />
            <Text style={styles.primaryActionText}>Verify Gate PIN / QR Pass</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.white} />
          </PressScale>

          <View style={styles.secondaryActionRow}>
            <PressScale
              style={styles.secondaryAction}
              contentStyle={styles.secondaryActionInner}
              onPress={() => router.push('/spaces/create')}
            >
              <Ionicons name="add-circle-outline" size={20} color={colors.navy} />
              <Text style={styles.secondaryActionText}>Add Driveway / Bay</Text>
            </PressScale>

            <PressScale
              style={styles.secondaryAction}
              contentStyle={styles.secondaryActionInner}
              onPress={() => router.push('/payouts')}
            >
              <Ionicons name="cash-outline" size={20} color={colors.success} />
              <Text style={styles.secondaryActionText}>Revenue &amp; Payouts</Text>
            </PressScale>
          </View>
        </View>

        {/* Leaving Soon Alert Feed */}
        {leavingSoonAlerts.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>Drivers Leaving Soon</Text>
              <View style={styles.alertBadge}>
                <Text style={styles.alertBadgeText}>{leavingSoonAlerts.length} LIVE</Text>
              </View>
            </View>
            {leavingSoonAlerts.map((b) => (
              <PressScale
                key={b.id}
                style={styles.alertRow}
                contentStyle={styles.alertRowInner}
                onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
              >
                <View style={styles.platePill}>
                  <Text style={styles.plateText}>{b.vehiclePlate}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.alertDriver}>{b.driverName}</Text>
                  <Text style={styles.alertSpace} numberOfLines={1}>
                    {b.spaceName} · Tap to confirm exit
                  </Text>
                </View>
                <Ionicons name="exit-outline" size={18} color={colors.warning} />
              </PressScale>
            ))}
          </View>
        )}

        {/* Occupancy Snapshot */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.cardTitle}>Live Space Occupancy</Text>
            <Text style={styles.linkText} onPress={() => router.push('/(tabs)/spaces')}>
              Manage All →
            </Text>
          </View>
          {mySpaces.length === 0 ? (
            <Text style={styles.emptyHint}>
              No spaces listed yet. Tap &quot;Add Driveway / Bay&quot; above to onboard your first parking bay.
            </Text>
          ) : (
            mySpaces.slice(0, 3).map((s) => {
              const occupied = Math.min(s.totalCapacity, s.occupiedSlots ?? 0);
              const pct = s.totalCapacity > 0 ? Math.round((occupied / s.totalCapacity) * 100) : 0;
              return (
                <View key={s.id} style={styles.occRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.occName} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <Text style={styles.occMeta}>
                      {occupied}/{s.totalCapacity} bays occupied · ₹{s.hourlyRate}/hr
                    </Text>
                  </View>
                  <View style={styles.occPctBadge}>
                    <Text style={styles.occPctText}>{pct}%</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  demoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: colors.cardElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  demoStripText: { color: colors.navy, fontSize: 11.5, fontWeight: '700' },
  heroCard: {
    backgroundColor: colors.navy,
    borderRadius: 16,
    padding: 18,
    ...theme.elevation.card,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroEyebrow: { color: '#9FB0C7', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  heroName: { color: colors.white, fontSize: 19, fontWeight: '800', marginTop: 2 },
  heroSub: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '600', marginTop: 3 },
  kycBanner: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  kycBannerInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  kycTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 2 },
  kycBody: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  kycCtaPill: {
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kycCtaText: { fontSize: 11.5, fontWeight: '800' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.5%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...theme.elevation.card,
  },
  kpiCardInner: { padding: 14, alignItems: 'flex-start', justifyContent: 'center' },
  kpiLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  kpiValue: { fontSize: 23, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  kpiHint: { color: colors.textSecondary, fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  sectionLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.9, marginTop: 2 },
  actionsList: { gap: 10 },
  primaryAction: { backgroundColor: colors.primary, borderRadius: 14, overflow: 'hidden' },
  primaryActionInner: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  primaryActionText: { flex: 1, color: colors.white, fontSize: 15.5, fontWeight: '800' },
  secondaryActionRow: { flexDirection: 'row', gap: 10 },
  secondaryAction: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
    ...theme.elevation.card,
  },
  secondaryActionInner: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  secondaryActionText: { color: colors.navy, fontSize: 13, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    ...theme.elevation.card,
  },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { color: colors.navy, fontSize: 15.5, fontWeight: '800' },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  alertBadge: {
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  alertBadgeText: { color: colors.warning, fontSize: 10.5, fontWeight: '800' },
  alertRow: {
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  alertRowInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  platePill: {
    backgroundColor: colors.navy,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  plateText: { color: colors.white, fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  alertDriver: { color: colors.navy, fontSize: 13.5, fontWeight: '800' },
  alertSpace: { color: colors.textMuted, fontSize: 11.5, marginTop: 1 },
  emptyHint: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  occRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.cardElevated,
  },
  occName: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  occMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  occPctBadge: {
    backgroundColor: colors.infoLight,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  occPctText: { color: colors.info, fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
