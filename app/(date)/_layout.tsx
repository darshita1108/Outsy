import React from 'react';
import { Platform, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/store/themeStore';
import { useShowDesktopSidebar } from '../../src/components/AppShell';
import { MODE_ACCENTS } from '../../src/store/modeStore';
import { shadows } from '../../src/theme/tokens';

export default function DateTabsLayout() {
  const theme = useTheme();
  const hideBottomBar = useShowDesktopSidebar();
  const dateAccent = MODE_ACCENTS.date.badgeBg;

  const pill = (focused: boolean, icon: keyof typeof Ionicons.glyphMap, outline: keyof typeof Ionicons.glyphMap, color: string) => (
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
      <Ionicons name={focused ? icon : outline} size={19} color={focused ? '#160B10' : color} />
    </View>
  );

  return (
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
      }}
    >
      <Tabs.Screen
        name="discover"
        options={{
          title: 'Discover',
          tabBarAccessibilityLabel: 'Discover Date profiles',
          tabBarIcon: ({ color, focused }) => pill(focused, 'flame', 'flame-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="likes"
        options={{
          title: 'Likes',
          tabBarAccessibilityLabel: 'People who liked you',
          tabBarIcon: ({ color, focused }) => pill(focused, 'heart', 'heart-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Dates',
          tabBarAccessibilityLabel: 'Your dates and matches',
          tabBarIcon: ({ color, focused }) => pill(focused, 'sparkles', 'sparkles-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: 'Chats',
          tabBarAccessibilityLabel: 'Date conversations',
          tabBarIcon: ({ color, focused }) => pill(focused, 'chatbubble-ellipses', 'chatbubble-ellipses-outline', String(color)),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Your Date profile',
          tabBarIcon: ({ color, focused }) => pill(focused, 'person', 'person-outline', String(color)),
        }}
      />
    </Tabs>
  );
}
