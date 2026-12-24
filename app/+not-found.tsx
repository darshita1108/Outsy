import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { EmptyState, Screen } from '../src/components/ui';
import { spacing } from '../src/theme/tokens';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen scroll maxWidth={480} contentContainerStyle={styles.outer}>
      <EmptyState
        icon="compass-outline"
        title="Page not found"
        message="This link may have expired or moved. Head back to Discover to explore live plans."
        actionLabel="Go to Discover"
        onAction={() => router.replace('/(tabs)/explore')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxl },
});
