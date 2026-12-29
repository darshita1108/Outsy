import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { ConversationModel, MessageModel, UserBlockModel } from '../models';
import { dispatchNotification } from '../services/notificationService';

export const messagesRouter = Router();

messagesRouter.use(requireAuth);

messagesRouter.get('/conversations', async (req, res, next) => {
  try {
    const mode = req.query.mode === 'date' ? 'date' : 'social';
    const conversations = await ConversationModel.find({
      participantIds: req.auth!.userId,
      mode,
    })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();
    return res.json({ conversations });
  } catch (err) {
    return next(err);
  }
});

messagesRouter.post('/conversations/direct', writeRateLimiter, async (req, res, next) => {
  try {
    const peerId = String(req.body?.peerUserId || '').trim();
    if (!peerId || peerId === req.auth!.userId) {
      return res.status(400).json({ error: 'Invalid recipient user.' });
    }

    const blocked = await UserBlockModel.findOne({
      $or: [
        { blockerId: req.auth!.userId, blockedId: peerId },
        { blockerId: peerId, blockedId: req.auth!.userId },
      ],
    }).lean();
    if (blocked) {
      return res.status(403).json({ error: 'Messaging is unavailable for this user.' });
    }

    const pair = [req.auth!.userId, peerId].sort();
    const pairKey = `direct:${pair[0]}:${pair[1]}`;
    const convo = await ConversationModel.findOneAndUpdate(
      { pairKey },
      {
        $setOnInsert: {
          type: 'direct',
          mode: 'social',
          pairKey,
          participantIds: pair,
        },
      },
      { upsert: true, new: true }
    ).lean();

    return res.json({ conversation: convo });
  } catch (err) {
    return next(err);
  }
});

messagesRouter.get('/conversations/:id/messages', async (req, res, next) => {
  try {
    const convo = await ConversationModel.findOne({
      _id: req.params.id,
      participantIds: req.auth!.userId,
    }).lean();
    if (!convo) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const messages = await MessageModel.find({ conversationId: convo._id })
      .sort({ createdAt: 1 })
      .limit(150)
      .lean();
    return res.json({ conversation: convo, messages });
  } catch (err) {
    return next(err);
  }
});

const sendMsgSchema = z.object({
  kind: z.enum(['text', 'voice', 'image']).default('text'),
  body: z.string().max(4000).default(''),
  mediaUrl: z.string().max(600).nullable().optional(),
  durationMs: z.number().int().min(0).max(300_000).nullable().optional(),
});

messagesRouter.post('/conversations/:id/messages', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = sendMsgSchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.body.trim() && !parsed.data.mediaUrl)) {
      return res.status(400).json({ error: 'Message content cannot be empty.' });
    }

    const convo = await ConversationModel.findOne({
      _id: req.params.id,
      participantIds: req.auth!.userId,
    });
    if (!convo) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const msg = await MessageModel.create({
      conversationId: convo._id,
      senderId: req.auth!.userId,
      kind: parsed.data.kind,
      body: parsed.data.body.trim(),
      mediaUrl: parsed.data.mediaUrl ?? null,
      durationMs: parsed.data.durationMs ?? null,
      readBy: [req.auth!.userId],
    });

    convo.lastMessageText =
      parsed.data.kind === 'voice' ? 'Voice message' : parsed.data.body.trim().slice(0, 120);
    convo.lastMessageAt = new Date();
    await convo.save();

    const recipients = convo.participantIds
      .map(String)
      .filter((id) => id !== req.auth!.userId);

    await Promise.all(
      recipients.map((uid) =>
        dispatchNotification({
          userId: uid,
          type: 'new_message',
          title: 'New Message',
          body: convo.lastMessageText || 'Sent you a message',
          entityType: 'conversation',
          entityId: String(convo._id),
        })
      )
    );

    return res.status(201).json({ message: msg });
  } catch (err) {
    return next(err);
  }
});

messagesRouter.post('/conversations/:id/read', async (req, res, next) => {
  try {
    await MessageModel.updateMany(
      { conversationId: req.params.id, readBy: { $ne: req.auth!.userId } },
      { $addToSet: { readBy: req.auth!.userId } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});
