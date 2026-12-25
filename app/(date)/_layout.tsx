import React from 'react';
import { Platform, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/store/themeStore';
import { useShowDesktopSidebar } from '../../src/components/AppShell';
import { DateModeWelcomeOverlay } from '../../src/components/DateModeWelcomeOverlay';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { MODE_ACCENTS } from '../../src/store/modeStore';
import { shadows } from '../../src/theme/tokens';

export default function DateTabsLayout() {
  const theme = useTheme();
  const hideBottomBar = useShowDesktopSidebar();
  const dateAccent = MODE_ACCENTS.date.badgeBg;
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';

  const pendingIncomingCount = useDateStore(
    (s) =>
      Object.values(s.interests).filter(
        (i) => i.creatorId === userId && i.status === 'pending'
      ).length
  );
  const unreadChatCount = useDateStore((s) =>
    Object.values(s.conversations).reduce((acc, c) => acc + (c.unreadBy[userId] ?? 0), 0)
  );
  const welcomeVisible = useDateStore((s) => s.welcomeOverlayVisible);
  const setWelcomeVisible = useDateStore((s) => s.setWelcomeOverlayVisible);

  const pill = (
    focused: boolean,
    icon: keyof typeof Ionicons.glyphMap,
    outline: keyof typeof Ionicons.glyphMap,
    color: string
  ) => (
    <View
      style={
        focused
          ? {
              width: 44,
              height: 30,
              borderRadius: 15,
              backgroundColor: dateAccent,
              alignItems: 'center',
              justifyContent: 'center',
            }
          : { height: 30, justifyContent: 'center' }
      }
    >
      <Ionicons name={focused ? icon : outline} size={19} color={focused ? '#242120' : color} />
    </View>
  );

  return (
    <>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: hideBottomBar
          ? { display: 'none' }
          : {
              position: 'absolute',
              left: 14,
              right: 14,
              bottom: Platform.OS === 'ios' ? 22 : 14,
              height: 68,
              borderRadius: 34,
              backgroundColor: theme.glass,
              borderTopWidth: 1,
              borderWidth: 1,
              borderColor: theme.glassBorder,
              borderTopColor: theme.glassBorder,
              paddingHorizontal: 8,
              paddingVertical: 6,
              ...shadows.elevated,
            },
        tabBarItemStyle: { paddingVertical: 0, justifyContent: 'center', minHeight: 50 },
        tabBarIconStyle: { marginBottom: 0 },
        tabBarLabelStyle: {
          fontFamily: 'Inter_600SemiBold',
          fontSize: 10.5,
          lineHeight: 13,
          marginTop: 2,
        },
        tabBarBadgeStyle: {
          backgroundColor: theme.coral,
          color: '#FAF6F1',
          fontFamily: 'Inter_700Bold',
          fontSize: 10,
        },
      }}
    >
      <Tabs.Screen
        name="discover"
        options={{
          title: 'Discover',
          tabBarAccessibilityLabel: 'Discover Date plans',
          tabBarIcon: ({ color, focused }) => pill(focused, 'compass', 'compass-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="likes"
        options={{
          title: 'Interested',
          tabBarAccessibilityLabel: 'Saved Date plans and interests',
          tabBarBadge: pendingIncomingCount > 0 ? (pendingIncomingCount > 9 ? '9+' : pendingIncomingCount) : undefined,
          tabBarIcon: ({ color, focused }) => pill(focused, 'heart', 'heart-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'My Plans',
          tabBarAccessibilityLabel: 'Your Date plans and confirmations',
          tabBarIcon: ({ color, focused }) => pill(focused, 'calendar', 'calendar-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: 'Inbox',
          tabBarAccessibilityLabel: 'Private Date conversations',
          tabBarBadge: unreadChatCount > 0 ? (unreadChatCount > 9 ? '9+' : unreadChatCount) : undefined,
          tabBarIcon: ({ color, focused }) =>
            pill(focused, 'chatbubble-ellipses', 'chatbubble-ellipses-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Your Date profile & preferences',
          tabBarIcon: ({ color, focused }) => pill(focused, 'person', 'person-outline', String(color)),
        }}
      />
    </Tabs>
    <DateModeWelcomeOverlay
      visible={welcomeVisible}
      onDone={() => setWelcomeVisible(false)}
    />
    </>
  );
}
