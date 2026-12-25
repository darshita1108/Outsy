// Canonical pure helpers for OUTSY Inbox, Direct Messaging, and Plan Group Chats.
// Zero React Native dependencies so every invariant is directly unit-tested.

export function makeDirectPairKey(userA: string, userB: string): string {
  const a = userA.trim();
  const b = userB.trim();
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

export function canAccessPlanGroup(input: {
  isHost: boolean;
  isAcceptedParticipant: boolean;
  isRemoved?: boolean;
}): boolean {
  if (input.isHost) return true;
  if (input.isRemoved) return false;
  return input.isAcceptedParticipant;
}

export function computeInboxUnreadCounts(
  directConvs: Array<{ unreadCount: number; archived?: boolean; muted?: boolean }>,
  groupConvs: Array<{ unreadCount: number; archived?: boolean; muted?: boolean }>
): { directUnread: number; groupUnread: number; totalUnread: number; badgeLabel: string | null } {
  const directUnread = directConvs
    .filter((c) => !c.archived)
    .reduce((sum, c) => sum + Math.max(0, c.unreadCount || 0), 0);
  const groupUnread = groupConvs
    .filter((c) => !c.archived)
    .reduce((sum, c) => sum + Math.max(0, c.unreadCount || 0), 0);
  const totalUnread = directUnread + groupUnread;
  const badgeLabel = totalUnread <= 0 ? null : totalUnread > 9 ? '9+' : String(totalUnread);
  return { directUnread, groupUnread, totalUnread, badgeLabel };
}

export function dedupeMessagesById<T extends { id: string }>(messages: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const m of messages) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

export interface TimelineEntry<T> {
  kind: 'date' | 'message';
  key: string;
  dateLabel?: string;
  message?: T;
  showSenderHeader?: boolean;
  showAvatar?: boolean;
  isLastInGroup?: boolean;
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatDateSeparator(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (sameLocalDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameLocalDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function groupMessagesWithDateSeparators<
  T extends { id: string; senderId: string; createdAt: string; isSystem?: boolean }
>(messages: T[], now: Date = new Date()): TimelineEntry<T>[] {
  const sorted = [...dedupeMessagesById(messages)].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const entries: TimelineEntry<T>[] = [];
  let prevDayKey = '';

  for (let i = 0; i < sorted.length; i++) {
    const msg = sorted[i];
    const dt = new Date(msg.createdAt);
    const dayKey = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;

    if (dayKey !== prevDayKey) {
      entries.push({
        kind: 'date',
        key: `date-${dayKey}`,
        dateLabel: formatDateSeparator(msg.createdAt, now),
      });
      prevDayKey = dayKey;
    }

    const prev = sorted[i - 1];
    const next = sorted[i + 1];

    const samePrevSender =
      Boolean(prev) &&
      !prev.isSystem &&
      !msg.isSystem &&
      prev.senderId === msg.senderId &&
      sameLocalDay(new Date(prev.createdAt), dt) &&
      dt.getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;

    const sameNextSender =
      Boolean(next) &&
      !next.isSystem &&
      !msg.isSystem &&
      next.senderId === msg.senderId &&
      sameLocalDay(new Date(next.createdAt), dt) &&
      new Date(next.createdAt).getTime() - dt.getTime() < 5 * 60 * 1000;

    entries.push({
      kind: 'message',
      key: msg.id,
      message: msg,
      showSenderHeader: !msg.isSystem && !samePrevSender,
      showAvatar: !msg.isSystem && !samePrevSender,
      isLastInGroup: msg.isSystem || !sameNextSender,
    });
  }

  return entries;
}
