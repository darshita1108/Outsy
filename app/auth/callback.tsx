import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { Button, Card, Screen } from '../../src/components/ui';
import { supabase, normalizeError } from '../../src/lib/supabase';
import { isCustomBackendConfigured } from '../../src/lib/apiClient';
import { completeGoogleTokenLogin, fetchMyProfileAndRole } from '../../src/services/authService';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

/**
 * Race-free auth callback handler:
 * On web, supabase-js with `detectSessionInUrl: true` automatically exchanges
 * `?code=` / `#access_token=`. We check `getSession()` first and only exchange
 * manually if a session hasn't already been established (prevents double-exchange hangs).
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { setSession, setProfile, setAdminRole } = useAuthStore();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const routeAfterSession = async (session: any, flowType: string | null) => {
      if (flowType === 'recovery') {
        router.replace('/auth/reset-password');
        return;
      }
      setSession(session);
      try {
        const { profile, adminRole } = await fetchMyProfileAndRole(session.user.id);
        setProfile(profile);
        setAdminRole(adminRole);
        if (profile && !profile.onboarding_completed) {
          router.replace('/onboarding');
        } else {
          router.replace('/(tabs)/explore');
        }
      } catch {
        router.replace('/(tabs)/explore');
      }
    };

    if (isCustomBackendConfigured) {
      (async () => {
        try {
          const rawUrl =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? window.location.href
              : await Linking.getInitialURL();
          if (!rawUrl) {
            router.replace('/(auth)/login');
            return;
          }
          const parsed = new URL(rawUrl);
          const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
          const errDesc =
            hashParams.get('error_description') ??
            parsed.searchParams.get('error_description') ??
            parsed.searchParams.get('error');
          if (errDesc) {
            if (active) setError(normalizeError(decodeURIComponent(errDesc)));
            return;
          }
          const accessToken =
            hashParams.get('access_token') ?? parsed.searchParams.get('access_token');
          if (!accessToken) {
            if (active) setError('Missing OAuth token in callback.');
            return;
          }
          const { session } = await completeGoogleTokenLogin(accessToken);
          await routeAfterSession(session, null);
        } catch (e) {
          if (active) setError(normalizeError(e));
        }
      })();
      return () => {
        active = false;
      };
    }

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active || !session) return;
      if (event === 'PASSWORD_RECOVERY') {
        routeAfterSession(session, 'recovery');
      } else if (event === 'SIGNED_IN') {
        routeAfterSession(session, null);
      }
    });

    (async () => {
      try {
        const rawUrl =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? window.location.href
            : await Linking.getInitialURL();

        if (!rawUrl) {
          router.replace('/(auth)/login');
          return;
        }

        const parsed = new URL(rawUrl);
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        const errDesc =
          hashParams.get('error_description') ??
          parsed.searchParams.get('error_description') ??
          parsed.searchParams.get('error');
        if (errDesc) {
          if (active) setError(normalizeError(decodeURIComponent(errDesc)));
          return;
        }

        const flowType = hashParams.get('type') ?? parsed.searchParams.get('type');

        // Give detectSessionInUrl a brief moment on web
        const firstCheck = await supabase.auth.getSession();
        if (firstCheck.data.session?.user) {
          await routeAfterSession(firstCheck.data.session, flowType);
          return;
        }

        const code = parsed.searchParams.get('code');
        const accessToken =
          hashParams.get('access_token') ?? parsed.searchParams.get('access_token');
        const refreshToken =
          hashParams.get('refresh_token') ?? parsed.searchParams.get('refresh_token');

        if (code) {
          const { data, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exErr) {
            // Re-check session in case supabase-js auto-exchanged simultaneously
            const retry = await supabase.auth.getSession();
            if (retry.data.session?.user) {
              await routeAfterSession(retry.data.session, flowType);
              return;
            }
            throw exErr;
          }
          if (data.session) {
            await routeAfterSession(data.session, flowType);
            return;
          }
        } else if (accessToken && refreshToken) {
          const { data, error: sErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sErr) throw sErr;
          if (data.session) {
            await routeAfterSession(data.session, flowType);
            return;
          }
        }

        // Fallback wait before sending back to login
        setTimeout(async () => {
          if (!active) return;
          const finalCheck = await supabase.auth.getSession();
          if (finalCheck.data.session?.user) {
            await routeAfterSession(finalCheck.data.session, flowType);
          } else {
            router.replace('/(auth)/login');
          }
        }, 1200);
      } catch (e) {
        if (active) setError(normalizeError(e));
      }
    })();

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [router, setSession, setProfile, setAdminRole]);

  return (
    <Screen scroll maxWidth={480} contentContainerStyle={styles.outer}>
      <Card style={{ alignItems: 'center', gap: spacing.md }}>
        {error ? (
          <>
            <Text style={[typography.h2, { color: theme.error }]}>Sign-in link issue</Text>
            <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center' }]}>
              {error}
            </Text>
            <Button title="Back to Sign In" onPress={() => router.replace('/(auth)/login')} />
          </>
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[typography.h3, { color: theme.text }]}>Completing sign-in...</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Verifying your secure session with Supabase.
            </Text>
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxl },
});
