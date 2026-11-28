import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Linking } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '../../src/api/client';
import { useHostAuthStore } from '../../src/store/hostAuth.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale } from '../../src/components/Motion';

type StatusType =
  | 'offline'
  | 'maintenance'
  | 'session-expired'
  | 'restricted'
  | 'server-error';

interface StatusSpec {
  icon: keyof typeof Ionicons.glyphMap;
  eyebrow: string;
  title: string;
  body: string;
  toneBg: string;
  toneBorder: string;
  toneFg: string;
  note: string;
}

const STATUS_SPECS: Record<StatusType, StatusSpec> = {
  offline: {
    icon: 'cloud-offline-outline',
    eyebrow: 'NETWORK DISCONNECTED',
    title: 'You Are Currently Offline',
    body: 'Live Gate PIN sync, listing updates, and payout requests need cellular or Wi-Fi connectivity. Cached spaces and gate rosters remain visible.',
    toneBg: colors.warningLight,
    toneBorder: colors.warningBorder,
    toneFg: colors.warning,
    note: 'Retry the server check once back on mobile data or Wi-Fi.',
  },
  maintenance: {
    icon: 'construct-outline',
    eyebrow: 'HTTP 503 · SCHEDULED WINDOW',
    title: 'Host Platform Maintenance Active',
    body: 'Listing updates and payout requests are temporarily paused while we upgrade backend services.',
    toneBg: colors.warningLight,
    toneBorder: colors.warningBorder,
    toneFg: colors.warning,
    note: 'Normal host operations resume automatically once gateway checks pass.',
  },
  'session-expired': {
    icon: 'lock-closed-outline',
    eyebrow: 'HTTP 401 · AUTHENTICATION REQUIRED',
    title: 'Your Host Session Timed Out',
    body: 'For your account security, your partner token expired. Verify with OTP in seconds to resume Gate & Booking operations.',
    toneBg: colors.dangerLight,
    toneBorder: colors.dangerBorder,
    toneFg: colors.danger,
    note: 'Your listings and earnings ledger remain preserved.',
  },
  restricted: {
    icon: 'alert-circle-outline',
    eyebrow: 'HTTP 403 · ROLE OR COMPLIANCE CHECK',
    title: 'Host Permissions Required',
    body: 'This action requires an active Host Partner account or pending compliance review clearance.',
    toneBg: colors.dangerLight,
    toneBorder: colors.dangerBorder,
    toneFg: colors.danger,
    note: 'Complete Host Activation or contact hosts@parkly.app for assistance.',
  },
  'server-error': {
    icon: 'server-outline',
    eyebrow: 'HTTP 500 / 502 · GATEWAY INTERRUPTION',
    title: 'Host Gateway Temporarily Unavailable',
    body: 'Our host operations service experienced a temporary interruption. Retry the connection check below.',
    toneBg: colors.dangerLight,
    toneBorder: colors.dangerBorder,
    toneFg: colors.danger,
    note: 'No payouts or listing modifications were duplicated.',
  },
};

export default function HostStatusNoticeScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const resolvedType: StatusType =
    type && type in STATUS_SPECS ? (type as StatusType) : 'offline';
  const spec = STATUS_SPECS[resolvedType];

  const insets = useSafeAreaInsets();
  const { setOfflineStatus } = useHostAuthStore();
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleRetryConnection = async () => {
    setChecking(true);
    setCheckMsg(null);
    try {
      await authApi.getMe();
      setOfflineStatus(false);
      setCheckMsg('Connection restored. Returning to Host Command.');
      router.replace('/(tabs)');
    } catch {
      setCheckMsg('Still unable to reach Parkly Host APIs. Cached data remains available.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top + 16, 36),
          paddingBottom: Math.max(insets.bottom + 24, 36),
        },
      ]}
    >
      <StatusBar style="dark" backgroundColor={colors.background} />

      <PressScale
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        style={styles.backBtn}
        contentStyle={styles.backBtnContent}
        accessibilityLabel="Go back"
      >
        <Ionicons name="arrow-back" size={20} color={colors.navy} />
      </PressScale>

      <Animated.View entering={ENTER_FADE_UP} style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: spec.toneBg, borderColor: spec.toneBorder }]}>
          <Ionicons name={spec.icon} size={32} color={spec.toneFg} />
        </View>

        <Text style={[styles.meta, { color: spec.toneFg }]}>{spec.eyebrow}</Text>
        <Text style={styles.title} textBreakStrategy="simple" android_hyphenationFrequency="none">
          {spec.title}
        </Text>
        <Text style={styles.subtitle} textBreakStrategy="simple" android_hyphenationFrequency="none">
          {spec.body}
        </Text>

        <View style={styles.noteBox}>
          <Text style={styles.noteText} textBreakStrategy="simple" android_hyphenationFrequency="none">
            {spec.note}
          </Text>
        </View>

        {checkMsg && <Text style={styles.feedbackText}>{checkMsg}</Text>}

        <View style={styles.actions}>
          {resolvedType === 'session-expired' && (
            <PressScale
              style={styles.primaryBtn}
              contentStyle={styles.btnInner}
              rippleColor={colors.rippleLight}
              onPress={() => router.replace('/(auth)/login')}
            >
              <Ionicons name="key-outline" size={18} color={colors.white} />
              <Text style={styles.primaryBtnText}>Sign In with OTP</Text>
            </PressScale>
          )}

          {(resolvedType === 'offline' || resolvedType === 'maintenance' || resolvedType === 'server-error') && (
            <PressScale
              style={styles.primaryBtn}
              contentStyle={styles.btnInner}
              rippleColor={colors.rippleLight}
              disabled={checking}
              onPress={handleRetryConnection}
            >
              <Ionicons name="refresh" size={18} color={colors.white} />
              <Text style={styles.primaryBtnText}>{checking ? 'Checking...' : 'Retry Service Check'}</Text>
            </PressScale>
          )}

          {resolvedType === 'restricted' && (
            <PressScale
              style={styles.primaryBtn}
              contentStyle={styles.btnInner}
              rippleColor={colors.rippleLight}
              onPress={() => {
                Linking.openURL('mailto:hosts@parkly.app?subject=Host%20Account%20Review').catch(() => {});
              }}
            >
              <Ionicons name="mail-outline" size={18} color={colors.white} />
              <Text style={styles.primaryBtnText}>Contact Host Compliance</Text>
            </PressScale>
          )}

          <PressScale
            style={styles.outlineBtn}
            contentStyle={styles.btnInner}
            onPress={() => router.replace('/(tabs)')}
          >
            <Ionicons name="speedometer-outline" size={18} color={colors.navy} />
            <Text style={styles.outlineBtnText}>Back to Host Command</Text>
          </PressScale>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 18 },
  backBtn: {
    alignSelf: 'flex-start',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
    overflow: 'hidden',
  },
  backBtnContent: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    ...theme.elevation.card,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  meta: { fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 6, textAlign: 'center' },
  title: { color: colors.navy, fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  subtitle: { width: '100%', color: colors.textSecondary, fontSize: 14, lineHeight: 21, paddingHorizontal: 8, textAlign: 'center', marginBottom: 18 },
  noteBox: {
    width: '100%',
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
  },
  noteText: { color: colors.textSecondary, fontSize: 12.5, lineHeight: 19, paddingHorizontal: 4, textAlign: 'center' },
  feedbackText: { color: colors.info, fontSize: 12.5, fontWeight: '700', textAlign: 'center', marginBottom: 14 },
  actions: { width: '100%', gap: 10 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden' },
  outlineBtn: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, overflow: 'hidden' },
  btnInner: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  primaryBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  outlineBtnText: { color: colors.navy, fontSize: 14.5, fontWeight: '700' },
});
