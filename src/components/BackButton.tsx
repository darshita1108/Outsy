import React from 'react';
import { Platform, Pressable, Text, useWindowDimensions, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../theme/tokens';

/**
 * Header back button that always works: goes back when there is history,
 * otherwise (deep link / page refresh / after replace) falls back cleanly.
 * Shows a crisp labeled "Back" affordance on wide web viewports.
 */
export function BackButton({
  tintColor,
  fallback = '/(tabs)/explore',
  label = 'Back',
}: {
  tintColor?: string;
  fallback?: string;
  label?: string;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const showLabel = Platform.OS === 'web' && width >= 640;

  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 40,
          minWidth: 40,
          paddingHorizontal: 10,
          paddingVertical: 6,
          marginLeft: 6,
          borderRadius: 10,
          opacity: pressed ? 0.65 : 1,
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      <Ionicons name="arrow-back" size={20} color={tintColor} />
      {showLabel ? (
        <Text style={[typography.captionStrong, { color: tintColor }]}>{label}</Text>
      ) : null}
    </Pressable>
  );
}
