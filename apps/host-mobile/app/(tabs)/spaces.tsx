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
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHostSpacesStore, type HostOwnedSpace } from '../../src/store/hostSpaces.store';
import { useHostKycStore } from '../../src/store/hostKyc.store';
import { useHostAuthStore } from '../../src/store/hostAuth.store';
import { getSpaceTypeMeta } from '../../src/data/hostDemoFixtures';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { OfflineBanner } from '../../src/components/OfflineBanner';
import { classifyApiError } from '../../src/utils/apiErrors';

export default function HostSpacesTabScreen() {
  const isOffline = useHostAuthStore((s) => s.isOffline);
  const { mySpaces, loading, saving, loadMySpaces, updateSpace, toggleSpaceAvailability } =
    useHostSpacesStore();
  const { hostKyc, loadKyc } = useHostKycStore();
  const insets = useSafeAreaInsets();

  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<HostOwnedSpace | null>(null);
  const [editRate, setEditRate] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editInstructions, setEditInstructions] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadMySpaces().catch(() => {});
      loadKyc().catch(() => {});
    }, [loadMySpaces, loadKyc]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadMySpaces().catch(() => []), loadKyc().catch(() => {})]);
    setRefreshing(false);
  };

  const handleToggleSpace = async (space: HostOwnedSpace) => {
    triggerHaptic('selection');
    try {
      await toggleSpaceAvailability(space.id);
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to update space availability.');
      Alert.alert('Update Failed', classified.message);
    }
  };

  const openEditModal = (space: HostOwnedSpace) => {
    setEditing(space);
    setEditRate(String(space.hourlyRate));
    setEditCapacity(String(space.totalCapacity));
    setEditInstructions(space.entryInstructions || '');
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const rate = parseFloat(editRate);
    const cap = parseInt(editCapacity, 10);
    if (!Number.isFinite(rate) || rate < 10 || rate > 2000) {
      Alert.alert('Invalid Hourly Rate', 'Set a rate between ₹10 and ₹2,000.');
      return;
    }
    if (!Number.isFinite(cap) || cap < 1 || cap > 500) {
      Alert.alert('Invalid Capacity', 'Set capacity between 1 and 500 slots.');
      return;
    }

    try {
      await updateSpace(editing.id, {
        hourlyRate: rate,
        totalCapacity: cap,
        entryInstructions: editInstructions,
      });
      triggerHaptic('success');
      setEditing(null);
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to update space details.');
      Alert.alert('Save Failed', classified.message);
    }
  };

  const activeCount = mySpaces.filter((s) => s.status === 'active').length;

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
        <Animated.View entering={ENTER_FADE_UP} style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>My Parking Supply</Text>
              <Text style={styles.heroSub}>
                {mySpaces.length} space{mySpaces.length === 1 ? '' : 's'} listed · {activeCount} active for drivers
              </Text>
            </View>
            <PressScale
              style={styles.addBtn}
              contentStyle={styles.addBtnInner}
              rippleColor={colors.rippleLight}
              haptic="medium"
              onPress={() => router.push('/spaces/create')}
            >
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>Add Space</Text>
            </PressScale>
          </View>
        </Animated.View>

        <PressScale
          style={styles.kycStrip}
          contentStyle={styles.kycStripInner}
          onPress={() => router.push('/kyc')}
        >
          <Ionicons
            name={hostKyc?.verificationStatus === 'approved' ? 'shield-checkmark' : 'document-attach-outline'}
            size={20}
            color={hostKyc?.verificationStatus === 'approved' ? colors.success : colors.primary}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.kycStripTitle}>
              {hostKyc
                ? `Host KYC: ${hostKyc.verificationStatus === 'approved' ? 'Verified' : hostKyc.verificationStatus === 'rejected' ? 'Action Needed' : 'Pending Team Review'}`
                : 'Complete Host KYC & Property Ownership Proof'}
            </Text>
            <Text style={styles.kycStripSub}>
              {hostKyc
                ? `${hostKyc.plotPhotoUrls.length} plot photo(s) stored · Tap to update`
                : 'Upload Owner ID, property bill/tax receipt & plot photos'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </PressScale>

        {loading && mySpaces.length === 0 ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.emptySub}>Loading your spaces...</Text>
          </View>
        ) : mySpaces.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="car-sport-outline" size={34} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Parking Spaces Listed Yet</Text>
            <Text style={styles.emptySub}>
              List your vacant house driveway, apartment visitor bay, or commercial lot in under a minute.
            </Text>
            <PressScale
              style={styles.emptyBtn}
              contentStyle={styles.addBtnInner}
              rippleColor={colors.rippleLight}
              onPress={() => router.push('/spaces/create')}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>Create First Listing</Text>
            </PressScale>
          </View>
        ) : (
          mySpaces.map((space) => {
            const typeMeta = getSpaceTypeMeta(space.spaceType);
            const isActive = space.status === 'active';
            const canToggle = space.status === 'active' || space.status === 'inactive';
            const isPending = space.status === 'pending_verification';
            return (
              <View key={space.id} style={styles.spaceCard}>
                <View style={styles.spaceHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.typePill}>
                      <Ionicons name="home-outline" size={12} color={colors.info} />
                      <Text style={styles.typePillText}>{typeMeta.shortLabel}</Text>
                    </View>
                    <Text style={styles.spaceName}>{space.name}</Text>
                    <Text style={styles.spaceAddress}>{space.address}</Text>
                  </View>
                  <Text style={styles.spaceRate}>
                    ₹{space.hourlyRate}
                    <Text style={styles.spaceRateUnit}>/hr</Text>
                  </Text>
                </View>

                {space.entryInstructions ? (
                  <View style={styles.noteRow}>
                    <Ionicons name="key-outline" size={14} color={colors.navy} />
                    <Text style={styles.noteText}>{space.entryInstructions}</Text>
                  </View>
                ) : null}

                {space.reviewNotes && (
                  <View style={styles.reviewBox}>
                    <Ionicons name="information-circle-outline" size={15} color={colors.warning} />
                    <Text style={styles.reviewText}>{space.reviewNotes}</Text>
                  </View>
                )}

                <View style={styles.spaceFooter}>
                  <View style={styles.metaTags}>
                    <Text style={styles.slotCount}>
                      {space.totalCapacity} {space.totalCapacity === 1 ? 'slot' : 'slots'}
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: isActive
                            ? colors.successLight
                            : isPending
                              ? colors.warningLight
                              : colors.cardElevated,
                          borderColor: isActive
                            ? colors.successBorder
                            : isPending
                              ? colors.warningBorder
                              : colors.borderStrong,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          {
                            color: isActive
                              ? colors.success
                              : isPending
                                ? colors.warning
                                : colors.textSecondary,
                          },
                        ]}
                      >
                        {isPending ? 'Pending Review' : isActive ? 'Open' : 'Paused'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.footerRight}>
                    <PressScale
                      style={styles.editChip}
                      contentStyle={styles.editChipInner}
                      onPress={() => openEditModal(space)}
                    >
                      <Ionicons name="create-outline" size={14} color={colors.navy} />
                      <Text style={styles.editChipText}>Edit</Text>
                    </PressScale>

                    {canToggle && (
                      <Switch
                        value={isActive}
                        onValueChange={() => handleToggleSpace(space)}
                        trackColor={{ false: colors.borderStrong, true: colors.success }}
                        thumbColor={colors.white}
                      />
                    )}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Edit Rate / Capacity / Instructions Modal */}
      <Modal
        visible={Boolean(editing)}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={() => !saving && setEditing(null)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalBackdrop}
        >
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <Text style={styles.sheetTitle}>Edit Space Settings</Text>
            <Text style={styles.sheetSub}>{editing?.name}</Text>

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>HOURLY RATE (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={editRate}
                  onChangeText={setEditRate}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>CAPACITY (SLOTS)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={editCapacity}
                  onChangeText={setEditCapacity}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>GATE / ENTRY INSTRUCTIONS</Text>
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
              multiline
              value={editInstructions}
              onChangeText={setEditInstructions}
              placeholder="Ring gate bell or verify 4-digit PIN"
              placeholderTextColor={colors.textMuted}
            />

            <PressScale
              style={[styles.saveBtn, saving && { opacity: 0.65 }]}
              contentStyle={styles.saveBtnInner}
              rippleColor={colors.rippleLight}
              disabled={saving}
              onPress={handleSaveEdit}
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>Save Changes</Text>
              )}
            </PressScale>

            <PressScale
              style={styles.cancelBtn}
              contentStyle={styles.saveBtnInner}
              disabled={saving}
              onPress={() => setEditing(null)}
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
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    ...theme.elevation.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroTitle: { color: colors.navy, fontSize: 17, fontWeight: '800' },
  heroSub: { color: colors.textMuted, fontSize: 12.5, marginTop: 2 },
  addBtn: { backgroundColor: colors.primary, borderRadius: 10, overflow: 'hidden' },
  emptyBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden', marginTop: 6 },
  addBtnInner: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  addBtnText: { color: colors.white, fontSize: 13.5, fontWeight: '800' },
  kycStrip: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
    ...theme.elevation.card,
  },
  kycStripInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
  kycStripTitle: { color: colors.navy, fontSize: 13.5, fontWeight: '800' },
  kycStripSub: { color: colors.textMuted, fontSize: 11.5, marginTop: 2 },
  emptyBox: {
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
  spaceCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    ...theme.elevation.card,
  },
  spaceHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  typePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.infoLight,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 5,
  },
  typePillText: { color: colors.info, fontSize: 11, fontWeight: '800' },
  spaceName: { color: colors.navy, fontSize: 15.5, fontWeight: '800' },
  spaceAddress: { color: colors.textMuted, fontSize: 12.5, marginTop: 2 },
  spaceRate: { color: colors.navy, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  spaceRateUnit: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.cardElevated,
    borderRadius: 8,
    padding: 9,
  },
  noteText: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  reviewBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: 8,
    padding: 9,
  },
  reviewText: { flex: 1, color: colors.warning, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  spaceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.cardElevated,
    paddingTop: 10,
  },
  metaTags: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slotCount: { color: colors.navy, fontSize: 12.5, fontWeight: '700' },
  statusPill: { borderRadius: 6, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  editChip: {
    backgroundColor: colors.cardElevated,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  editChipInner: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10 },
  editChipText: { color: colors.navy, fontSize: 12, fontWeight: '700' },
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
  sheetSub: { color: colors.textMuted, fontSize: 13, marginBottom: 4 },
  row2: { flexDirection: 'row', gap: 10 },
  fieldLabel: { color: colors.textSecondary, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.5 },
  input: {
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 46,
    color: colors.navy,
    fontSize: 14.5,
    fontWeight: '600',
  },
  saveBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden', marginTop: 6 },
  saveBtnInner: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  cancelBtn: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  cancelBtnText: { color: colors.navy, fontSize: 14, fontWeight: '700' },
});
