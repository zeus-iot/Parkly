import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import type { SpaceType, VehiclePayloadType } from '../../src/api/client';
import { useHostSpacesStore } from '../../src/store/hostSpaces.store';
import { colors, theme } from '../../src/constants/theme';
import { ENTER_FADE_UP, PressScale, triggerHaptic } from '../../src/components/Motion';
import { DocumentPickerField } from '../../src/components/DocumentPickerField';
import { pickDocumentPhoto } from '../../src/utils/documentPicker';
import { classifyApiError } from '../../src/utils/apiErrors';

const PROPERTY_TYPES: Array<{ value: SpaceType; label: string; hint: string }> = [
  { value: 'private_house', label: 'House / Driveway', hint: 'Vacant home porch or gate bay' },
  { value: 'apartment_bay', label: 'Apartment Bay', hint: 'Flat stilt or visitor slot' },
  { value: 'gated_compound', label: 'Gated Compound', hint: 'Private walled plot' },
  { value: 'commercial', label: 'Commercial Lot', hint: 'Multi-bay business lot' },
];

const CHENNAI_AREAS = ['T Nagar', 'Anna Nagar', 'Adyar', 'Velachery', 'OMR', 'Mylapore'];

const VEHICLE_OPTIONS: Array<{ value: VehiclePayloadType; label: string }> = [
  { value: 'motorcycle', label: '2-Wheeler' },
  { value: 'compact', label: 'Hatchback' },
  { value: 'sedan', label: 'Sedan' },
  { value: 'suv', label: 'SUV' },
];

export default function CreateHostSpaceScreen() {
  const { saving, createSpace } = useHostSpacesStore();
  const insets = useSafeAreaInsets();

  const [spaceType, setSpaceType] = useState<SpaceType>('private_house');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('T Nagar');
  const [pincode, setPincode] = useState('600017');
  const [slots, setSlots] = useState('1');
  const [hourlyRate, setHourlyRate] = useState('30');
  const [entryInstructions, setEntryInstructions] = useState('');
  const [covered, setCovered] = useState(true);
  const [evCharging, setEvCharging] = useState(false);
  const [gated, setGated] = useState(true);
  const [vehicleTypes, setVehicleTypes] = useState<VehiclePayloadType[]>([
    'motorcycle',
    'compact',
    'sedan',
  ]);
  const [plotPhotos, setPlotPhotos] = useState<string[]>([]);
  const [ownershipProofUrl, setOwnershipProofUrl] = useState<string | undefined>();
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | undefined>();

  const handleAddPlotPhoto = (mode: 'camera' | 'gallery' | 'sample') => {
    if (plotPhotos.length >= 6) {
      Alert.alert('Photo Limit', 'Attach up to 6 pictures of your parking plot or gate.');
      return;
    }
    triggerHaptic('selection');
    pickDocumentPhoto(mode, `Plot View ${plotPhotos.length + 1}`).then((picked) => {
      if (picked) {
        triggerHaptic('success');
        setPlotPhotos((prev) => [...prev, picked.uri]);
      }
    });
  };

  const handlePinGps = async () => {
    try {
      const existing = await Location.getForegroundPermissionsAsync();
      let perm = existing;
      if (perm.status !== 'granted' && existing.canAskAgain) {
        perm = await Location.requestForegroundPermissionsAsync();
      }
      if (perm.status !== 'granted') {
        if (!perm.canAskAgain) {
          Alert.alert(
            'GPS Permission Needed',
            'Location access was permanently denied. Enable location in App Settings to pin exact parking plot coordinates.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Open Settings',
                onPress: () => {
                  Linking.openSettings().catch(() => {});
                },
              },
            ],
          );
        } else {
          Alert.alert('GPS Needed', 'Allow location access to pin exact parking plot coordinates.');
        }
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setPinnedCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      triggerHaptic('success');
    } catch {
      Alert.alert(
        'Location Unavailable',
        'Could not read current GPS coordinates; neighborhood center will be used.',
      );
    }
  };

  const toggleVehicleClass = (vt: VehiclePayloadType) => {
    triggerHaptic('selection');
    setVehicleTypes((prev) =>
      prev.includes(vt) ? (prev.length > 1 ? prev.filter((item) => item !== vt) : prev) : [...prev, vt],
    );
  };

  const handleCreate = async () => {
    const cleanName = name.trim();
    const cleanAddr = address.trim();
    const parsedSlots = parseInt(slots, 10);
    const parsedRate = parseFloat(hourlyRate);

    if (cleanName.length < 3) {
      Alert.alert('Check Space Name', 'Enter a descriptive name (e.g. "14B House Driveway · T Nagar").');
      return;
    }
    if (cleanAddr.length < 5) {
      Alert.alert('Check Street Address', 'Enter your street or flat number so drivers can find your gate.');
      return;
    }
    if (!Number.isFinite(parsedSlots) || parsedSlots < 1 || parsedSlots > 500) {
      Alert.alert('Invalid Capacity', 'Enter between 1 and 500 parking slots.');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 10 || parsedRate > 2000) {
      Alert.alert('Invalid Hourly Rate', 'Set an hourly tariff between ₹10 and ₹2,000.');
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      Alert.alert('Invalid Pincode', 'Enter a valid 6-digit postal pincode.');
      return;
    }
    if (plotPhotos.length === 0) {
      Alert.alert(
        'Plot Pictures Required',
        'Upload at least 1 picture of the parking plot or gate entrance so the review team can verify the location.',
      );
      return;
    }

    try {
      const created = await createSpace({
        name: cleanName,
        spaceType,
        entryInstructions: entryInstructions.trim() || undefined,
        address: cleanAddr,
        area,
        pincode,
        totalCapacity: parsedSlots,
        hourlyRate: parsedRate,
        evCharging,
        covered,
        gated,
        vehicleTypes,
        photoUrls: plotPhotos,
        ownershipProofUrl,
        coordinates: pinnedCoords,
      });
      triggerHaptic('success');
      Alert.alert(
        'Submitted for Location Verification',
        `"${created.name}" (${created.photoUrls?.length || plotPhotos.length} plot photo(s)) is queued for the Parkly Team to review and verify.`,
        [{ text: 'View Spaces', onPress: () => router.replace('/(tabs)/spaces') }],
      );
    } catch (err) {
      const classified = classifyApiError(err, 'Unable to publish your parking space right now.');
      Alert.alert('Could Not List Space', classified.message);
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
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/spaces'))}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </PressScale>
        <Text style={styles.headerTitle}>List Parking Space</Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom + 28, 40),
            gap: 12,
          }}
        >
          <Animated.View entering={ENTER_FADE_UP} style={styles.card}>
            <Text style={styles.fieldLabel}>PROPERTY TYPE</Text>
            <View style={styles.typeGrid}>
              {PROPERTY_TYPES.map((pt) => {
                const active = spaceType === pt.value;
                return (
                  <PressScale
                    key={pt.value}
                    style={[styles.typeOption, active && styles.typeOptionActive]}
                    contentStyle={styles.typeOptionInner}
                    haptic="selection"
                    onPress={() => {
                      setSpaceType(pt.value);
                      setSlots(pt.value === 'commercial' ? '8' : '1');
                      setHourlyRate(pt.value === 'commercial' ? '40' : '30');
                    }}
                  >
                    <Text style={[styles.typeOptionTitle, active && { color: colors.white }]}>
                      {pt.label}
                    </Text>
                    <Text style={[styles.typeOptionHint, active && { color: '#CBD5E1' }]}>
                      {pt.hint}
                    </Text>
                  </PressScale>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>SPACE NAME *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 14B Gandhi Street House Driveway"
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.fieldLabel}>STREET / HOUSE ADDRESS *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 14B, North Usman Road"
              placeholderTextColor={colors.textMuted}
              value={address}
              onChangeText={setAddress}
            />

            <Text style={styles.fieldLabel}>CHENNAI NEIGHBORHOOD</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginBottom: 4 }}
            >
              {CHENNAI_AREAS.map((hood) => {
                const active = area === hood;
                return (
                  <PressScale
                    key={hood}
                    style={[styles.pill, active && styles.pillActive]}
                    contentStyle={styles.pillInner}
                    onPress={() => setArea(hood)}
                  >
                    <Text style={[styles.pillText, active && { color: colors.white }]}>{hood}</Text>
                  </PressScale>
                );
              })}
            </ScrollView>

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>VACANT SLOTS *</Text>
                <TextInput
                  style={[styles.input, styles.mono]}
                  keyboardType="number-pad"
                  value={slots}
                  onChangeText={setSlots}
                  placeholder="1"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>HOURLY RATE (₹) *</Text>
                <TextInput
                  style={[styles.input, styles.mono]}
                  keyboardType="number-pad"
                  value={hourlyRate}
                  onChangeText={setHourlyRate}
                  placeholder="30"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>PINCODE</Text>
                <TextInput
                  style={[styles.input, styles.mono]}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={pincode}
                  onChangeText={setPincode}
                  placeholder="600017"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>SUPPORTED VEHICLES</Text>
            <View style={styles.pillWrap}>
              {VEHICLE_OPTIONS.map((v) => {
                const active = vehicleTypes.includes(v.value);
                return (
                  <PressScale
                    key={v.value}
                    style={[styles.pill, active && styles.pillActive]}
                    contentStyle={styles.pillInner}
                    onPress={() => toggleVehicleClass(v.value)}
                  >
                    <Text style={[styles.pillText, active && { color: colors.white }]}>
                      {v.label}
                    </Text>
                  </PressScale>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>GATE / ENTRY INSTRUCTIONS FOR DRIVERS</Text>
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
              multiline
              placeholder="e.g. Ring bell at wooden gate or verify 4-digit Gate PIN; park under shaded porch."
              placeholderTextColor={colors.textMuted}
              value={entryInstructions}
              onChangeText={setEntryInstructions}
            />

            <Text style={styles.fieldLabel}>PARKING PLOT PICTURES * ({plotPhotos.length}/6)</Text>
            <View style={styles.photoRow}>
              <PressScale
                style={styles.photoActionBtn}
                contentStyle={styles.photoActionInner}
                onPress={() => handleAddPlotPhoto('camera')}
              >
                <Ionicons name="camera-outline" size={15} color={colors.navy} />
                <Text style={styles.photoActionText}>Camera</Text>
              </PressScale>
              <PressScale
                style={styles.photoActionBtn}
                contentStyle={styles.photoActionInner}
                onPress={() => handleAddPlotPhoto('gallery')}
              >
                <Ionicons name="images-outline" size={15} color={colors.navy} />
                <Text style={styles.photoActionText}>Gallery</Text>
              </PressScale>
              <PressScale
                style={[styles.photoActionBtn, { backgroundColor: colors.primaryLight, borderColor: colors.primaryBorder }]}
                contentStyle={styles.photoActionInner}
                onPress={() => handleAddPlotPhoto('sample')}
              >
                <Ionicons name="scan-outline" size={15} color={colors.primary} />
                <Text style={[styles.photoActionText, { color: colors.primary }]}>Sample Plot</Text>
              </PressScale>
            </View>
            {plotPhotos.length > 0 && (
              <>
                <View style={styles.photoGrid}>
                  {plotPhotos.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.photoItem}>
                      {uri.startsWith('sample://') ? (
                        <View style={styles.samplePhoto}>
                          <Ionicons name="image-outline" size={22} color={colors.navy} />
                          <Text style={styles.samplePhotoText}>Plot #{idx + 1}</Text>
                        </View>
                      ) : (
                        <Image source={{ uri }} style={styles.realPhoto} />
                      )}
                      <PressScale
                        style={styles.removePhotoBtn}
                        contentStyle={styles.removePhotoInner}
                        accessibilityLabel={`Remove plot photo ${idx + 1}`}
                        onPress={() => setPlotPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Ionicons name="close" size={14} color={colors.white} />
                      </PressScale>
                    </View>
                  ))}
                </View>
                <Text style={styles.storedPhotoSummary}>
                  {plotPhotos.length} parking plot picture(s) attached for verification
                </Text>
              </>
            )}

            <DocumentPickerField
              label="Ownership / Residence Proof (Optional here)"
              hint="Property tax receipt, EB bill, or society NOC"
              value={ownershipProofUrl}
              onChange={setOwnershipProofUrl}
            />

            <PressScale
              style={styles.gpsBtn}
              contentStyle={styles.photoActionInner}
              onPress={handlePinGps}
            >
              <Ionicons name="locate-outline" size={15} color={colors.navy} />
              <Text style={styles.photoActionText}>
                {pinnedCoords
                  ? `GPS Pinned: ${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lng.toFixed(4)}`
                  : `Pin Plot GPS Coordinates (${area} default)`}
              </Text>
            </PressScale>

            <View style={styles.togglesBox}>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Covered Porch / Roof</Text>
                <Switch
                  value={covered}
                  onValueChange={setCovered}
                  trackColor={{ false: colors.borderStrong, true: colors.navy }}
                  thumbColor={colors.white}
                />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>EV Charging Socket (15A / Type 2)</Text>
                <Switch
                  value={evCharging}
                  onValueChange={setEvCharging}
                  trackColor={{ false: colors.borderStrong, true: colors.navy }}
                  thumbColor={colors.white}
                />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Locked Gate / CCTV Security</Text>
                <Switch
                  value={gated}
                  onValueChange={setGated}
                  trackColor={{ false: colors.borderStrong, true: colors.navy }}
                  thumbColor={colors.white}
                />
              </View>
            </View>

            <PressScale
              style={[styles.submitBtn, saving && { opacity: 0.65 }]}
              contentStyle={styles.primaryBtnInner}
              rippleColor={colors.rippleLight}
              disabled={saving}
              onPress={handleCreate}
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryBtnText}>Submit Space for Review</Text>
              )}
            </PressScale>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  mono: { fontVariant: ['tabular-nums'] },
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    ...theme.elevation.card,
  },
  fieldLabel: { color: colors.textSecondary, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeOption: {
    width: '48.5%',
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  typeOptionActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  typeOptionInner: { padding: 10, minHeight: 62, justifyContent: 'center' },
  typeOptionTitle: { color: colors.navy, fontSize: 13, fontWeight: '800' },
  typeOptionHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  input: {
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 46,
    color: colors.navy,
    fontSize: 14,
    fontWeight: '600',
  },
  row2: { flexDirection: 'row', gap: 8 },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    backgroundColor: colors.cardElevated,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  pillActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  pillInner: { minHeight: 38, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  pillText: { color: colors.navy, fontSize: 12.5, fontWeight: '700' },
  photoRow: { flexDirection: 'row', gap: 8 },
  photoActionBtn: {
    flex: 1,
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  photoActionInner: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  photoActionText: { color: colors.navy, fontSize: 12, fontWeight: '700' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoItem: { position: 'relative', width: 92, height: 76, borderRadius: 10, overflow: 'hidden' },
  realPhoto: { width: '100%', height: '100%' },
  samplePhoto: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  samplePhotoText: { color: colors.navy, fontSize: 11, fontWeight: '700' },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(11,22,40,0.82)',
    overflow: 'hidden',
  },
  removePhotoInner: {
    width: 28,
    height: 28,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storedPhotoSummary: { color: colors.success, fontSize: 12, fontWeight: '700' },
  gpsBtn: {
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  togglesBox: {
    backgroundColor: colors.cardElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  toggleLabel: { color: colors.navy, fontSize: 13.5, fontWeight: '700' },
  submitBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden', marginTop: 4 },
  primaryBtnInner: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
});
