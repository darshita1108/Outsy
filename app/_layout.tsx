import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import {
  PlayfairDisplay_500Medium,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from '@expo-google-fonts/playfair-display';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../src/components/ui';
import { AppShell } from '../src/components/AppShell';
import { ModeSwitcherModal } from '../src/components/ModeSwitcher';
import { QuotaPaywallModal } from '../src/components/QuotaPaywallModal';
import { BackButton } from '../src/components/BackButton';
import { isSupabaseConfigured, supabase } from '../src/lib/supabase';
import {
  apiFetch,
  getAccessToken,
  isCustomBackendConfigured,
  subscribeApiAuth,
} from '../src/lib/apiClient';
import { fetchMyProfileAndRole } from '../src/services/authService';
import { registerPushDevice } from '../src/services/notificationService';
import { useAuthStore } from '../src/store/authStore';
import { useDemoStore } from '../src/store/demoStore';
import { useModeStore } from '../src/store/modeStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useDateStore } from '../src/store/dateStore';
import { useMonetizationStore } from '../src/store/monetizationStore';
import { useTheme, useThemeStore } from '../src/store/themeStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AuthBootstrap() {
  const { setSession, setProfile, setAdminRole, setInitialized, reset } = useAuthStore();

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setInitialized(true);
      return;
    }

    let mounted = true;

    const loadUser = async (userId: string) => {
      try {
        const { profile, adminRole } = await fetchMyProfileAndRole(userId);
        if (!mounted) return;
        setProfile(profile);
        setAdminRole(adminRole);
        registerPushDevice(userId).catch(() => {});
      } catch {
        // Keep session; profile screen surfaces retry
      }
    };

    if (isCustomBackendConfigured) {
      const bootstrapCustomAuth = async () => {
        try {
          const token = await getAccessToken();
          if (!token) {
            if (mounted) {
              reset();
              setInitialized(true);
            }
            return;
          }
          const me = await apiFetch<{
            user: { _id?: string; id?: string; email?: string; roles?: string[] } | null;
          }>('/api/auth/me');
          const uid = String(me.user?.id || me.user?._id || '');
          if (!uid || !mounted) {
            reset();
            setInitialized(true);
            return;
          }
          const sessionUser = { id: uid, email: me.user?.email ?? undefined } as any;
          setSession({ access_token: token, user: sessionUser } as any);
          await loadUser(uid);
        } catch {
          if (mounted) reset();
        } finally {
          if (mounted) setInitialized(true);
        }
      };

      bootstrapCustomAuth();
      const unsub = subscribeApiAuth((signedIn) => {
        if (!mounted) return;
        if (signedIn) {
          bootstrapCustomAuth();
        } else {
          reset();
          queryClient.clear();
        }
      });
      return () => {
        mounted = false;
        unsub();
      };
    }

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      setSession(session);
      if (session?.user) {
        await loadUser(session.user.id);
      }
      if (mounted) setInitialized(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      setSession(session);
      if (session?.user) {
        await loadUser(session.user.id);
      } else {
        reset();
        queryClient.clear();
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [setSession, setProfile, setAdminRole, setInitialized, reset]);

  return null;
}

function ThemedStack() {
  const theme = useTheme();
  const hydrated = useThemeStore((s) => s.hydrated);
  const hydrate = useThemeStore((s) => s.hydrate);
  const modeHydrated = useModeStore((s) => s.hydrated);
  const hydrateMode = useModeStore((s) => s.hydrate);
  const demoHydrated = useDemoStore((s) => s.hydrated);
  const hydrateDemo = useDemoStore((s) => s.hydrate);
  const outseeHydrated = useOutseeStore((s) => s.hydrated);
  const hydrateOutsee = useOutseeStore((s) => s.hydrate);
  const dateHydrated = useDateStore((s) => s.hydrated);
  const hydrateDate = useDateStore((s) => s.hydrate);
  const monHydrated = useMonetizationStore((s) => s.hydrated);
  const hydrateMon = useMonetizationStore((s) => s.hydrate);
  const syncRegionFromLocation = useMonetizationStore((s) => s.syncRegionFromLocation);
  const outseeCity = useOutseeStore((s) => s.city);
  const profileCity = useAuthStore((s) => s.profile?.city);
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    hydrate();
    hydrateMode();
    hydrateDemo();
    hydrateOutsee();
    hydrateDate();
    hydrateMon();
  }, [hydrate, hydrateMode, hydrateDemo, hydrateOutsee, hydrateDate, hydrateMon]);

  useEffect(() => {
    if (!monHydrated) return;
    syncRegionFromLocation(outseeCity || profileCity);
  }, [monHydrated, outseeCity, profileCity, syncRegionFromLocation]);

  if (!hydrated || !modeHydrated || !demoHydrated || !outseeHydrated || !dateHydrated || !monHydrated || (!fontsLoaded && !fontError)) {
    return null;
  }

  return (
    <View key={theme.mode} style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <AppShell>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.text,
            headerTitleStyle: { fontFamily: 'PlusJakartaSans_700Bold', fontWeight: '700' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: theme.background },
            headerLeft: ({ tintColor }) => <BackButton tintColor={String(tintColor ?? theme.text)} />,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
          <Stack.Screen name="auth/reset-password" options={{ title: 'Reset Password' }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="(date)" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" options={{ title: 'Not Found' }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="date-onboarding" options={{ title: 'Welcome to Date mode', headerShown: false }} />
          <Stack.Screen name="date/create" options={{ title: 'Create Date Plan', headerShown: false }} />
          <Stack.Screen name="date/plans/[id]" options={{ title: 'Date Plan Details', headerShown: false }} />
          <Stack.Screen name="date/chat/[matchId]" options={{ title: 'Date Chat', headerShown: false }} />
          <Stack.Screen name="events/[id]" options={{ title: 'Event Details' }} />
          <Stack.Screen name="saved" options={{ title: 'Interested & Saved' }} />
          <Stack.Screen name="search" options={{ title: 'Search' }} />
          <Stack.Screen name="people" options={{ title: 'Discover People' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="plans/[id]" options={{ title: 'Plan Details', headerShown: false }} />
          <Stack.Screen name="plans/[id]/interested" options={{ title: 'Requests & Group Builder' }} />
          <Stack.Screen name="plans/[id]/chat" options={{ title: 'Group Chat', headerShown: false }} />
          <Stack.Screen name="messages/new" options={{ title: 'New Message', headerShown: false }} />
          <Stack.Screen name="messages/[id]" options={{ title: 'Direct Message', headerShown: false }} />
          <Stack.Screen name="plans/[id]/polls" options={{ title: 'Group Polls' }} />
          <Stack.Screen name="plans/[id]/expenses" options={{ title: 'Expenses & Split' }} />
          <Stack.Screen name="plans/[id]/manage" options={{ title: 'Manage Plan', headerShown: false }} />
          <Stack.Screen name="plans/[id]/edit" options={{ title: 'Edit Plan' }} />
          <Stack.Screen name="profile/[id]" options={{ title: 'Profile' }} />
          <Stack.Screen name="profile/edit" options={{ title: 'Edit Profile', headerShown: false }} />
          <Stack.Screen name="profile/preview" options={{ title: 'Profile Preview', headerShown: false }} />
          <Stack.Screen name="friends" options={{ title: 'Friends & Companions' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="plus/index" options={{ title: 'OUTSY Plus', headerShown: false }} />
          <Stack.Screen name="plus/manage" options={{ title: 'Subscription' }} />
          <Stack.Screen name="safety" options={{ title: 'Safety Centre' }} />
          <Stack.Screen name="help" options={{ title: 'Help & Support' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy Policy' }} />
          <Stack.Screen name="terms" options={{ title: 'Terms of Service' }} />
          <Stack.Screen name="admin/index" options={{ title: 'Admin Console' }} />
        </Stack>
      </AppShell>
      <ModeSwitcherModal />
      <QuotaPaywallModal />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthBootstrap />
          <ThemedStack />
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
