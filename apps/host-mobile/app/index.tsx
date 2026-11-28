import React, { useEffect } from 'react';
import { router } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { colors } from '../src/constants/theme';
import { useHostAuthStore } from '../src/store/hostAuth.store';

export default function Index() {
  const isHydrated = useHostAuthStore((s) => s.isHydrated);
  const isAuthenticated = useHostAuthStore((s) => s.isAuthenticated);
  const user = useHostAuthStore((s) => s.user);

  useEffect(() => {
    if (!isHydrated) return;
    if (!isAuthenticated) {
      router.replace('/(auth)/login');
      return;
    }
    if (user?.role === 'driver') {
      router.replace('/(auth)/onboarding');
      return;
    }
    router.replace('/(tabs)');
  }, [isHydrated, isAuthenticated, user?.role]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}
