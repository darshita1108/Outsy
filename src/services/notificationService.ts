import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import { uniqueChannel } from './communicationService';
import type { NotificationItem, NotificationPreferences } from '../types/database';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerPushDevice(userId: string): Promise<{
  registered: boolean;
  reason?: string;
}> {
  if (Platform.OS === 'web') {
    return { registered: false, reason: 'Push notifications are only available on iOS and Android devices.' };
  }
  if (!Device.isDevice) {
    return { registered: false, reason: 'Push notifications require a physical device.' };
  }
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return { registered: false, reason: 'Notification permission was not granted.' };
  }

  const projectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ??
    Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    return {
      registered: false,
      reason: 'EXPO_PUBLIC_EAS_PROJECT_ID is not configured yet for push tokens.',
    };
  }

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
  if (isCustomBackendConfigured) {
    await apiFetch('/api/notifications/devices', {
      method: 'POST',
      body: JSON.stringify({
        expoPushToken: tokenData.data,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        deviceName: Device.modelName ?? null,
      }),
    });
    return { registered: true };
  }

  const { error } = await supabase.from('user_devices').upsert(
    {
      user_id: userId,
      expo_push_token: tokenData.data,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      device_name: Device.modelName ?? null,
      is_active: true,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'expo_push_token' }
  );
  if (error) throw error;
  return { registered: true };
}

export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ items: NotificationItem[] }>('/api/notifications');
    return res.items ?? [];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return (data ?? []) as NotificationItem[];
}

export async function markNotificationRead(notificationId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/notifications/${notificationId}/read`, { method: 'POST' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  if (error) throw error;
}

export async function fetchNotificationPreferences(
  userId: string
): Promise<NotificationPreferences | null> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ preferences: Record<string, any> | null }>('/api/notifications/preferences');
    const p = res.preferences;
    if (!p) return null;
    return {
      user_id: String(p.userId || userId),
      push_enabled: Boolean(p.pushEnabled ?? true),
      join_updates: Boolean(p.joinUpdates ?? true),
      chat_messages: Boolean(p.chatMessages ?? true),
      plan_reminders: Boolean(p.planReminders ?? true),
    } as NotificationPreferences;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as NotificationPreferences | null;
}

export async function updateNotificationPreferences(
  userId: string,
  updates: Partial<Omit<NotificationPreferences, 'user_id'>>
) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ preferences: Record<string, any> }>('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        ...(updates.push_enabled !== undefined ? { pushEnabled: updates.push_enabled } : {}),
        ...(updates.join_updates !== undefined ? { joinUpdates: updates.join_updates } : {}),
        ...(updates.chat_messages !== undefined ? { chatMessages: updates.chat_messages } : {}),
        ...(updates.plan_reminders !== undefined ? { planReminders: updates.plan_reminders } : {}),
      }),
    });
    const p = res.preferences ?? {};
    return {
      user_id: String(p.userId || userId),
      push_enabled: Boolean(p.pushEnabled ?? true),
      join_updates: Boolean(p.joinUpdates ?? true),
      chat_messages: Boolean(p.chatMessages ?? true),
      plan_reminders: Boolean(p.planReminders ?? true),
    } as NotificationPreferences;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('notification_preferences')
    .upsert({ user_id: userId, ...updates })
    .select('*')
    .single();
  if (error) throw error;
  return data as NotificationPreferences;
}

export function subscribeToNotifications(userId: string, onNew: (n: NotificationItem) => void) {
  if (isCustomBackendConfigured) {
    return () => {};
  }
  const channel = supabase
    .channel(uniqueChannel(`notif:${userId}`))
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      (payload) => onNew(payload.new as NotificationItem)
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
