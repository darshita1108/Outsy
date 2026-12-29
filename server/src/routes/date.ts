import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import {
  ConversationModel,
  DateInterestModel,
  DateProfileModel,
  PlanModel,
  ProfileModel,
  SavedItemModel,
  UserBlockModel,
} from '../models';
import { serializePublicProfile } from '../lib/serializers';
import { dispatchNotification } from '../services/notificationService';

export const dateRouter = Router();

dateRouter.get('/preferences', requireAuth, async (req, res, next) => {
  try {
    const doc = await DateProfileModel.findOne({ userId: req.auth!.userId }).lean();
    return res.json({ preferences: doc });
  } catch (err) {
    return next(err);
  }
});

dateRouter.put('/preferences', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      datingIntentions: z.array(z.string()).optional(),
      openToIntentions: z.array(z.string()).optional(),
      interestedIn: z.array(z.string()).optional(),
      preferredMinAge: z.number().int().min(18).max(99).optional(),
      preferredMaxAge: z.number().int().min(18).max(99).optional(),
      preferredDistanceKm: z.number().int().min(1).max(200).optional(),
      preferredActivities: z.array(z.string()).optional(),
      idealFirstDate: z.string().max(400).optional(),
      discloseIntention: z.boolean().optional(),
      dateModeStatus: z.enum(['not_started', 'active', 'paused']).optional(),
      dateOnboardingCompleted: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid date preferences.' });

    const doc = await DateProfileModel.findOneAndUpdate(
      { userId: req.auth!.userId },
      { $set: parsed.data },
      { upsert: true, new: true }
    ).lean();
    return res.json({ preferences: doc });
  } catch (err) {
    return next(err);
  }
});

dateRouter.patch('/status', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!['not_started', 'active', 'paused'].includes(status)) {
      return res.status(400).json({ error: 'Invalid date mode status.' });
    }
    await DateProfileModel.updateOne(
      { userId: req.auth!.userId },
      { $set: { dateModeStatus: status } },
      { upsert: true }
    );
    return res.json({ ok: true, status });
  } catch (err) {
    return next(err);
  }
});

dateRouter.post('/plans/:planId/save', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const save = Boolean(req.body?.save);
    const planId = String(req.params.planId);
    if (save) {
      await SavedItemModel.updateOne(
        { userId: req.auth!.userId, itemType: 'plan', itemId: planId },
        { $set: { metadata: { mode: 'date' } } },
        { upsert: true }
      );
    } else {
      await SavedItemModel.deleteOne({ userId: req.auth!.userId, itemType: 'plan', itemId: planId });
    }
    return res.json({ ok: true, saved: save });
  } catch (err) {
    return next(err);
  }
});

dateRouter.post('/plans/:planId/interest', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.planId).lean();
    if (!plan || plan.mode !== 'date') return res.status(404).json({ error: 'Date plan not found.' });
    if (String(plan.hostId) === req.auth!.userId) {
      return res.status(400).json({ error: 'You cannot send interest to your own plan.' });
    }

    const note = typeof req.body?.introductionMessage === 'string' ? req.body.introductionMessage.trim() : '';
    const interest = await DateInterestModel.findOneAndUpdate(
      { planId: plan._id, fromUserId: req.auth!.userId },
      { $set: { toUserId: plan.hostId, status: 'pending', note } },
      { upsert: true, new: true }
    ).lean();

    await dispatchNotification({
      userId: String(plan.hostId),
      type: 'date_interest',
      title: 'New interest on your Date plan',
      body: `Someone is interested in "${plan.title}"`,
      entityType: 'plan',
      entityId: String(plan._id),
    });

    return res.json({ interest });
  } catch (err) {
    return next(err);
  }
});

dateRouter.post('/interests/:interestId/respond', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const action = req.body?.action;
    if (!['accept', 'decline'].includes(action)) {
      return res.status(400).json({ error: 'Invalid response action.' });
    }
    const interest = await DateInterestModel.findById(req.params.interestId);
    if (!interest || String(interest.toUserId) !== req.auth!.userId) {
      return res.status(404).json({ error: 'Date interest not found.' });
    }

    interest.status = action === 'accept' ? 'accepted' : 'declined';
    await interest.save();

    let conversationId: string | null = null;
    if (action === 'accept') {
      const ids = [String(interest.fromUserId), String(interest.toUserId)].sort();
      const pairKey = `date_private:${String(interest.planId)}:${ids.join(':')}`;
      const conv = await ConversationModel.findOneAndUpdate(
        { pairKey },
        {
          $setOnInsert: {
            type: 'date_private',
            mode: 'date',
            planId: interest.planId,
            pairKey,
            participantIds: ids,
          },
        },
        { upsert: true, new: true }
      );
      conversationId = String(conv._id);

      await dispatchNotification({
        userId: String(interest.fromUserId),
        type: 'date_match',
        title: "It's a Date match!",
        body: 'Your Date interest was accepted. Start chatting now.',
        entityType: 'conversation',
        entityId: conversationId,
      });
    }

    return res.json({ ok: true, status: interest.status, conversationId });
  } catch (err) {
    return next(err);
  }
});

dateRouter.get('/discovery', requireAuth, async (req, res, next) => {
  try {
    const blocks = await UserBlockModel.find({
      $or: [{ blockerId: req.auth!.userId }, { blockedId: req.auth!.userId }],
    }).lean();
    const blockedIds = new Set(blocks.flatMap((b) => [String(b.blockerId), String(b.blockedId)]));
    blockedIds.add(req.auth!.userId);

    const activeDateProfiles = await DateProfileModel.find({
      dateModeStatus: 'active',
      userId: { $nin: Array.from(blockedIds) },
    })
      .limit(30)
      .lean();

    const userIds = activeDateProfiles.map((d) => d.userId);
    const profiles = await ProfileModel.find({ userId: { $in: userIds } }).lean();
    const profileMap = new Map(profiles.map((p) => [String(p.userId), serializePublicProfile(p)]));

    const candidates = activeDateProfiles
      .map((d) => {
        const pub = profileMap.get(String(d.userId));
        if (!pub) return null;
        return {
          user_id: String(d.userId),
          display_name: pub.fullName,
          age: pub.age,
          city: pub.city,
          bio: pub.bio,
          intentions: d.discloseIntention ? d.datingIntentions?.[0] ?? null : null,
          photos: pub.photos?.length ? pub.photos : pub.avatarUrl ? [pub.avatarUrl] : [],
          prompts: d.prompts ?? [],
          interests: pub.interests ?? [],
          height_cm: null,
          drinking: null,
          smoking: null,
          distance_km: null,
          phone_verified: pub.verified,
          identity_verified: pub.verified,
        };
      })
      .filter(Boolean);

    return res.json({ candidates });
  } catch (err) {
    return next(err);
  }
});

dateRouter.get('/matches', requireAuth, async (req, res, next) => {
  try {
    const uid = req.auth!.userId;
    const interests = await DateInterestModel.find({
      status: 'accepted',
      $or: [{ fromUserId: uid }, { toUserId: uid }],
    }).lean();

    const otherIds = interests.map((i) => (String(i.fromUserId) === uid ? String(i.toUserId) : String(i.fromUserId)));
    const profiles = await ProfileModel.find({ userId: { $in: otherIds } }).lean();
    const profileMap = new Map(profiles.map((p) => [String(p.userId), serializePublicProfile(p)]));

    const matches = await Promise.all(
      interests.map(async (i) => {
        const otherId = String(i.fromUserId) === uid ? String(i.toUserId) : String(i.fromUserId);
        const ids = [String(i.fromUserId), String(i.toUserId)].sort();
        const conv = await ConversationModel.findOne({
          pairKey: `date_private:${String(i.planId)}:${ids.join(':')}`,
        }).lean();
        const other = profileMap.get(otherId);
        return {
          id: String(i._id),
          user_a: String(i.fromUserId),
          user_b: String(i.toUserId),
          conversation_id: conv ? String(conv._id) : null,
          status: 'active',
          created_at: i.createdAt,
          other_profile: other
            ? {
                user_id: otherId,
                display_name: other.fullName,
                photos: other.photos?.length ? other.photos : other.avatarUrl ? [other.avatarUrl] : [],
                bio: other.bio,
                intentions: null,
              }
            : undefined,
        };
      })
    );

    return res.json({ matches });
  } catch (err) {
    return next(err);
  }
});
