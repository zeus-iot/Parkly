jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Linking: { openSettings: jest.fn(async () => {}) },
  Platform: { OS: 'android' },
  NativeModules: {
    RestoreCredentialsModule: {
      hasSyncedRestoreCredential: jest.fn(async () => true),
      setRestoreChallengeEndpoint: jest.fn(async () => true),
      consumePendingRestoreAssertion: jest.fn(async () => '{"id":"host-cred-1"}'),
      createRestoreCredential: jest.fn(async () => '{"id":"host-reg-1"}'),
      getRestoreCredential: jest.fn(async () => '{"id":"host-assert-1"}'),
      clearRestoreCredentialState: jest.fn(async () => true),
    },
  },
}));

jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  getMediaLibraryPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

import { Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { pickDocumentPhoto } from '../utils/documentPicker';
import {
  clearRestoreCredentialState,
  consumePendingRestoreAssertion,
  createRestoreCredential,
  getRestoreCredential,
  hasSyncedRestoreCredential,
} from '../services/restoreCredentials';

describe('host documentPicker & restoreCredentials (Android compliance)', () => {
  beforeEach(() => {
    (Platform as { OS: string }).OS = 'android';
    jest.clearAllMocks();
  });

  it('uses zero-permission Android Photo Picker without calling requestMediaLibraryPermissionsAsync', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://media/picker/9', fileName: 'plot.jpg' }],
    });

    const picked = await pickDocumentPhoto('gallery', 'Plot View 1');

    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.getMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(picked?.source).toBe('gallery');
    expect(picked?.fileName).toBe('plot.jpg');
  });

  it('offers Open Settings alert when camera permission is permanently denied', async () => {
    (ImagePicker.getCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      canAskAgain: false,
    });

    const picked = await pickDocumentPhoto('camera', 'Owner ID');

    expect(picked).toBeNull();
    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const buttons = (Alert.alert as jest.Mock).mock.calls[0]?.[2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    expect(buttons?.some((b) => b.text === 'Open Settings')).toBe(true);
    buttons?.find((b) => b.text === 'Open Settings')?.onPress?.();
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
  });

  it('delegates RestoreCredentials calls to NativeModules on Android and no-ops safely on web', async () => {
    expect(await hasSyncedRestoreCredential()).toBe(true);
    expect(await createRestoreCredential('{"challenge":"abc"}', false)).toBe('{"id":"host-reg-1"}');
    expect(await getRestoreCredential('{"challenge":"xyz"}')).toBe('{"id":"host-assert-1"}');
    expect(await consumePendingRestoreAssertion()).toBe('{"id":"host-cred-1"}');
    expect(await clearRestoreCredentialState()).toBe(true);

    (Platform as { OS: string }).OS = 'web';
    expect(await hasSyncedRestoreCredential()).toBe(false);
    expect(await createRestoreCredential('{"challenge":"abc"}')).toBeNull();
    expect(await clearRestoreCredentialState()).toBe(false);
  });
});
