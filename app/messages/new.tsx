import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, EmptyState, Screen } from '../../src/components/ui';
import { DEMO_PEOPLE } from '../../src/data/demoData';
import { Alert } from '../../src/lib/alert';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function NewMessageScreen() {
  const router = useRouter();
  const theme = useTheme();
  const outsee = useOutseeStore();
  const [query, setQuery] = useState('');

  const users = useMemo(() => {
    const blocked = new Set(outsee.blockedHostIds);
    const q = query.trim().toLowerCase();
    return DEMO_PEOPLE.filter((p) => {
      if (blocked.has(p.id)) return false;
      if (!q) return true;
      return `${p.full_name} ${p.city ?? ''} ${(p.interests ?? []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [outsee.blockedHostIds, query]);

  const handleStart = (person: (typeof DEMO_PEOPLE)[number]) => {
    const res = outsee.openOrCreateDirectConversation({
      id: person.id,
      name: person.full_name,
      avatar: person.avatar_url,
      city: person.city,
      verified: person.identity_verified,
    });
    if (!res.ok) {
      Alert.alert('Cannot message', res.error);
      return;
    }
    router.replace(`/messages/${res.conversationId}` as never);
  };

  return (
    <Screen scroll maxWidth={680} contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/inbox'))}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>New Message</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Start a private 1:1 conversation — never sends a join request.
          </Text>
        </View>
      </View>

      <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Ionicons name="search-outline" size={18} color={theme.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name, city, or interest..."
          placeholderTextColor={theme.textMuted}
          autoFocus
          style={[styles.searchInput, { color: theme.text }]}
        />
      </View>

      {users.length === 0 ? (
        <EmptyState
          icon="person-outline"
          title="No matching people"
          message="Try another name or interest."
          actionLabel="Clear search"
          onAction={() => setQuery('')}
        />
      ) : (
        <View style={{ gap: spacing.xs + 2 }}>
          <Text style={[typography.micro, { color: theme.textMuted }]}>SUGGESTED PEOPLE</Text>
          {users.map((person) => (
            <Pressable
              key={person.id}
              onPress={() => handleStart(person)}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.92 : 1 },
                shadows.card,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Avatar uri={person.avatar_url} name={person.full_name} size={46} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text style={[typography.bodyStrong, { color: theme.text }]}>
                    {person.full_name}
                  </Text>
                  {person.identity_verified ? (
                    <Ionicons name="checkmark-circle" size={14} color="#2E6A47" />
                  ) : null}
                </View>
                <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                  {person.city || 'Pune'} · {(person.interests ?? []).slice(0, 2).join(', ')}
                </Text>
              </View>
              <Ionicons name="chatbubble-outline" size={19} color={theme.textSecondary} />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 60 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  searchInput: { flex: 1, ...typography.body, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
