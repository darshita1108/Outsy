import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../src/store/themeStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { computeInboxUnreadCounts } from '../../src/lib/messaging';
import { useShowDesktopSidebar } from '../../src/components/AppShell';
import { shadows } from '../../src/theme/tokens';

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const hideBottomBar = useShowDesktopSidebar();
  const interestedCount = useOutseeStore((s) => s.interestedPlanIds.length);
  const directConvs = useOutseeStore((s) => s.directConversations);
  const planGroupMeta = useOutseeStore((s) => s.planGroupMetaByPlan);
  const inboxBadge = computeInboxUnreadCounts(
    Object.values(directConvs),
    Object.values(planGroupMeta)
  ).badgeLabel;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: hideBottomBar
          ? { display: 'none' }
          : {
              backgroundColor: theme.surface,
              borderTopWidth: 1,
              borderTopColor: theme.border,
              height: 66 + Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 8),
              paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 8),
              paddingTop: 6,
              ...shadows.card,
            },
        tabBarItemStyle: {
          paddingVertical: 2,
          justifyContent: 'center',
        },
        tabBarLabelStyle: {
          fontFamily: 'Inter_600SemiBold',
          fontSize: 11,
          lineHeight: 15,
          paddingBottom: 2,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Discover',
          tabBarAccessibilityLabel: 'Discover plans',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="interested"
        options={{
          title: 'Interested',
          tabBarAccessibilityLabel: 'Interested saved plans',
          tabBarBadge: interestedCount > 0 ? interestedCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: theme.coral,
            color: '#FFFFFF',
            fontSize: 10,
            fontFamily: 'Inter_700Bold',
            minWidth: 18,
            height: 18,
            lineHeight: 18,
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'heart' : 'heart-outline'}
              size={22}
              color={focused ? '#E7795D' : String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="my-plans"
        options={{
          title: 'My Plans',
          tabBarAccessibilityLabel: 'My created and joined plans',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'calendar' : 'calendar-outline'}
              size={21}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Inbox',
          tabBarAccessibilityLabel: 'Messages and group chats',
          tabBarBadge: inboxBadge ?? undefined,
          tabBarBadgeStyle: {
            backgroundColor: theme.coral,
            color: '#FFFFFF',
            fontSize: 10,
            fontFamily: 'Inter_700Bold',
            minWidth: 18,
            height: 18,
            lineHeight: 18,
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
              size={21}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Your profile and settings',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={21}
              color={String(color)}
            />
          ),
        }}
      />
      {/* Create Plan & Expenses stay accessible from Discover, My Plans, and sidebar without adding a 6th tab */}
      <Tabs.Screen name="create" options={{ href: null }} />
      <Tabs.Screen name="expenses" options={{ href: null }} />
    </Tabs>
  );
}
