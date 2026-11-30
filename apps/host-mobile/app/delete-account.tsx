import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostAuthStore } from '../src/store/hostAuth.store';
import { colors, theme } from '../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../src/components/Motion';
import { classifyApiError } from '../src/utils/apiErrors';

const PUBLIC_WEB_DELETION_URL = 'https://parkly.app/delete-account';

export default function HostDeleteAccountScreen() {
  const { user, isAuthenticated, isDemoMode, deleteAccount } = useHostAuthStore();
  const [deleting, setDeleting] = useState(false);
  const [confirmWeb, setConfirmWeb] = useState(false);
  const insets = useSafeAreaInsets();

  const executeDeletion = async () => {
    const wasDemoMode = isDemoMode;
    setDeleting(true);
    try {
      await deleteAccount();
      triggerHaptic('success');
      if (Platform.OS === 'web') {
        router.replace('/(auth)/login');
      } else {
        Alert.alert(
          'Host Account Deleted',
          wasDemoMode
            ? 'Your Host Demo session and cached spaces have been cleared.'
            : 'Your host profile, bank details, and KYC records have been anonymized and your spaces deactivated.',
          [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }],
          { cancelable: false },
        );
      }
    } catch (err) {
      const classified = classifyApiError(
        err,
        'Unable to delete host account right now. Ensure all active guest bookings are completed or cancelled.',
      );
      Alert.alert('Cannot Delete Account', classified.message);
    } finally {
      setDeleting(false);
      setConfirmWeb(false);
    }
  };

  const handlePressDelete = () => {
    if (!isAuthenticated) {
      router.replace('/(auth)/login');
      return;
    }

    if (Platform.OS === 'web') {
      if (!confirmWeb) {
        setConfirmWeb(true);
        return;
      }
      void executeDeletion();
      return;
    }

    Alert.alert(
      'Permanently Delete Host Account?',
      isDemoMode
        ? 'This clears your local Host Demo session and cached spaces/bookings.'
        : 'This permanently anonymizes your host profile, PAN, bank/UPI settlement details, and KYC documents under DPDPA 2023, and deactivates all listed parking spaces.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: () => void executeDeletion(),
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" backgroundColor={colors.navy} />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <PressScale
          style={styles.backBtn}
          contentStyle={styles.backBtnContent}
          rippleColor={colors.rippleLight}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/account'))}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </PressScale>
        <Text style={styles.headerTitle}>Delete Host Account</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 18,
          paddingBottom: Math.max(insets.bottom + 24, 36),
          gap: 14,
        }}
      >
        <Animated.View entering={ENTER_FADE_UP} style={styles.heroCard}>
          <View style={styles.dangerIcon}>
            <Ionicons name="trash-outline" size={24} color={colors.danger} />
          </View>
          <Text style={styles.heroTitle}>Partner Account &amp; Data Deletion (DPDPA)</Text>
          <Text style={styles.heroSub}>
            {user?.phone
              ? `Signed in as ${user.name || 'Parkly Host'} (${user.phone}).`
              : 'Sign in with your registered mobile number to delete your host account immediately, or submit a web erasure request.'}
          </Text>
        </Animated.View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionBadge}>IMMEDIATE ERASURE</Text>
          <Text style={styles.sectionTitle}>What gets deleted or anonymized</Text>
          <Text style={styles.sectionBody}>
            • Host profile name, phone, email, and device Restore Credentials{'\n'}
            • PAN, bank account, IFSC, UPI ID, and property ownership/KYC documents{'\n'}
            • All listed parking spaces are immediately deactivated from driver search
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionBadge}>STATUTORY RETENTION</Text>
          <Text style={styles.sectionTitle}>Before you proceed</Text>
          <Text style={styles.sectionBody}>
            • Accounts with active or upcoming guest bookings cannot be deleted until check-out or cancellation.{'\n'}
            • Anonymized payout and tax settlement records remain intact as required by Indian accounting regulations.
          </Text>
        </View>

        <PressScale
          style={[styles.deleteBtn, deleting && { opacity: 0.65 }]}
          contentStyle={styles.btnInner}
          rippleColor={colors.rippleLight}
          haptic="medium"
          disabled={deleting}
          onPress={handlePressDelete}
        >
          {deleting ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <>
              <Ionicons name="warning-outline" size={18} color={colors.white} />
              <Text style={styles.deleteBtnText}>
                {!isAuthenticated
                  ? 'Sign In to Delete Account'
                  : confirmWeb
                    ? 'Click Again to Confirm Permanent Deletion'
                    : 'Permanently Delete Host Account'}
              </Text>
            </>
          )}
        </PressScale>

        <PressScale
          style={styles.outlineBtn}
          contentStyle={styles.btnInner}
          onPress={() => {
            Linking.openURL(PUBLIC_WEB_DELETION_URL).catch(() => {
              Linking.openURL(
                'mailto:privacy@parkly.app?subject=Parkly%20Host%20Account%20Deletion%20Request',
              ).catch(() => {});
            });
          }}
        >
          <Ionicons name="globe-outline" size={18} color={colors.navy} />
          <Text style={styles.outlineBtnText}>Public Web Deletion Portal (parkly.app)</Text>
        </PressScale>
      </ScrollView>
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
  backBtnContent: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: colors.white, fontSize: 17, fontWeight: '800' },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: 18,
    gap: 8,
    ...theme.elevation.card,
  },
  dangerIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroTitle: { color: colors.navy, fontSize: 17, fontWeight: '800' },
  heroSub: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 19 },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 6,
    ...theme.elevation.card,
  },
  sectionBadge: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.9 },
  sectionTitle: { color: colors.navy, fontSize: 16, fontWeight: '800' },
  sectionBody: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 20 },
  deleteBtn: {
    backgroundColor: colors.danger,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  outlineBtn: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  btnInner: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  deleteBtnText: { color: colors.white, fontSize: 14.5, fontWeight: '800' },
  outlineBtnText: { color: colors.navy, fontSize: 14, fontWeight: '700' },
});
