import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostAuthStore } from '../../src/store/hostAuth.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { classifyApiError } from '../../src/utils/apiErrors';

export default function HostOnboardingScreen() {
  const { user, activateHostAccount, logout, isLoading } = useHostAuthStore();
  const insets = useSafeAreaInsets();

  const [businessName, setBusinessName] = useState(
    user?.name ? `${user.name} · Parking` : '',
  );
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');

  const handleActivate = async () => {
    try {
      await activateHostAccount({
        businessName: businessName.trim() || undefined,
        bankAccount: bankAccount.trim() || undefined,
        ifscCode: ifscCode.trim().toUpperCase() || undefined,
      });
      triggerHaptic('success');
      router.replace('/(tabs)');
    } catch (err) {
      const classified = classifyApiError(err, 'Could not activate Host partner mode.');
      Alert.alert('Activation Failed', classified.message);
    }
  };

  const handleSwitchAccount = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <StatusBar style="dark" backgroundColor={colors.background} />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: Math.max(insets.top + 20, 36),
            paddingBottom: Math.max(insets.bottom + 24, 36),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={ENTER_FADE_UP} style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="key-outline" size={28} color={colors.primary} />
          </View>
          <Text style={styles.eyebrow}>PARTNER ROLE UPGRADE</Text>
          <Text style={styles.title} textBreakStrategy="simple" android_hyphenationFrequency="none">
            Activate Host Account
          </Text>
          <Text style={styles.subtitle} textBreakStrategy="simple" android_hyphenationFrequency="none">
            Signed in as {user?.phone || 'your mobile number'} (Driver profile). Confirm Host activation to list driveways or lots, verify Gate PINs, and receive 80–85% UPI payouts.
          </Text>

          <View style={styles.benefitsBox}>
            {[
              'List private house driveways, apartment bays, or commercial lots',
              'Verify arriving drivers via 4-digit Gate PIN or QR token',
              'Track live occupancy, overstay settlements & instant payouts',
            ].map((item) => (
              <View key={item} style={styles.benefitRow}>
                <Ionicons name="checkmark-circle" size={17} color={colors.success} />
                <Text style={styles.benefitText}>{item}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>PROPERTY / HOST DISPLAY NAME (OPTIONAL)</Text>
          <TextInput
            style={styles.input}
            value={businessName}
            onChangeText={setBusinessName}
            placeholder="e.g. Thirumalai Villa Parking"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.row2}>
            <View style={{ flex: 1.2 }}>
              <Text style={styles.fieldLabel}>BANK ACCOUNT (OPTIONAL)</Text>
              <TextInput
                style={styles.input}
                value={bankAccount}
                onChangeText={setBankAccount}
                placeholder="XXXXXXXX4821"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>IFSC CODE</Text>
              <TextInput
                style={styles.input}
                value={ifscCode}
                onChangeText={setIfscCode}
                placeholder="SBIN0001234"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
              />
            </View>
          </View>

          <PressScale
            style={[styles.primaryBtn, isLoading && { opacity: 0.65 }]}
            contentStyle={styles.btnInner}
            rippleColor={colors.rippleLight}
            haptic="medium"
            disabled={isLoading}
            onPress={handleActivate}
          >
            {isLoading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.white} />
                <Text style={styles.primaryBtnText}>Activate Host Account</Text>
              </>
            )}
          </PressScale>

          <PressScale
            style={styles.outlineBtn}
            contentStyle={styles.btnInner}
            disabled={isLoading}
            onPress={handleSwitchAccount}
          >
            <Text style={styles.outlineBtnText}>Use Another Mobile Number</Text>
          </PressScale>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, paddingHorizontal: 18, gap: 14, justifyContent: 'center' },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    alignItems: 'center',
    ...theme.elevation.card,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  title: { color: colors.navy, fontSize: 24, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  subtitle: {
    width: '100%',
    color: colors.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 14,
  },
  benefitsBox: {
    width: '100%',
    backgroundColor: colors.cardElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  benefitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  benefitText: { flex: 1, color: colors.navy, fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 10,
    ...theme.elevation.card,
  },
  fieldLabel: { color: colors.textSecondary, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6 },
  input: {
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 48,
    color: colors.navy,
    fontSize: 14.5,
    fontWeight: '600',
  },
  row2: { flexDirection: 'row', gap: 10 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden', marginTop: 6 },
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
  },
  primaryBtnText: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
  outlineBtnText: { color: colors.navy, fontSize: 14, fontWeight: '700' },
});
