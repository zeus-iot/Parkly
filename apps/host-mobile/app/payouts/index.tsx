import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostRevenueStore } from '../../src/store/hostRevenue.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { classifyApiError } from '../../src/utils/apiErrors';

export default function HostPayoutsScreen() {
  const { summary, loading, requestingPayout, loadRevenue, requestPayout } = useHostRevenueStore();
  const [refreshing, setRefreshing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      loadRevenue().catch(() => {});
    }, [loadRevenue]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRevenue().catch(() => {});
    setRefreshing(false);
  };

  const openPayoutSheet = () => {
    setAmountInput(summary.availableBalance > 0 ? String(Math.floor(summary.availableBalance)) : '');
    setSheetOpen(true);
  };

  const handleRequestPayout = async () => {
    const parsed = parseFloat(amountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid payout amount greater than ₹0.');
      return;
    }
    try {
      const payout = await requestPayout(parsed);
      triggerHaptic('success');
      setSheetOpen(false);
      Alert.alert(
        'Payout Transfer Initiated',
        `₹${payout.amount.toLocaleString('en-IN')} has been queued to your verified host settlement account.`,
      );
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to initiate payout.');
      Alert.alert('Payout Failed', classified.message);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" backgroundColor={colors.navy} />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <PressScale
          style={styles.backBtn}
          contentStyle={styles.backBtnInner}
          rippleColor={colors.rippleLight}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/account'))}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </PressScale>
        <Text style={styles.headerTitle}>Revenue &amp; Payouts</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 36),
          gap: 14,
        }}
      >
        <Animated.View entering={ENTER_FADE_UP} style={styles.balanceCard}>
          <Text style={styles.balanceEyebrow}>AVAILABLE FOR INSTANT PAYOUT</Text>
          <Text style={styles.balanceAmount}>
            ₹{Math.round(summary.availableBalance).toLocaleString('en-IN')}
          </Text>
          <Text style={styles.balanceHint}>
            Hosts retain 80–90% net after platform facilitation fees. Settlements clear to your linked UPI or bank account.
          </Text>
          <PressScale
            style={[styles.payoutBtn, summary.availableBalance <= 0 && { opacity: 0.55 }]}
            contentStyle={styles.payoutBtnInner}
            rippleColor={colors.rippleLight}
            disabled={summary.availableBalance <= 0}
            onPress={openPayoutSheet}
          >
            <Ionicons name="send-outline" size={17} color={colors.white} />
            <Text style={styles.payoutBtnText}>Request Payout</Text>
          </PressScale>
        </Animated.View>

        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>GROSS</Text>
            <Text style={styles.metricVal}>₹{Math.round(summary.grossRevenue).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>FEES</Text>
            <Text style={styles.metricVal}>₹{Math.round(summary.platformFees).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>NET HOST</Text>
            <Text style={[styles.metricVal, { color: colors.success }]}>
              ₹{Math.round(summary.netRevenue).toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        {/* Monthly Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Monthly Breakdown</Text>
          {loading && summary.monthlyBreakdown.length === 0 ? (
            <ActivityIndicator color={colors.primary} />
          ) : summary.monthlyBreakdown.length === 0 ? (
            <Text style={styles.emptyText}>Completed driver sessions will populate monthly earnings here.</Text>
          ) : (
            summary.monthlyBreakdown.map((m) => (
              <View key={m.month} style={styles.row}>
                <View>
                  <Text style={styles.rowTitle}>{m.month}</Text>
                  <Text style={styles.rowSub}>{m.bookings} booking(s) · Gross ₹{m.gross}</Text>
                </View>
                <Text style={styles.rowAmount}>₹{Math.round(m.net).toLocaleString('en-IN')}</Text>
              </View>
            ))
          )}
        </View>

        {/* Recent Payouts */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Payout Transfers</Text>
          {summary.recentPayouts.length === 0 ? (
            <Text style={styles.emptyText}>No payouts requested yet.</Text>
          ) : (
            summary.recentPayouts.map((p) => {
              const isDone = p.status === 'completed';
              const isFail = p.status === 'failed';
              return (
                <View key={p.id} style={styles.row}>
                  <View>
                    <Text style={styles.rowTitle}>₹{Math.round(p.amount).toLocaleString('en-IN')}</Text>
                    <Text style={styles.rowSub}>
                      {new Date(p.createdAt).toLocaleDateString('en-IN')} · #{p.id.slice(0, 10)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: isDone
                          ? colors.successLight
                          : isFail
                            ? colors.dangerLight
                            : colors.warningLight,
                        borderColor: isDone
                          ? colors.successBorder
                          : isFail
                            ? colors.dangerBorder
                            : colors.warningBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: isDone ? colors.success : isFail ? colors.danger : colors.warning },
                      ]}
                    >
                      {p.status.toUpperCase()}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Modal
        visible={sheetOpen}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={() => !requestingPayout && setSheetOpen(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalBackdrop}
        >
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <Text style={styles.sheetTitle}>Request Host Payout</Text>
            <Text style={styles.sheetSub}>
              Available balance: ₹{Math.round(summary.availableBalance).toLocaleString('en-IN')}
            </Text>

            <Text style={styles.inputLabel}>AMOUNT TO TRANSFER (₹)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={amountInput}
              onChangeText={setAmountInput}
              placeholder="e.g. 5000"
              placeholderTextColor={colors.textMuted}
            />

            <PressScale
              style={[styles.payoutBtn, requestingPayout && { opacity: 0.65 }]}
              contentStyle={styles.payoutBtnInner}
              rippleColor={colors.rippleLight}
              disabled={requestingPayout}
              onPress={handleRequestPayout}
            >
              {requestingPayout ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.payoutBtnText}>Confirm Payout Transfer</Text>
              )}
            </PressScale>

            <PressScale
              style={styles.cancelBtn}
              contentStyle={styles.payoutBtnInner}
              disabled={requestingPayout}
              onPress={() => setSheetOpen(false)}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </PressScale>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  balanceCard: {
    backgroundColor: colors.navy,
    borderRadius: 18,
    padding: 20,
    gap: 8,
    ...theme.elevation.card,
  },
  balanceEyebrow: { color: '#9FB0C7', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  balanceAmount: { color: colors.white, fontSize: 34, fontWeight: '900', fontVariant: ['tabular-nums'] },
  balanceHint: { color: '#CBD5E1', fontSize: 12.5, lineHeight: 18, marginBottom: 4 },
  payoutBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden' },
  payoutBtnInner: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  payoutBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    ...theme.elevation.card,
  },
  metricLabel: { color: colors.textMuted, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  metricVal: { color: colors.navy, fontSize: 16, fontWeight: '800', marginTop: 3, fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    ...theme.elevation.card,
  },
  cardTitle: { color: colors.navy, fontSize: 15.5, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.cardElevated,
  },
  rowTitle: { color: colors.navy, fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  rowAmount: { color: colors.success, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statusPill: { borderRadius: 7, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  statusText: { fontSize: 10.5, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(11, 22, 40, 0.56)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
    ...theme.elevation.sheet,
  },
  sheetTitle: { color: colors.navy, fontSize: 19, fontWeight: '800' },
  sheetSub: { color: colors.textMuted, fontSize: 13 },
  inputLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '800', marginTop: 4 },
  input: {
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
    minHeight: 48,
    color: colors.navy,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginBottom: 4,
  },
  cancelBtn: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  cancelBtnText: { color: colors.navy, fontSize: 14.5, fontWeight: '700' },
});
