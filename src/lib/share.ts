import { Platform, Share } from 'react-native';
import * as Linking from 'expo-linking';
import { format } from 'date-fns';

export type ShareResult = 'shared' | 'copied' | 'dismissed' | 'unavailable';

export interface ShareablePlan {
  id: string;
  title: string;
  starts_at: string;
  venue_name: string;
  city: string;
}

export function planUrl(planId: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/plans/${planId}`;
  }
  return Linking.createURL(`plans/${planId}`);
}

export function planShareMessage(plan: ShareablePlan, invite = false): string {
  const when = format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a');
  const lead = invite ? `Want to join me for "${plan.title}" on OUTSY?` : `"${plan.title}" on OUTSY`;
  return `${lead} ${when} at ${plan.venue_name}, ${plan.city}.`;
}

/**
 * Opens the native share sheet. On web, uses the Web Share API when present
 * and otherwise copies the message + link to the clipboard.
 */
export async function sharePlan(plan: ShareablePlan, opts: { invite?: boolean } = {}): Promise<ShareResult> {
  const url = planUrl(plan.id);
  const message = planShareMessage(plan, opts.invite);

  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title: plan.title, text: message, url });
        return 'shared';
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return 'dismissed';
      }
    }
    if (nav?.clipboard?.writeText) {
      try {
        await nav.clipboard.writeText(`${message}\n${url}`);
        return 'copied';
      } catch {
        return 'unavailable';
      }
    }
    return 'unavailable';
  }

  try {
    const res = await Share.share(
      Platform.OS === 'ios' ? { message, url } : { message: `${message}\n${url}` },
      { subject: plan.title }
    );
    return res.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch {
    return 'unavailable';
  }
}

export function profileUrl(userId: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/profile/${userId}`;
  }
  return Linking.createURL(`profile/${userId}`);
}

export async function shareProfile(input: {
  id: string;
  displayName: string;
  city?: string | null;
}): Promise<ShareResult> {
  const url = profileUrl(input.id);
  const message = input.city
    ? `Connect with ${input.displayName} from ${input.city} on OUTSY.`
    : `Connect with ${input.displayName} on OUTSY.`;

  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title: `${input.displayName} on OUTSY`, text: message, url });
        return 'shared';
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return 'dismissed';
      }
    }
    if (nav?.clipboard?.writeText) {
      try {
        await nav.clipboard.writeText(`${message}\n${url}`);
        return 'copied';
      } catch {
        return 'unavailable';
      }
    }
    return 'unavailable';
  }

  try {
    const res = await Share.share(
      Platform.OS === 'ios' ? { message, url } : { message: `${message}\n${url}` },
      { subject: `${input.displayName} on OUTSY` }
    );
    return res.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch {
    return 'unavailable';
  }
}
