import type { Server as SocketServer } from 'socket.io';
import { env } from '../config/env';
import { DeviceTokenModel, NotificationModel, NotificationPrefModel } from '../models';

let ioRef: SocketServer | null = null;

export function attachNotificationSocket(io: SocketServer) {
  ioRef = io;
}

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
}

/**
 * Custom OUTSY Notification & Push Service:
 * 1. Persists notification in MongoDB
 * 2. Emits real-time WebSocket event to user's room (`user:<id>`)
 * 3. Respects user's notification preferences
 * 4. Dispatches push notification to all active Expo device tokens
 */
export async function dispatchNotification(input: CreateNotificationInput) {
  const doc = await NotificationModel.create({
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
  });

  if (ioRef) {
    ioRef.to(`user:${input.userId}`).emit('notification:new', {
      id: String(doc._id),
      type: doc.type,
      title: doc.title,
      body: doc.body,
      entityType: doc.entityType,
      entityId: doc.entityId,
      isRead: false,
      createdAt: doc.createdAt,
    });
  }

  // Push dispatch (best-effort, non-blocking for API latency)
  sendExpoPushForNotification(String(doc._id), input).catch((err) => {
    console.warn('[OUTSY Push] Dispatch warning:', err?.message || err);
  });

  return doc;
}

async function sendExpoPushForNotification(notificationId: string, input: CreateNotificationInput) {
  const prefs = await NotificationPrefModel.findOne({ userId: input.userId }).lean();
  if (prefs && !prefs.pushEnabled) return;

  const devices = await DeviceTokenModel.find({
    userId: input.userId,
    isActive: true,
  })
    .select('expoPushToken')
    .lean();

  if (!devices.length) return;

  const messages = devices.map((d) => ({
    to: d.expoPushToken,
    title: input.title,
    body: input.body,
    sound: 'default',
    data: {
      notification_id: notificationId,
      type: input.type,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
    },
  }));

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (env.expoAccessToken) {
    headers.Authorization = `Bearer ${env.expoAccessToken}`;
  }

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(messages),
  });

  if (res.ok) {
    await NotificationModel.updateOne({ _id: notificationId }, { $set: { pushSentAt: new Date() } });
  }
}
