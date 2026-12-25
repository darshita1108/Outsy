import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';
import { useDemoStore } from '../store/demoStore';
import { useOutseeStore } from '../store/outseeStore';
import { MODE_ACCENTS, useModeStore } from '../store/modeStore';
import { useTheme, useThemeStore } from '../store/themeStore';
import { Avatar } from './ui';
import { ModeSegmentedToggle } from './ModeSwitcher';
import { radius, shadows, spacing, typography } from '../theme/tokens';

export const DESKTOP_SIDEBAR_BREAKPOINT = 960;

type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  match: (pathname: string) => boolean;
  cta?: boolean;
};

const HIDE_SHELL_PREFIXES = [
  '/welcome',
  '/login',
  '/register',
  '/otp',
  '/forgot-password',
  '/onboarding',
  '/date-onboarding',
  '/auth/',
];

export function useShowDesktopSidebar(): boolean {
  const { width } = useWindowDimensions();
  const pathname = usePathname() || '/';
  if (Platform.OS !== 'web' || width < DESKTOP_SIDEBAR_BREAKPOINT) return false;
  if (pathname === '/') return false;
  return !HIDE_SHELL_PREFIXES.some((p) => pathname.startsWith(p));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const showSidebar = useShowDesktopSidebar();
  const pathname = usePathname() || '/';
  const router = useRouter();
  const theme = useTheme();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const { user, profile, adminRole, location } = useAuthStore();
  const activeMode = useModeStore((s) => s.activeMode);
  const setActiveModeLocal = useModeStore((s) => s.setActiveModeLocal);
  const demoEnabled = useDemoStore((s) => s.enabled);
  const toggleDemo = useDemoStore((s) => s.toggle);
  const outseeCity = useOutseeStore((s) => s.city);

  // Sync mode indicator strictly when pathname changes into a Date or Social root tab
  const isDateRoute =
    pathname === '/discover' ||
    pathname === '/likes' ||
    pathname === '/matches' ||
    pathname === '/chats' ||
    pathname.startsWith('/date/') ||
    pathname.startsWith('/(date)');
  const isSocialTabRoute =
    pathname === '/explore' ||
    pathname === '/interested' ||
    pathname === '/my-plans' ||
    pathname === '/inbox' ||
    pathname === '/create' ||
    pathname.startsWith('/(tabs)');
  const visualMode = isDateRoute ? 'date' : isSocialTabRoute ? 'social' : activeMode;
  const mood = MODE_ACCENTS[visualMode];
  const activeCity = outseeCity || location.city || profile?.city || 'Pune';

  React.useEffect(() => {
    if (isDateRoute && activeMode !== 'date') {
      setActiveModeLocal('date');
    } else if (isSocialTabRoute && activeMode !== 'social') {
      setActiveModeLocal('social');
    }
    // Intentionally depend on pathname/route flags (not activeMode) so explicit user switches never fight the current route before navigation completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDateRoute, isSocialTabRoute]);

  if (!showSidebar) {
    return <View style={{ flex: 1, backgroundColor: theme.background }}>{children}</View>;
  }

  const socialNav: NavItem[] = [
    {
      key: 'explore',
      label: 'Discover',
      href: '/(tabs)/explore',
      icon: 'home-outline',
      activeIcon: 'home',
      match: (p) => p === '/explore' || p.startsWith('/events'),
    },
    {
      key: 'interested',
      label: 'Interested',
      href: '/(tabs)/interested',
      icon: 'heart-outline',
      activeIcon: 'heart',
      match: (p) => p.startsWith('/interested') || p.startsWith('/saved'),
    },
    {
      key: 'my-plans',
      label: 'My Plans',
      href: '/(tabs)/my-plans',
      icon: 'calendar-outline',
      activeIcon: 'calendar',
      match: (p) => p.startsWith('/my-plans'),
    },
    {
      key: 'chats',
      label: 'Inbox',
      href: '/(tabs)/inbox',
      icon: 'chatbubble-ellipses-outline',
      activeIcon: 'chatbubble-ellipses',
      match: (p) => p.startsWith('/inbox') || p.startsWith('/messages') || p.endsWith('/chat'),
    },
    {
      key: 'profile',
      label: 'Profile',
      href: '/(tabs)/profile',
      icon: 'person-outline',
      activeIcon: 'person',
      match: (p) => p === '/profile' || p.startsWith('/profile/edit') || p.startsWith('/profile/preview'),
    },
  ];

  const dateNav: NavItem[] = [
    {
      key: 'discover',
      label: 'Discover',
      href: '/(date)/discover',
      icon: 'flame-outline',
      activeIcon: 'flame',
      match: (p) => p === '/discover',
    },
    {
      key: 'likes',
      label: 'Likes',
      href: '/(date)/likes',
      icon: 'heart-outline',
      activeIcon: 'heart',
      match: (p) => p.startsWith('/likes'),
    },
    {
      key: 'matches',
      label: 'Dates',
      href: '/(date)/matches',
      icon: 'sparkles-outline',
      activeIcon: 'sparkles',
      match: (p) => p.startsWith('/matches'),
    },
    {
      key: 'date-chats',
      label: 'Chats',
      href: '/(date)/chats',
      icon: 'chatbubble-ellipses-outline',
      activeIcon: 'chatbubble-ellipses',
      match: (p) => p === '/chats' || p.startsWith('/date/chat'),
    },
    {
      key: 'date-profile',
      label: 'Date Profile',
      href: '/(date)/profile',
      icon: 'person-circle-outline',
      activeIcon: 'person-circle',
      match: (p) => p.startsWith('/(date)/profile'),
    },
  ];

  const navItems = visualMode === 'date' ? dateNav : socialNav;

  const utilityItems: NavItem[] = [
    {
      key: 'plus',
      label: 'OUTSY Plus',
      href: '/plus',
      icon: 'sparkles-outline',
      activeIcon: 'sparkles',
      match: (p) => p.startsWith('/plus'),
    },
    {
      key: 'safety',
      label: 'Safety Centre',
      href: '/safety',
      icon: 'shield-checkmark-outline',
      activeIcon: 'shield-checkmark',
      match: (p) => p.startsWith('/safety'),
    },
    {
      key: 'settings',
      label: 'Settings',
      href: '/settings',
      icon: 'settings-outline',
      activeIcon: 'settings',
      match: (p) => p.startsWith('/settings'),
    },
    ...(adminRole
      ? [
          {
            key: 'admin',
            label: 'Admin Console',
            href: '/admin',
            icon: 'construct-outline' as keyof typeof Ionicons.glyphMap,
            activeIcon: 'construct' as keyof typeof Ionicons.glyphMap,
            match: (p: string) => p.startsWith('/admin'),
          },
        ]
      : []),
  ];

  const toggleDark = () => {
    setPreference(theme.mode === 'dark' ? 'light' : 'dark');
  };

  return (
    <View style={[styles.shell, { backgroundColor: theme.background }]}>
      {/* Persistent Desktop Left Navigation Sidebar */}
      <View
        {...(Platform.OS === 'web' ? { role: 'navigation' as const } : {})}
        accessibilityLabel="Primary navigation"
        style={[
          styles.sidebar,
          {
            backgroundColor: theme.surface,
            borderRightColor: theme.border,
          },
        ]}
      >
        {/* Brand Header */}
        <Pressable
          onPress={() => router.push(visualMode === 'date' ? '/(date)/discover' : '/(tabs)/explore')}
          accessibilityRole="link"
          accessibilityLabel="OUTSY Home"
          style={[styles.brandRow, { cursor: 'pointer' } as ViewStyle]}
        >
          <View style={[styles.logoMark, { backgroundColor: mood.badgeBg }]}>
            <Ionicons
              name={visualMode === 'date' ? 'heart' : 'compass'}
              size={20}
              color={mood.badgeFg}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: 'PlayfairDisplay_700Bold',
                fontSize: 24,
                letterSpacing: -0.6,
                color: theme.text,
              }}
            >
              outsy
            </Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {activeCity.toUpperCase()} · {mood.label.toUpperCase()}
            </Text>
          </View>
        </Pressable>

        {/* Inline Bumble-style Mode Switcher */}
        <View style={{ marginBottom: spacing.md }}>
          <ModeSegmentedToggle />
        </View>

        {/* Prominent Create Plan CTA (Social mode) */}
        {visualMode === 'social' ? (
          <Pressable
            onPress={() => router.push('/(tabs)/create')}
            accessibilityRole="button"
            accessibilityLabel="Create a new plan"
            style={({ pressed }) => [
              styles.createCta,
              {
                backgroundColor: pathname.startsWith('/create') ? theme.surfaceMuted : theme.primary,
                borderWidth: pathname.startsWith('/create') ? 1 : 0,
                borderColor: theme.borderStrong,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.985 : 1 }],
                ...(theme.mode === 'light' ? shadows.card : {}),
              },
              { cursor: 'pointer' } as ViewStyle,
            ]}
          >
            <Ionicons
              name="add-circle"
              size={20}
              color={pathname.startsWith('/create') ? theme.text : theme.primaryText}
            />
            <Text
              style={[
                typography.bodyStrong,
                { color: pathname.startsWith('/create') ? theme.text : theme.primaryText },
              ]}
            >
              Create plan
            </Text>
          </Pressable>
        ) : null}

        {/* Primary Links */}
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 2 }}>
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Pressable
                  key={item.key}
                  onPress={() => router.push(item.href as never)}
                  accessibilityRole="link"
                  accessibilityState={{ selected: active }}
                  {...(Platform.OS === 'web' && active ? { 'aria-current': 'page' as const } : {})}
                  accessibilityLabel={item.label}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.navRow,
                    {
                      backgroundColor: active
                        ? visualMode === 'date'
                          ? 'rgba(242,168,190,0.14)'
                          : theme.accentSoft
                        : hovered
                        ? theme.surfaceMuted
                        : 'transparent',
                      opacity: pressed ? 0.85 : 1,
                    },
                    { cursor: 'pointer' } as ViewStyle,
                  ]}
                >
                  {active ? (
                    <View
                      style={[
                        styles.activeBar,
                        { backgroundColor: visualMode === 'date' ? mood.accent : theme.primary },
                      ]}
                    />
                  ) : null}
                  <Ionicons
                    name={active ? item.activeIcon : item.icon}
                    size={20}
                    color={
                      active
                        ? visualMode === 'date'
                          ? mood.accent
                          : theme.primary
                        : theme.textSecondary
                    }
                  />
                  <Text
                    style={[
                      active ? typography.bodyStrong : typography.bodyMedium,
                      {
                        color: active ? theme.text : theme.textSecondary,
                        flex: 1,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          {/* Utility Links */}
          <View style={{ gap: 2 }}>
            {utilityItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Pressable
                  key={item.key}
                  onPress={() => router.push(item.href as never)}
                  accessibilityRole="link"
                  accessibilityState={{ selected: active }}
                  {...(Platform.OS === 'web' && active ? { 'aria-current': 'page' as const } : {})}
                  accessibilityLabel={item.label}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.navRow,
                    {
                      backgroundColor: active
                        ? theme.surfaceMuted
                        : hovered
                        ? theme.surfaceMuted
                        : 'transparent',
                      minHeight: 40,
                    },
                    { cursor: 'pointer' } as ViewStyle,
                  ]}
                >
                  <Ionicons
                    name={active ? item.activeIcon : item.icon}
                    size={18}
                    color={active ? theme.text : theme.textMuted}
                  />
                  <Text
                    style={[
                      typography.captionStrong,
                      { color: active ? theme.text : theme.textMuted, flex: 1 },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={toggleDemo}
              accessibilityRole="switch"
              accessibilityState={{ checked: demoEnabled }}
              accessibilityLabel="Toggle demo preview data"
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.navRow,
                {
                  backgroundColor: demoEnabled
                    ? theme.accentSoft
                    : hovered
                    ? theme.surfaceMuted
                    : 'transparent',
                  minHeight: 38,
                },
                { cursor: 'pointer' } as ViewStyle,
              ]}
            >
              <Ionicons
                name={demoEnabled ? 'eye' : 'eye-outline'}
                size={18}
                color={demoEnabled ? theme.primary : theme.textMuted}
              />
              <Text
                style={[
                  typography.captionStrong,
                  { color: demoEnabled ? theme.primary : theme.textMuted, flex: 1 },
                ]}
              >
                {demoEnabled ? 'Demo preview: ON' : 'Demo preview: OFF'}
              </Text>
            </Pressable>

            <Pressable
              onPress={toggleDark}
              accessibilityRole="switch"
              accessibilityState={{ checked: theme.mode === 'dark' }}
              accessibilityLabel="Toggle dark theme"
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.navRow,
                { backgroundColor: hovered ? theme.surfaceMuted : 'transparent', minHeight: 40 },
                { cursor: 'pointer' } as ViewStyle,
              ]}
            >
              <Ionicons
                name={theme.mode === 'dark' ? 'sunny-outline' : 'moon-outline'}
                size={18}
                color={theme.textMuted}
              />
              <Text style={[typography.captionStrong, { color: theme.textMuted, flex: 1 }]}>
                {theme.mode === 'dark' ? 'Light mode' : preference === 'dark' ? 'Light mode' : 'Dark mode'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Bottom User Profile / Sign-in Dock */}
        <View style={[styles.profileDock, { borderTopColor: theme.border }]}>
          {user ? (
            <Pressable
              onPress={() =>
                router.push(visualMode === 'date' ? '/(date)/profile' : '/(tabs)/profile')
              }
              accessibilityRole="button"
              accessibilityLabel="Open your profile"
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.profileCard,
                { backgroundColor: hovered ? theme.surfaceMuted : theme.background },
                { cursor: 'pointer' } as ViewStyle,
              ]}
            >
              <Avatar uri={profile?.avatar_url} name={profile?.full_name || user.email || 'O'} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]} numberOfLines={1}>
                  {profile?.full_name || 'Your Profile'}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
                  {activeCity} · {mood.label}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push('/(auth)/login')}
              accessibilityRole="button"
              accessibilityLabel="Sign in to OUTSY"
              style={[
                styles.signInBtn,
                { backgroundColor: theme.primary },
                { cursor: 'pointer' } as ViewStyle,
              ]}
            >
              <Ionicons name="log-in-outline" size={18} color={theme.primaryText} />
              <Text style={[typography.captionStrong, { color: theme.primaryText }]}>
                Sign in / Join
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Main Content Area */}
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 256,
    borderRightWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm + 2,
    gap: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.sm + 2,
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 42,
    borderRadius: radius.md,
    marginBottom: spacing.sm + 2,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minHeight: 39,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    position: 'relative',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 9,
    bottom: 9,
    width: 3.5,
    borderRadius: 2,
  },
  divider: {
    height: 1,
    marginVertical: spacing.sm,
    marginHorizontal: spacing.sm,
  },
  profileDock: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  signInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: radius.md,
  },
});
