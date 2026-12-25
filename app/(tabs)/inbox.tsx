import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDistanceToNow } from 'date-fns';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Screen,
} from '../../src/components/ui';
import { fetchMyConversations } from '../../src/services/groupBuilderService';
import { markAllNotificationsRead } from '../../src/services/notificationService';
import { computeInboxUnreadCounts } from '../../src/lib/messaging';
import { getPlanImageSource } from '../../src/lib/imageSource';
import { VoicePlayer } from '../../src/components/VoiceComponents';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { Alert } from '../../src/lib/alert';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore, type DirectConversationMeta } from '../../src/store/outseeStore';
import { DEMO_NOTIFICATIONS, DEMO_PLANS, type DemoPlan } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

type InboxSection = 'messages' | 'groups' | 'requests';
type FilterMode = 'all' | 'unread';

interface GroupListItem {
  planId: string;
  title: string;
  coverUri?: string | null;
  categorySlug?: string | null;
  categoryName?: string | null;
  memberCount: number;
  memberAvatars: string[];
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  muted: boolean;
  isCancelled: boolean;
  isEnded: boolean;
}

export default function InboxScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const outsee = useOutseeStore();

  const [section, setSection] = useState<InboxSection>('messages');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [dmMenuTarget, setDmMenuTarget] = useState<DirectConversationMeta | null>(null);
  const [groupMenuTarget, setGroupMenuTarget] = useState<GroupListItem | null>(null);

  const liveConvsQuery = useQuery({
    queryKey: ['my-conversations', user?.id],
    queryFn: () => fetchMyConversations(user!.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });

  // ── Section A: Canonical 1:1 Direct Messages (NEVER mixed with Plan Groups!) ──
  const allDirectList = useMemo(() => {
    const blocked = new Set(outsee.blockedHostIds);
    return Object.values(outsee.directConversations)
      .filter((c) => !c.archived && !blocked.has(c.otherUserId))
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }, [outsee.directConversations, outsee.blockedHostIds]);

  const filteredDirectList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDirectList.filter((c) => {
      if (filterMode === 'unread' && c.unreadCount <= 0) return false;
      if (q) {
        const hay = `${c.otherUserName} ${c.lastMessageText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allDirectList, filterMode, searchQuery]);

  // ── Section B: Canonical Plan Groups (1 group per plan; host + accepted ONLY!) ──
  const allGroupList = useMemo<GroupListItem[]>(() => {
    const meId = user?.id ?? 'me';
    const seenPlanIds = new Set<string>();
    const items: GroupListItem[] = [];

    const pushPlanGroup = (p: DemoPlan) => {
      if (seenPlanIds.has(p.id)) return;
      const meta = outsee.planGroupMetaByPlan[p.id];
      const isHost = Boolean(p.is_user_created || p.host_id === 'me' || (user && p.host_id === user.id));
      const isAccepted = outsee.joinRequests[p.id]?.status === 'accepted';
      const isRevoked = Boolean(meta?.revokedUserIds?.includes(meId));
      // Strict rule: Pending / Interested / Declined / Removed users NEVER see the group!
      if (!isHost && (!isAccepted || isRevoked)) return;

      seenPlanIds.add(p.id);
      const msgs = outsee.groupChatsByPlan[p.id] ?? [];
      const last = msgs[msgs.length - 1];
      const isCancelled = p.status === 'cancelled' || p.display_status === 'cancelled';
      const isEnded = !isCancelled && (p.status === 'completed' || new Date(p.starts_at).getTime() < Date.now() - 4 * 3600 * 1000);
      items.push({
        planId: p.id,
        title: p.title,
        coverUri: p.cover_image_url,
        categorySlug: p.category_slug,
        categoryName: p.category_name,
        memberCount: Math.max(1, p.current_participants),
        memberAvatars: p.participants_preview.slice(0, 3).map((m) => m.avatar_url).filter(Boolean),
        lastMessage: last
          ? last.isSystem
            ? last.text
            : `${last.senderName.split(/\s+/)[0]}: ${last.text}`
          : 'Your plan group is ready!',
        lastMessageAt: last?.createdAt ?? p.created_at,
        unreadCount: meta?.unreadCount ?? 0,
        muted: Boolean(meta?.muted),
        isCancelled,
        isEnded,
      });
    };

    outsee.createdPlans.forEach(pushPlanGroup);
    if (demoEnabled) {
      DEMO_PLANS.forEach(pushPlanGroup);
    } else {
      (liveConvsQuery.data ?? []).forEach((c: any) => {
        if (seenPlanIds.has(c.plan_id)) return;
        seenPlanIds.add(c.plan_id);
        items.push({
          planId: c.plan_id,
          title: c.title,
          memberCount: c.member_count ?? 1,
          memberAvatars: [],
          lastMessage: c.lastMessage?.body || 'Group chat ready',
          lastMessageAt: c.updated_at || new Date().toISOString(),
          unreadCount: c.hasUnread ? 1 : 0,
          muted: false,
          isCancelled: false,
          isEnded: false,
        });
      });
    }

    return items.sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  }, [
    user,
    demoEnabled,
    outsee.createdPlans,
    outsee.joinRequests,
    outsee.planGroupMetaByPlan,
    outsee.groupChatsByPlan,
    liveConvsQuery.data,
  ]);

  const filteredGroupList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allGroupList.filter((g) => {
      if (filterMode === 'unread' && g.unreadCount <= 0) return false;
      if (q) {
        const hay = `${g.title} ${g.lastMessage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allGroupList, filterMode, searchQuery]);

  const unreadCounts = useMemo(
    () => computeInboxUnreadCounts(allDirectList, allGroupList),
    [allDirectList, allGroupList]
  );

  // ── Section C: Social Join Requests (Received + Sent, with Voice Note playback!) ──
  const planById = useMemo(() => {
    const map = new Map<string, DemoPlan>();
    DEMO_PLANS.forEach((p) => map.set(p.id, p));
    outsee.createdPlans.forEach((p) => map.set(p.id, p));
    return map;
  }, [outsee.createdPlans]);

  const incomingRequestsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.entries(outsee.hostIncomingRequests)
      .flatMap(([planId, reqs]) =>
        reqs.map((req) => ({ ...req, planId, plan: planById.get(planId) ?? null }))
      )
      .filter((r) => {
        if (filterMode === 'unread' && r.status !== 'pending') return false;
        if (q) {
          const hay = `${r.requesterName} ${r.message ?? ''} ${r.plan?.title ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [outsee.hostIncomingRequests, planById, searchQuery, filterMode]);

  const sentRequestsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(outsee.joinRequests)
      .map((req) => ({ ...req, plan: planById.get(req.planId) ?? null }))
      .filter((r) => {
        if (filterMode === 'unread' && r.status !== 'pending') return false;
        if (q) {
          const hay = `${r.message ?? ''} ${r.plan?.title ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [outsee.joinRequests, planById, searchQuery, filterMode]);

  const pendingRequestsCount = useMemo(
    () =>
      Object.values(outsee.hostIncomingRequests)
        .flat()
        .filter((r) => r.status === 'pending').length +
      Object.values(outsee.joinRequests).filter((r) => r.status === 'pending').length,
    [outsee.hostIncomingRequests, outsee.joinRequests]
  );

  const notifications = useMemo(
    () =>
      demoEnabled
        ? [...outsee.planNotifications, ...(DEMO_NOTIFICATIONS as any[])]
        : outsee.planNotifications,
    [demoEnabled, outsee.planNotifications]
  );
  const unreadAlerts = notifications.filter((n) => !n.is_read).length;

  if (!user && !demoEnabled) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="Your OUTSY Inbox"
          message="Connect 1:1 with people and coordinate automatically inside your plan groups."
          actionLabel="Log In"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll maxWidth={760} contentContainerStyle={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>Inbox</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Direct messages &amp; plan group chats
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => setShowAlertsModal(true)}
            accessibilityRole="button"
            accessibilityLabel="Alerts and notifications"
            style={[styles.iconCircle, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="notifications-outline" size={19} color={theme.text} />
            {unreadAlerts > 0 ? (
              <View style={styles.miniDot}>
                <Text style={styles.miniDotText}>{unreadAlerts > 9 ? '9+' : unreadAlerts}</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => router.push('/messages/new' as never)}
            accessibilityRole="button"
            accessibilityLabel="New direct message"
            style={[styles.composeBtn, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="create-outline" size={18} color={theme.primaryText} />
            <Text style={[styles.composeText, { color: theme.primaryText }]}>New</Text>
          </Pressable>
        </View>
      </View>

      {/* Three Clear Primary Tabs: Messages · Plan Groups · Requests (separate counts!) */}
      <View style={[styles.tabBar, { backgroundColor: theme.surfaceMuted }]}>
        {([
          { key: 'messages', label: 'Messages', unread: unreadCounts.directUnread },
          { key: 'groups', label: 'Groups', unread: unreadCounts.groupUnread },
          { key: 'requests', label: 'Requests', unread: pendingRequestsCount },
        ] as const).map((t) => {
          const active = section === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setSection(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.tabBtn,
                active && [{ backgroundColor: theme.surface }, shadows.card],
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? theme.text : theme.textMuted },
                ]}
              >
                {t.label}
              </Text>
              {t.unread > 0 ? (
                <View style={[styles.unreadPill, { backgroundColor: theme.coral }]}>
                  <Text style={styles.unreadPillText}>{t.unread > 9 ? '9+' : t.unread}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {/* Search + All / Unread filter */}
      <View style={styles.searchRow}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={17} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={
              section === 'messages' ? 'Search people or messages...' : 'Search plan groups...'
            }
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <Chip
          label="All"
          selected={filterMode === 'all'}
          onPress={() => setFilterMode('all')}
        />
        <Chip
          label="Unread"
          selected={filterMode === 'unread'}
          onPress={() => setFilterMode('unread')}
        />
      </View>

      {/* ── SECTION A: DIRECT MESSAGES ────────────────────────────────────────── */}
      {section === 'messages' ? (
        filteredDirectList.length === 0 ? (
          searchQuery || filterMode === 'unread' ? (
            <EmptyState
              icon="search-outline"
              title="No conversations found."
              message="Try clearing your search or switching back to All messages."
              actionLabel="Clear search"
              onAction={() => {
                setSearchQuery('');
                setFilterMode('all');
              }}
            />
          ) : (
            <EmptyState
              icon="chatbubble-outline"
              title="No conversations yet"
              message="Found someone interesting? Start a conversation."
              actionLabel="Explore People"
              onAction={() => router.push('/people' as never)}
            />
          )
        ) : (
          <View style={{ gap: spacing.xs + 2 }}>
            {filteredDirectList.map((conv) => (
              <Pressable
                key={conv.id}
                onPress={() => {
                  outsee.markDirectRead(conv.id);
                  router.push(`/messages/${conv.id}` as never);
                }}
                onLongPress={() => setDmMenuTarget(conv)}
                style={({ pressed }) => [
                  styles.convRow,
                  {
                    backgroundColor: conv.unreadCount > 0 ? theme.surface : theme.surface,
                    borderColor: conv.unreadCount > 0 ? theme.text : theme.border,
                    opacity: pressed ? 0.92 : 1,
                  },
                  shadows.card,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
                <Avatar uri={conv.otherUserAvatar} name={conv.otherUserName} size={50} />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                      <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                        {conv.otherUserName}
                      </Text>
                      {conv.otherUserVerified ? (
                        <Ionicons name="checkmark-circle" size={14} color={theme.success} />
                      ) : null}
                      {conv.muted ? (
                        <Ionicons name="notifications-off-outline" size={13} color={theme.textMuted} />
                      ) : null}
                    </View>
                    <Text style={[typography.micro, { color: theme.textMuted }]}>
                      {formatDistanceToNow(new Date(conv.lastMessageAt), { addSuffix: true })}
                    </Text>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: conv.unreadCount > 0 ? theme.text : theme.textMuted,
                          fontFamily: conv.unreadCount > 0 ? fontFamilies.bodySemi : fontFamilies.body,
                          flex: 1,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {conv.lastMessageText || 'Say hello!'}
                    </Text>
                    {conv.unreadCount > 0 ? (
                      <View style={[styles.unreadPill, { backgroundColor: theme.coral }]}>
                        <Text style={styles.unreadPillText}>
                          {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    setDmMenuTarget(conv);
                  }}
                  hitSlop={10}
                  accessibilityLabel="Conversation options"
                >
                  <Ionicons name="ellipsis-horizontal" size={18} color={theme.textMuted} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )
      ) : null}

      {/* ── SECTION B: PLAN GROUPS (1 group per plan!) ────────────────────────── */}
      {section === 'groups' ? (
        filteredGroupList.length === 0 ? (
          searchQuery || filterMode === 'unread' ? (
            <EmptyState
              icon="search-outline"
              title="No conversations found."
              message="Try clearing your search or switching back to All groups."
              actionLabel="Clear search"
              onAction={() => {
                setSearchQuery('');
                setFilterMode('all');
              }}
            />
          ) : (
            <EmptyState
              icon="people-outline"
              title="Your plan groups will appear here"
              message="Once a host accepts your request to join a plan, you'll automatically be added to its group."
              actionLabel="Discover Plans"
              onAction={() => router.push('/(tabs)/explore')}
            />
          )
        ) : (
          <View style={{ gap: spacing.xs + 2 }}>
            {filteredGroupList.map((group) => (
              <Pressable
                key={group.planId}
                onPress={() => {
                  outsee.markGroupRead(group.planId);
                  router.push(`/plans/${group.planId}/chat` as never);
                }}
                onLongPress={() => setGroupMenuTarget(group)}
                style={({ pressed }) => [
                  styles.convRow,
                  {
                    backgroundColor: theme.surface,
                    borderColor: group.unreadCount > 0 ? theme.text : theme.border,
                    opacity: pressed ? 0.92 : 1,
                  },
                  shadows.card,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
                <Image
                  source={getPlanImageSource({
                    cover_image_url: group.coverUri,
                    category_slug: group.categorySlug,
                    category_name: group.categoryName,
                    title: group.title,
                  })}
                  style={styles.groupCover}
                  resizeMode="cover"
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                        {group.title}
                      </Text>
                      {group.isCancelled ? <Badge label="Cancelled" tone="error" /> : null}
                      {group.isEnded ? <Badge label="Ended" tone="neutral" /> : null}
                      {group.muted ? (
                        <Ionicons name="notifications-off-outline" size={13} color={theme.textMuted} />
                      ) : null}
                    </View>
                    <Text style={[typography.micro, { color: theme.textMuted }]}>
                      {formatDistanceToNow(new Date(group.lastMessageAt), { addSuffix: true })}
                    </Text>
                  </View>
                  <Text style={[typography.micro, { color: theme.textSecondary }]}>
                    {group.memberCount} member{group.memberCount === 1 ? '' : 's'}
                  </Text>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: group.unreadCount > 0 ? theme.text : theme.textMuted,
                          flex: 1,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {group.lastMessage}
                    </Text>
                    {group.unreadCount > 0 ? (
                      <View style={[styles.unreadPill, { backgroundColor: theme.coral }]}>
                        <Text style={styles.unreadPillText}>
                          {group.unreadCount > 9 ? '9+' : group.unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    setGroupMenuTarget(group);
                  }}
                  hitSlop={10}
                  accessibilityLabel="Group options"
                >
                  <Ionicons name="ellipsis-horizontal" size={18} color={theme.textMuted} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )
      ) : null}

      {/* ── SECTION C: SOCIAL JOIN REQUESTS (Received + Sent + Voice playback!) ── */}
      {section === 'requests' ? (
        incomingRequestsList.length === 0 && sentRequestsList.length === 0 ? (
          <EmptyState
            icon="paper-plane-outline"
            title="No join requests yet"
            message="Requests you send to join Social plans and incoming requests for your hosted plans both appear here."
            actionLabel="Discover Plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {incomingRequestsList.length > 0 ? (
              <View style={{ gap: spacing.xs + 2 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  RECEIVED REQUESTS ({incomingRequestsList.length})
                </Text>
                {incomingRequestsList.map((req) => (
                  <Card key={req.id} style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Avatar uri={req.requesterAvatar} name={req.requesterName} size={44} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[typography.bodyStrong, { color: theme.text }]}>
                          {req.requesterName}
                        </Text>
                        <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
                          {`Requested to join "${req.plan?.title ?? 'your plan'}"`}
                        </Text>
                      </View>
                      <Badge
                        label={req.status}
                        tone={
                          req.status === 'accepted'
                            ? 'success'
                            : req.status === 'declined'
                            ? 'error'
                            : 'warning'
                        }
                      />
                    </View>
                    {req.message ? (
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>
                        &ldquo;{req.message}&rdquo;
                      </Text>
                    ) : null}
                    {(req as any).voiceUri ? (
                      <VoicePlayer
                        localUri={(req as any).voiceUri}
                        durationMs={(req as any).voiceDurationMs ?? 0}
                        label="Voice intro"
                      />
                    ) : null}
                    {req.status === 'pending' ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button
                          title="Accept"
                          size="sm"
                          onPress={() => {
                            const res = outsee.acceptIncomingRequest(req.planId, req.id);
                            if (!res.ok) Alert.alert('Cannot accept', res.error);
                          }}
                        />
                        <Button
                          title="Decline"
                          size="sm"
                          variant="outline"
                          onPress={() => outsee.declineIncomingRequest(req.planId, req.id)}
                        />
                        <Button
                          title="Manage Plan"
                          size="sm"
                          variant="ghost"
                          onPress={() => router.push(`/plans/${req.planId}/manage` as never)}
                        />
                      </View>
                    ) : null}
                  </Card>
                ))}
              </View>
            ) : null}

            {sentRequestsList.length > 0 ? (
              <View style={{ gap: spacing.xs + 2 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  SENT REQUESTS ({sentRequestsList.length})
                </Text>
                {sentRequestsList.map((req) => (
                  <Card
                    key={req.id}
                    style={{ gap: spacing.sm }}
                    onPress={() => router.push(`/plans/${req.planId}` as never)}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                        {req.plan?.title ?? 'Social plan'}
                      </Text>
                      <Badge
                        label={req.status}
                        tone={
                          req.status === 'accepted'
                            ? 'success'
                            : req.status === 'declined' || req.status === 'withdrawn'
                            ? 'error'
                            : 'warning'
                        }
                      />
                    </View>
                    {req.message ? (
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>
                        &ldquo;{req.message}&rdquo;
                      </Text>
                    ) : null}
                    {req.voiceUri ? (
                      <VoicePlayer
                        localUri={req.voiceUri}
                        durationMs={req.voiceDurationMs ?? 0}
                        label="Your voice note"
                      />
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>
                        {`Sent ${formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}`}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {req.status === 'pending' ? (
                          <Button
                            title="Withdraw"
                            size="sm"
                            variant="outline"
                            onPress={() => outsee.withdrawJoinRequestLocal(req.planId)}
                          />
                        ) : null}
                        {req.status === 'accepted' ? (
                          <Button
                            title="Open Group"
                            size="sm"
                            onPress={() => router.push(`/plans/${req.planId}/chat` as never)}
                          />
                        ) : null}
                      </View>
                    </View>
                  </Card>
                ))}
              </View>
            ) : null}
          </View>
        )
      ) : null}

      {/* Direct Conversation Quick Actions Modal */}
      <Modal
        visible={Boolean(dmMenuTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDmMenuTarget(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setDmMenuTarget(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.actionSheet, { backgroundColor: theme.surface }]}
          >
            <Text style={[typography.h2, { color: theme.text }]}>
              {dmMenuTarget?.otherUserName}
            </Text>
            <SheetAction
              icon="person-outline"
              label="View Profile"
              onPress={() => {
                const uid = dmMenuTarget?.otherUserId;
                setDmMenuTarget(null);
                if (uid) router.push(`/profile/${uid}` as never);
              }}
            />
            <SheetAction
              icon={dmMenuTarget?.muted ? 'notifications-outline' : 'notifications-off-outline'}
              label={dmMenuTarget?.muted ? 'Unmute conversation' : 'Mute conversation'}
              onPress={() => {
                if (dmMenuTarget) outsee.toggleDirectMute(dmMenuTarget.id);
                setDmMenuTarget(null);
              }}
            />
            <SheetAction
              icon="archive-outline"
              label="Archive conversation"
              onPress={() => {
                if (dmMenuTarget) outsee.toggleDirectArchive(dmMenuTarget.id);
                setDmMenuTarget(null);
              }}
            />
            <SheetAction
              icon="trash-outline"
              label="Clear chat for me"
              destructive
              onPress={() => {
                const id = dmMenuTarget?.id;
                setDmMenuTarget(null);
                if (!id) return;
                Alert.alert('Clear chat?', 'This clears your local chat history only.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear', style: 'destructive', onPress: () => outsee.clearDirectChat(id) },
                ]);
              }}
            />
            <SheetAction
              icon="ban-outline"
              label="Block user"
              destructive
              onPress={() => {
                const uid = dmMenuTarget?.otherUserId;
                setDmMenuTarget(null);
                if (!uid) return;
                Alert.alert('Block user?', 'They will no longer be able to message you.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Block', style: 'destructive', onPress: () => outsee.blockHostLocal(uid) },
                ]);
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Plan Group Quick Actions Modal */}
      <Modal
        visible={Boolean(groupMenuTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setGroupMenuTarget(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setGroupMenuTarget(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.actionSheet, { backgroundColor: theme.surface }]}
          >
            <Text style={[typography.h2, { color: theme.text }]}>{groupMenuTarget?.title}</Text>
            <SheetAction
              icon="calendar-outline"
              label="View Plan Details"
              onPress={() => {
                const pid = groupMenuTarget?.planId;
                setGroupMenuTarget(null);
                if (pid) router.push(`/plans/${pid}` as never);
              }}
            />
            <SheetAction
              icon="chatbubbles-outline"
              label="Open Group Chat"
              onPress={() => {
                const pid = groupMenuTarget?.planId;
                setGroupMenuTarget(null);
                if (pid) router.push(`/plans/${pid}/chat` as never);
              }}
            />
            <SheetAction
              icon={groupMenuTarget?.muted ? 'notifications-outline' : 'notifications-off-outline'}
              label={groupMenuTarget?.muted ? 'Unmute group' : 'Mute group'}
              onPress={() => {
                if (groupMenuTarget) outsee.toggleGroupMute(groupMenuTarget.planId);
                setGroupMenuTarget(null);
              }}
            />
            <SheetAction
              icon="flag-outline"
              label="Report group"
              destructive
              onPress={() => {
                setGroupMenuTarget(null);
                Alert.alert('Reported', 'Our safety team will review this group.');
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Alerts / Notifications Modal */}
      <Modal
        visible={showAlertsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAlertsModal(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setShowAlertsModal(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.actionSheet, { backgroundColor: theme.surface, maxHeight: '80%' }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h1, { color: theme.text }]}>Alerts</Text>
              <Button
                title="Mark all read"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  outsee.markAllPlanNotifsRead();
                  if (user && !demoEnabled && isSupabaseConfigured) {
                    await markAllNotificationsRead(user.id).catch(() => {});
                    queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
                  }
                }}
              />
            </View>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: spacing.sm }}>
              {notifications.length === 0 ? (
                <Text style={[typography.caption, { color: theme.textMuted }]}>All caught up.</Text>
              ) : (
                notifications.map((n) => (
                  <Card
                    key={n.id}
                    style={{ gap: 3, borderColor: n.is_read ? theme.border : theme.text }}
                    onPress={() => {
                      setShowAlertsModal(false);
                      if (n.planId) router.push(`/plans/${n.planId}` as never);
                    }}
                  >
                    <Text style={[typography.bodyStrong, { color: theme.text }]}>{n.title}</Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>{n.body}</Text>
                  </Card>
                ))
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function SheetAction({
  icon,
  label,
  destructive,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.sheetRow, { borderTopColor: theme.border }]}>
      <Ionicons name={icon} size={19} color={destructive ? theme.error : theme.text} />
      <Text style={[typography.bodyStrong, { color: destructive ? theme.error : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 108 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  miniDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#E7795D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  miniDotText: { color: '#FFFFFF', fontSize: 10, fontFamily: fontFamilies.bodyBold },
  composeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  composeText: { fontFamily: fontFamilies.bodySemi, fontSize: 13.5 },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.full,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.full,
  },
  tabLabel: { fontFamily: fontFamilies.headingSemi, fontSize: 14 },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: { color: '#FFFFFF', fontSize: 11, fontFamily: fontFamilies.bodyBold },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    minHeight: 42,
  },
  searchInput: { flex: 1, ...typography.body, paddingVertical: 6 },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  groupCover: { width: 52, height: 52, borderRadius: radius.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  actionSheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xs,
    ...shadows.elevated,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
});
