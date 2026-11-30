import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { notificationApi } from '../api/client';

export const DEFAULT_CHANNEL_ID = 'parkly_host_default';

let handlerConfigured = false;

export function configureNotifications(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: 'Parkly Host Gate & Payout Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 220, 120, 220],
      lightColor: '#D90410',
      sound: 'default',
    }).catch(() => {});
  }
}

export interface PushRegistrationResult {
  granted: boolean;
  canAskAgain?: boolean;
  token?: string;
  platform: 'android' | 'ios' | 'expo' | 'web';
  registeredOnServer: boolean;
}

export async function registerForPushNotificationsAsync(
  syncWithServer = true,
): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return { granted: false, platform: 'web', registeredOnServer: false };
  }

  configureNotifications();

  try {
    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    let canAskAgain = existing.canAskAgain;

    if (finalStatus !== 'granted' && existing.canAskAgain !== false) {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
      canAskAgain = requested.canAskAgain;
    }

    if (finalStatus !== 'granted') {
      return {
        granted: false,
        canAskAgain,
        platform: Platform.OS === 'android' ? 'android' : 'ios',
        registeredOnServer: false,
      };
    }

    let pushToken: string | undefined;
    const projectId =
      Constants?.expoConfig?.extra?.['eas']?.['projectId'] ||
      Constants?.easConfig?.projectId;

    if (Device.isDevice && projectId) {
      try {
        const tokenResp = await Notifications.getExpoPushTokenAsync({ projectId });
        pushToken = tokenResp.data;
      } catch {
        // Fallback below
      }
    }

    if (!pushToken) {
      try {
        const deviceToken = await Notifications.getDevicePushTokenAsync();
        if (typeof deviceToken?.data === 'string' && deviceToken.data.length > 0) {
          pushToken = deviceToken.data;
        }
      } catch {
        pushToken = `local-host-${Platform.OS}-${Device.modelName || 'device'}`;
      }
    }

    const platform: 'android' | 'ios' | 'expo' =
      Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'expo';

    let registeredOnServer = false;
    if (syncWithServer && pushToken) {
      try {
        await notificationApi.registerDevice(pushToken, platform);
        registeredOnServer = true;
      } catch {
        registeredOnServer = false;
      }
    }

    return {
      granted: true,
      token: pushToken,
      platform,
      registeredOnServer,
    };
  } catch {
    return {
      granted: false,
      platform: Platform.OS === 'android' ? 'android' : 'ios',
      registeredOnServer: false,
    };
  }
}
