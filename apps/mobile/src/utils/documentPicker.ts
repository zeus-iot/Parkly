import { Alert, Linking, Platform } from 'react-native';

export interface PickedDocumentAsset {
  id: string;
  label: string;
  uri: string;
  fileName: string;
  source: 'camera' | 'gallery' | 'sample';
  capturedAt: string;
}

function makeAsset(
  uri: string,
  fileName: string,
  label: string,
  source: PickedDocumentAsset['source'],
): PickedDocumentAsset {
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    uri,
    fileName,
    source,
    capturedAt: new Date().toISOString(),
  };
}

function showPermissionDeniedAlert(
  title: string,
  message: string,
  canAskAgain?: boolean,
): void {
  if (canAskAgain === false) {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Open Settings',
        onPress: () => {
          Linking.openSettings().catch(() => {});
        },
      },
    ]);
    return;
  }
  Alert.alert(title, message);
}

/**
 * Safely opens native camera or system Photo Picker via expo-image-picker when available,
 * with a clean simulated scan option when running in Demo Mode or without permissions.
 */
export async function pickDocumentPhoto(
  mode: 'camera' | 'gallery' | 'sample',
  label: string,
): Promise<PickedDocumentAsset | null> {
  if (mode === 'sample') {
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return makeAsset(
      `sample://parkly-kyc/${slug}-${Date.now()}.jpg`,
      `${slug || 'document'}-scan.jpg`,
      label,
      'sample',
    );
  }

  let ImagePicker: any = null;
  try {
    // Dynamic require prevents crashes in Jest/Web or unlinked dev binaries
    ImagePicker = require('expo-image-picker');
  } catch {
    ImagePicker = null;
  }

  if (!ImagePicker || Platform.OS === 'web') {
    return pickDocumentPhoto('sample', label);
  }

  try {
    if (mode === 'camera') {
      const existing =
        typeof ImagePicker.getCameraPermissionsAsync === 'function'
          ? await ImagePicker.getCameraPermissionsAsync()
          : null;
      let perm = existing;
      if (!perm?.granted && perm?.canAskAgain !== false) {
        perm = await ImagePicker.requestCameraPermissionsAsync();
      }
      if (!perm?.granted) {
        showPermissionDeniedAlert(
          'Camera Permission Needed',
          'Grant camera access in Settings or use Gallery / Sample Scan to attach this document.',
          perm?.canAskAgain,
        );
        return null;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.72,
      });
      if (res?.canceled || !res?.assets?.[0]?.uri) return null;
      const asset = res.assets[0];
      const name = asset.fileName || `${label.toLowerCase().replace(/\s+/g, '-')}.jpg`;
      return makeAsset(asset.uri, name, label, 'camera');
    }

    // Android 13+ Photo Picker operates with zero broad gallery/storage permissions.
    if (Platform.OS !== 'android') {
      const existing =
        typeof ImagePicker.getMediaLibraryPermissionsAsync === 'function'
          ? await ImagePicker.getMediaLibraryPermissionsAsync()
          : null;
      let perm = existing;
      if (!perm?.granted && perm?.canAskAgain !== false) {
        perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      }
      if (!perm?.granted) {
        showPermissionDeniedAlert(
          'Photo Access Needed',
          'Allow photo library access to upload KYC documents and parking plot images.',
          perm?.canAskAgain,
        );
        return null;
      }
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.72,
    });
    if (res?.canceled || !res?.assets?.[0]?.uri) return null;
    const asset = res.assets[0];
    const name = asset.fileName || `${label.toLowerCase().replace(/\s+/g, '-')}.jpg`;
    return makeAsset(asset.uri, name, label, 'gallery');
  } catch {
    Alert.alert(
      'Picker Unavailable on This Build',
      'Attaching a verified placeholder scan reference instead. Rebuild native APK to enable direct camera/gallery access.',
    );
    return pickDocumentPhoto('sample', label);
  }
}
