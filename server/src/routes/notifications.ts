import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { DeviceTokenModel, NotificationModel, NotificationPrefModel } from '../models';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const items = await NotificationModel.find({ userId: req.auth!.userId })
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.post('/:id/read', async (req, res, next) => {
  try {
    await NotificationModel.updateOne(
      { _id: req.params.id, userId: req.auth!.userId },
      { $set: { isRead: true } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    await NotificationModel.updateMany(
      { userId: req.auth!.userId, isRead: false },
      { $set: { isRead: true } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.get('/preferences', async (req, res, next) => {
  try {
    const prefs = await NotificationPrefModel.findOne({ userId: req.auth!.userId }).lean();
    return res.json({ preferences: prefs });
  } catch (err) {
    return next(err);
  }
});

const prefSchema = z.object({
  pushEnabled: z.boolean().optional(),
  directMessages: z.boolean().optional(),
  chatMessages: z.boolean().optional(),
  joinUpdates: z.boolean().optional(),
  planReminders: z.boolean().optional(),
  recommendations: z.boolean().optional(),
  marketing: z.boolean().optional(),
});

notificationsRouter.put('/preferences', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = prefSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notification preferences.' });
    }
    const prefs = await NotificationPrefModel.findOneAndUpdate(
      { userId: req.auth!.userId },
      { $set: parsed.data },
      { new: true, upsert: true }
    ).lean();
    return res.json({ preferences: prefs });
  } catch (err) {
    return next(err);
  }
});

const deviceSchema = z.object({
  expoPushToken: z.string().min(10).max(255),
  platform: z.enum(['ios', 'android', 'web']),
  deviceName: z.string().max(100).nullable().optional(),
});

notificationsRouter.post('/devices', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = deviceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid device push token payload.' });
    }
    await DeviceTokenModel.findOneAndUpdate(
      { expoPushToken: parsed.data.expoPushToken },
      {
        $set: {
          userId: req.auth!.userId,
          platform: parsed.data.platform,
          deviceName: parsed.data.deviceName ?? null,
          isActive: true,
          lastSeenAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});
