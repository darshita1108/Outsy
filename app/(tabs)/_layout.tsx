import React from 'react';
import { Platform, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/store/themeStore';
import { useShowDesktopSidebar } from '../../src/components/AppShell';
import { shadows } from '../../src/theme/tokens';

export default function TabsLayout() {
  const theme = useTheme();
  const hideBottomBar = useShowDesktopSidebar();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: theme.mode === 'dark' ? '#090C0B' : '#FFFFFF',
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
        tabBarItemStyle: {
          paddingVertical: 0,
          justifyContent: 'center',
          minHeight: 50,
          borderRadius: 26,
        },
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
        name="explore"
        options={{
          title: 'Explore',
          tabBarAccessibilityLabel: 'Explore plans, events and people',
          tabBarActiveTintColor: theme.text,
          tabBarIcon: ({ color, focused }) => (
            <View
              style={
                focused
                  ? {
                      width: 44,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: theme.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }
                  : { height: 30, justifyContent: 'center' }
              }
            >
              <Ionicons
                name={focused ? 'compass' : 'compass-outline'}
                size={20}
                color={focused ? theme.primaryText : String(color)}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="my-plans"
        options={{
          title: 'My Plans',
          tabBarAccessibilityLabel: 'My created, joined and saved plans',
          tabBarActiveTintColor: theme.text,
          tabBarIcon: ({ color, focused }) => (
            <View
              style={
                focused
                  ? {
                      width: 44,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: theme.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }
                  : { height: 30, justifyContent: 'center' }
              }
            >
              <Ionicons
                name={focused ? 'calendar' : 'calendar-outline'}
                size={19}
                color={focused ? theme.primaryText : String(color)}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: 'Create',
          tabBarAccessibilityLabel: 'Create a new plan',
          tabBarActiveTintColor: theme.text,
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                width: 46,
                height: 30,
                borderRadius: 15,
                backgroundColor: focused ? theme.primary : theme.surfaceMuted,
                borderWidth: focused ? 0 : 1,
                borderColor: theme.borderStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name="add"
                size={21}
                color={focused ? theme.primaryText : theme.text}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Chats',
          tabBarAccessibilityLabel: 'Group chats and messages',
          tabBarActiveTintColor: theme.text,
          tabBarIcon: ({ color, focused }) => (
            <View
              style={
                focused
                  ? {
                      width: 44,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: theme.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }
                  : { height: 30, justifyContent: 'center' }
              }
            >
              <Ionicons
                name={focused ? 'chatbubbles' : 'chatbubbles-outline'}
                size={19}
                color={focused ? theme.primaryText : String(color)}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Your profile and settings',
          tabBarActiveTintColor: theme.text,
          tabBarIcon: ({ color, focused }) => (
            <View
              style={
                focused
                  ? {
                      width: 44,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: theme.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }
                  : { height: 30, justifyContent: 'center' }
              }
            >
              <Ionicons
                name={focused ? 'person' : 'person-outline'}
                size={19}
                color={focused ? theme.primaryText : String(color)}
              />
            </View>
          ),
        }}
      />
      {/* Expenses remains accessible via Left Navbar, Profile & Plan Details */}
      <Tabs.Screen name="expenses" options={{ href: null }} />
    </Tabs>
  );
}
