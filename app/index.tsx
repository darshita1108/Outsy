import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthStore } from '../src/store/authStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useTheme } from '../src/store/themeStore';

export default function Index() {
  const theme = useTheme();
  const { initialized, session, profile } = useAuthStore();
  const { hydrated, onboardingCompleted, previewGuestActive, selectedMode } = useOutseeStore();

  if (!initialized || !hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // Returning authenticated user who completed onboarding
  if (session && (profile?.onboarding_completed || onboardingCompleted)) {
    return <Redirect href={selectedMode === 'date' ? '/(date)/discover' : '/(tabs)/explore'} />;
  }

  // Authenticated new user still needs onboarding
  if (session && profile && !profile.onboarding_completed && !onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  // Guest/preview user who already completed onboarding — never repeat onboarding!
  if (onboardingCompleted && previewGuestActive) {
    return <Redirect href={selectedMode === 'date' ? '/(date)/discover' : '/(tabs)/explore'} />;
  }

  // First-time user → Welcome Screen
  return <Redirect href="/(auth)/welcome" />;
}
