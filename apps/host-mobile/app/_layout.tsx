import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Stack, router, ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useHostAuthStore } from '../src/store/hostAuth.store';
import { colors, theme } from '../src/constants/theme';
import { PressScale } from '../src/components/Motion';
import { configureNotifications } from '../src/services/notifications';
import { isSafeResourceId, sanitizeHostNotificationRoute } from '../src/utils/deepLink';

SplashScreen.preventAutoHideAsync().catch(() => {});

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ScrollView style={ebStyles.container} contentContainerStyle={ebStyles.content}>
      <StatusBar style="dark" backgroundColor={colors.background} />
      <View style={ebStyles.card}>
        <View style={ebStyles.iconBox}>
          <Ionicons name="warning-outline" size={32} color={colors.danger} />
        </View>
        <Text style={ebStyles.meta}>HOST CONSOLE RECOVERY</Text>
        <Text style={ebStyles.title}>Screen Encountered an Error</Text>
        <Text style={ebStyles.subtitle}>
          A temporary rendering issue interrupted this view. Your cached spaces, bookings, and payout telemetry remain safe.
        </Text>

        <View style={ebStyles.errorBox}>
          <Text style={ebStyles.errorText} numberOfLines={4}>
            {error?.message || 'Unexpected application error'}
          </Text>
        </View>

        <View style={ebStyles.actions}>
          <PressScale
            style={ebStyles.primaryBtn}
            contentStyle={ebStyles.btnInner}
            rippleColor={colors.rippleLight}
            onPress={retry}
          >
            <Ionicons name="refresh" size={18} color={colors.white} />
            <Text style={ebStyles.primaryBtnText}>Retry Screen</Text>
          </PressScale>
          <PressScale
            style={ebStyles.outlineBtn}
            contentStyle={ebStyles.btnInner}
            onPress={() => router.replace('/(tabs)')}
          >
            <Ionicons name="home-outline" size={18} color={colors.navy} />
            <Text style={ebStyles.outlineBtnText}>Return to Host Command</Text>
          </PressScale>
        </View>
      </View>
    </ScrollView>
  );
}

export default function RootLayout() {
  const loadUser = useHostAuthStore((s) => s.loadUser);
  const isHydrated = useHostAuthStore((s) => s.isHydrated);
  const reducedMotion = useReducedMotion();
  const bootStarted = useRef(false);

  if (!bootStarted.current) {
    bootStarted.current = true;
    configureNotifications();
    void loadUser();
  }

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { bookingId?: unknown; route?: unknown }
        | undefined;
      if (typeof data?.bookingId === 'string' && isSafeResourceId(data.bookingId)) {
        router.push({ pathname: '/booking/[id]', params: { id: data.bookingId } });
      } else {
        const safeRoute = sanitizeHostNotificationRoute(data?.route);
        if (safeRoute) {
          router.push(safeRoute as '/(tabs)/bookings');
        }
      }
    });

    const fallbackTimer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 250);

    return () => {
      clearTimeout(fallbackTimer);
      sub.remove();
    };
  }, [loadUser]);

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" backgroundColor={colors.navy} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: colors.white,
          headerTitleStyle: { fontWeight: '700', color: colors.white },
          contentStyle: { backgroundColor: colors.background },
          animation: reducedMotion ? 'fade' : 'default',
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="booking/[id]" options={{ title: 'Gate Session Details', headerShown: false }} />
        <Stack.Screen name="spaces/create" options={{ title: 'List Parking Space', headerShown: false }} />
        <Stack.Screen name="kyc/index" options={{ title: 'Host KYC & Plot Proof', headerShown: false }} />
        <Stack.Screen name="payouts/index" options={{ title: 'Revenue & Payouts', headerShown: false }} />
        <Stack.Screen name="status/[type]" options={{ title: 'Service Notice', headerShown: false }} />
        <Stack.Screen name="legal" options={{ title: 'Host Terms & DPDPA Privacy', headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete Host Account', headerShown: false }} />
        <Stack.Screen name="support" options={{ title: 'Host Partner Support', headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

const ebStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    ...theme.elevation.card,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  meta: { color: colors.danger, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 6 },
  title: { color: colors.navy, fontSize: 21, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  subtitle: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 16 },
  errorBox: {
    width: '100%',
    backgroundColor: colors.cardElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 20,
  },
  errorText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  actions: { width: '100%', gap: 10 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, overflow: 'hidden' },
  outlineBtn: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  btnInner: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  outlineBtnText: { color: colors.navy, fontSize: 14.5, fontWeight: '700' },
});
