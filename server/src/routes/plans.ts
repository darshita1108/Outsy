import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { serializePlan, serializePublicProfile } from '../lib/serializers';
import {
  ConversationModel,
  DateInterestModel,
  PlanMembershipModel,
  PlanModel,
  ProfileModel,
  RatingModel,
  UserBlockModel,
} from '../models';
import { dispatchNotification } from '../services/notificationService';

async function recomputeProfileReliability(userId: string) {
  const [ratings, profile] = await Promise.all([
    RatingModel.find({ rateeId: userId }).lean(),
    ProfileModel.findOne({ userId }).lean(),
  ]);
  const ratingCount = ratings.length;
  const avgStars = ratingCount
    ? ratings.reduce((sum, r) => sum + Number(r.stars || 5), 0) / ratingCount
    : 5;
  const cancels = Number((profile as any)?.lastMinuteCancelCount ?? 0);
  const adjusted = Math.max(1, Math.min(5, Number((avgStars - cancels * 0.25).toFixed(1))));
  await ProfileModel.updateOne(
    { userId },
    { $set: { reliabilityRating: adjusted, ratingCount } }
  );
  return { reliabilityRating: adjusted, ratingCount, lastMinuteCancelCount: cancels };
}

export const plansRouter = Router();

plansRouter.use(requireAuth);

plansRouter.get('/', async (req, res, next) => {
  try {
    const mode = req.query.mode === 'date' ? 'date' : 'social';
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';

    const blocks = await UserBlockModel.find({
      $or: [{ blockerId: req.auth!.userId }, { blockedId: req.auth!.userId }],
    }).lean();
    const blockedIds = blocks.map((b) =>
      String(b.blockerId) === req.auth!.userId ? String(b.blockedId) : String(b.blockerId)
    );

    const filter: Record<string, unknown> = {
      mode,
      status: 'open',
      startsAt: { $gte: new Date(Date.now() - 30 * 60_000) },
      ...(blockedIds.length ? { hostId: { $nin: blockedIds } } : {}),
    };
    if (city) {
      filter.city = new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }

    const plans = await PlanModel.find(filter).sort({ startsAt: 1 }).limit(60).lean();
    const hostIds = Array.from(new Set(plans.map((p) => String(p.hostId))));
    const [memberships, hostProfiles] = await Promise.all([
      PlanMembershipModel.find({
        userId: req.auth!.userId,
        planId: { $in: plans.map((p) => p._id) },
      }).lean(),
      hostIds.length ? ProfileModel.find({ userId: { $in: hostIds } }).lean() : Promise.resolve([]),
    ]);
    const acceptedSet = new Set(
      memberships.filter((m) => m.status === 'accepted').map((m) => String(m.planId))
    );
    const hostRatingMap = new Map(
      hostProfiles.map((hp) => [
        String(hp.userId),
        {
          rating: Number((hp as any).reliabilityRating ?? 5),
          ratingCount: Number((hp as any).ratingCount ?? 0),
          cancels: Number((hp as any).lastMinuteCancelCount ?? 0),
        },
      ])
    );

    const serialized = plans
      .map((p) => {
        const h = hostRatingMap.get(String(p.hostId));
        return {
          ...serializePlan(p as any, String(p.hostId) === req.auth!.userId || acceptedSet.has(String(p._id))),
          hostRating: h?.rating ?? 5,
          hostRatingCount: h?.ratingCount ?? 0,
          hostLastMinuteCancels: h?.cancels ?? 0,
        };
      })
      .sort((a, b) => {
        // Rank higher-rated reliable hosts higher, then soonest start time
        if (Math.abs(b.hostRating - a.hostRating) >= 0.2) {
          return b.hostRating - a.hostRating;
        }
        return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      });

    return res.json({ plans: serialized });
  } catch (err) {
    return next(err);
  }
});

plansRouter.get('/mine/buckets', async (req, res, next) => {
  try {
    const uid = req.auth!.userId;
    const [hosted, memberships] = await Promise.all([
      PlanModel.find({ hostId: uid }).sort({ startsAt: 1 }).lean(),
      PlanMembershipModel.find({ userId: uid }).lean(),
    ]);
    const membershipPlanIds = memberships.map((m) => m.planId);
    const relatedPlans = await PlanModel.find({ _id: { $in: membershipPlanIds } }).lean();
    const planMap = new Map(relatedPlans.map((p) => [String(p._id), p]));

    const joinedByMe = memberships
      .filter((m) => m.status === 'accepted' && m.role !== 'host')
      .map((m) => planMap.get(String(m.planId)))
      .filter(Boolean)
      .map((p) => serializePlan(p as any, true));

    const pendingRequests = memberships
      .filter((m) => m.status === 'pending')
      .map((m) => ({
        id: String(m._id),
        plan_id: String(m.planId),
        status: m.status,
        note: m.message,
        plan: planMap.get(String(m.planId))
          ? serializePlan(planMap.get(String(m.planId)) as any, false)
          : null,
      }));

    const saved = memberships
      .filter((m) => m.status === 'interested')
      .map((m) => planMap.get(String(m.planId)))
      .filter(Boolean)
      .map((p) => serializePlan(p as any, false));

    const createdByMe = hosted.map((p) => serializePlan(p as any, true));
    const allMine = [...createdByMe, ...joinedByMe];
    const now = Date.now();

    return res.json({
      createdByMe,
      joinedByMe,
      upcoming: allMine.filter(
        (p) => (p.status === 'open' || p.status === 'closed') && new Date(p.startsAt).getTime() >= now - 3 * 3600_000
      ),
      pendingRequests,
      completed: allMine.filter((p) => p.status === 'completed'),
      cancelled: allMine.filter((p) => p.status === 'cancelled'),
      saved,
    });
  } catch (err) {
    return next(err);
  }
});

plansRouter.get('/:id/requests', async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id).lean();
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can view join requests.' });
    }

    const reqs = await PlanMembershipModel.find({
      planId: plan._id,
      role: 'guest',
      status: { $in: ['pending', 'accepted', 'declined'] },
    })
      .sort({ createdAt: -1 })
      .lean();

    const profiles = await ProfileModel.find({
      userId: { $in: reqs.map((r) => r.userId) },
    }).lean();
    const profMap = new Map(profiles.map((p) => [String(p.userId), serializePublicProfile(p as any)]));

    return res.json({
      requests: reqs.map((r) => ({
        id: String(r._id),
        planId: String(r.planId),
        userId: String(r.userId),
        status: r.status,
        note: r.message,
        voiceNoteUrl: r.voiceNoteUrl,
        createdAt: r.createdAt,
        profile: profMap.get(String(r.userId)) ?? null,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

const createPlanSchema = z.object({
  mode: z.enum(['social', 'date']).default('social'),
  title: z.string().trim().min(3).max(140),
  description: z.string().max(2000).optional(),
  categorySlug: z.string().trim().min(1).max(60),
  categoryName: z.string().trim().min(1).max(60),
  city: z.string().trim().min(1).max(80),
  area: z.string().trim().min(1).max(120),
  venueName: z.string().max(120).nullable().optional(),
  privateAddress: z.string().max(200).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  startsAt: z.string(),
  endsAt: z.string().nullable().optional(),
  maxParticipants: z.number().int().min(2).max(100).default(6),
  budgetLabel: z.string().max(60).optional(),
  estimatedBudgetMinor: z.number().int().min(0).optional(),
  currency: z.string().max(8).optional(),
  coverImageUrl: z.string().max(600).nullable().optional(),
  galleryUrls: z.array(z.string().max(600)).max(8).optional(),
  vibe: z.string().max(60).nullable().optional(),
  eligibleGenders: z.array(z.string().max(40)).optional(),
  planMinAge: z.number().int().min(18).max(99).optional(),
  planMaxAge: z.number().int().min(18).max(99).optional(),
  intentionOverride: z.string().max(40).nullable().optional(),
  discloseIntention: z.boolean().optional(),
});

plansRouter.post('/', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = createPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan data.' });
    }
    const startsAt = new Date(parsed.data.startsAt);
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now() - 60_000) {
      return res.status(400).json({ error: 'Plan start time must be in the future.' });
    }

    // Safety Gate: Private/house-party plans require a completed profile with photo or verified host
    if (parsed.data.privateAddress && parsed.data.privateAddress.trim().length > 0) {
      const hostProf = await ProfileModel.findOne({ userId: req.auth!.userId }).lean();
      const hasPhoto = Boolean(hostProf?.avatarUrl || (hostProf?.photos && hostProf.photos.length > 0));
      if (!hostProf?.verified && (!hostProf?.onboardingCompleted || !hasPhoto)) {
        return res.status(403).json({
          error: 'Complete your profile with a clear photo before hosting at a private address.',
        });
      }
    }

    const plan = await PlanModel.create({
      ...parsed.data,
      hostId: req.auth!.userId,
      startsAt,
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      acceptedCount: 1,
      maxParticipants: parsed.data.mode === 'date' ? 2 : parsed.data.maxParticipants,
    });

    await PlanMembershipModel.create({
      planId: plan._id,
      userId: req.auth!.userId,
      role: 'host',
      status: 'accepted',
    });

    // Note: Group chat (plan_group) is created ONLY when the host accepts the first guest!

    return res.status(201).json({ plan: serializePlan(plan as any, true) });
  } catch (err) {
    return next(err);
  }
});

plansRouter.get('/:id', async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id).lean();
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });

    const [membership, acceptedMemberships, hostProfile] = await Promise.all([
      PlanMembershipModel.findOne({
        planId: plan._id,
        userId: req.auth!.userId,
      }).lean(),
      PlanMembershipModel.find({
        planId: plan._id,
        status: 'accepted',
      }).lean(),
      ProfileModel.findOne({ userId: plan.hostId }).lean(),
    ]);

    const memberUserIds = acceptedMemberships.map((m) => m.userId);
    const memberProfiles = memberUserIds.length
      ? await ProfileModel.find({ userId: { $in: memberUserIds } }).lean()
      : [];
    const profileMap = new Map(memberProfiles.map((p) => [String(p.userId), serializePublicProfile(p as any)]));

    const canSeePrivate =
      String(plan.hostId) === req.auth!.userId || membership?.status === 'accepted';

    return res.json({
      plan: {
        ...serializePlan(plan as any, canSeePrivate),
        host: hostProfile ? serializePublicProfile(hostProfile as any) : null,
      },
      participants: acceptedMemberships.map((m) => ({
        user_id: String(m.userId),
        profile: profileMap.get(String(m.userId)) ?? null,
      })),
      myMembershipStatus: membership?.status ?? null,
    });
  } catch (err) {
    return next(err);
  }
});

plansRouter.patch('/:id', writeRateLimiter, async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can edit this plan.' });
    }

    const schema = z.object({
      title: z.string().trim().min(2).max(140).optional(),
      description: z.string().max(2000).optional(),
      area: z.string().trim().max(120).optional(),
      venueName: z.string().trim().max(160).nullable().optional(),
      privateAddress: z.string().trim().max(300).nullable().optional(),
      startsAt: z.string().optional(),
      endsAt: z.string().nullable().optional(),
      maxParticipants: z.number().int().min(2).max(100).optional(),
      estimatedBudgetMinor: z.number().int().min(0).optional(),
      coverImageUrl: z.string().max(600).nullable().optional(),
      status: z.enum(['open', 'closed', 'cancelled', 'completed']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid plan update payload.' });
    }

    if (
      parsed.data.maxParticipants !== undefined &&
      parsed.data.maxParticipants < plan.acceptedCount
    ) {
      return res.status(400).json({
        error: `Cannot reduce capacity below ${plan.acceptedCount} accepted participants.`,
      });
    }

    const timeOrVenueChanged =
      (parsed.data.startsAt && new Date(parsed.data.startsAt).getTime() !== plan.startsAt.getTime()) ||
      (parsed.data.venueName !== undefined && parsed.data.venueName !== plan.venueName);

    Object.assign(plan, {
      ...parsed.data,
      ...(parsed.data.startsAt ? { startsAt: new Date(parsed.data.startsAt) } : {}),
      ...(parsed.data.endsAt !== undefined
        ? { endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null }
        : {}),
    });
    await plan.save();

    if (timeOrVenueChanged) {
      const members = await PlanMembershipModel.find({
        planId: plan._id,
        status: 'accepted',
        userId: { $ne: plan.hostId },
      }).lean();
      await Promise.all(
        members.map((m) =>
          dispatchNotification({
            userId: String(m.userId),
            type: 'plan_updated',
            title: 'Plan details updated',
            body: `"${plan.title}" has updated time or venue details.`,
            entityType: 'plan',
            entityId: String(plan._id),
          })
        )
      );
    }

    return res.json({ plan: serializePlan(plan as any, true) });
  } catch (err) {
    return next(err);
  }
});

plansRouter.post('/:id/cancel', writeRateLimiter, async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can cancel this plan.' });
    }
    plan.status = 'cancelled';
    await plan.save();

    const hoursUntilStart = (plan.startsAt.getTime() - Date.now()) / 3600_000;
    const isLastMinuteHostCancel = plan.acceptedCount > 1 && hoursUntilStart >= 0 && hoursUntilStart <= 2;
    if (isLastMinuteHostCancel) {
      await ProfileModel.updateOne(
        { userId: plan.hostId },
        { $inc: { lastMinuteCancelCount: 1 } }
      );
      await recomputeProfileReliability(String(plan.hostId));
    }

    const members = await PlanMembershipModel.find({
      planId: plan._id,
      status: { $in: ['accepted', 'pending'] },
      userId: { $ne: plan.hostId },
    }).lean();
    await Promise.all(
      members.map((m) =>
        dispatchNotification({
          userId: String(m.userId),
          type: 'plan_cancelled',
          title: 'Plan cancelled',
          body: `"${plan.title}" was cancelled by the host.`,
          entityType: 'plan',
          entityId: String(plan._id),
        })
      )
    );

    return res.json({ ok: true, status: plan.status });
  } catch (err) {
    return next(err);
  }
});

plansRouter.post('/:id/complete', writeRateLimiter, async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can complete this plan.' });
    }
    plan.status = 'completed';
    await plan.save();
    return res.json({ ok: true, status: plan.status });
  } catch (err) {
    return next(err);
  }
});

plansRouter.delete('/:id', writeRateLimiter, async (req, res, next) => {
  try {
    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can delete this plan.' });
    }
    await Promise.all([
      PlanMembershipModel.deleteMany({ planId: plan._id }),
      DateInterestModel.deleteMany({ planId: plan._id }),
      ConversationModel.deleteMany({ planId: plan._id }),
      PlanModel.deleteOne({ _id: plan._id }),
    ]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

plansRouter.post('/:id/action', writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      action: z.enum(['interested', 'skipped', 'request_join', 'withdraw']),
      message: z.string().max(500).optional(),
      voiceNoteUrl: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid plan action.' });
    }

    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) === req.auth!.userId) {
      return res.status(400).json({ error: 'You are the host of this plan.' });
    }

    const statusMap = {
      interested: 'interested',
      skipped: 'skipped',
      request_join: 'pending',
      withdraw: 'withdrawn',
    } as const;

    if (plan.mode === 'date') {
      const dateStatus =
        parsed.data.action === 'interested'
          ? 'saved'
          : parsed.data.action === 'request_join'
          ? 'pending'
          : parsed.data.action;

      await DateInterestModel.findOneAndUpdate(
        { planId: plan._id, fromUserId: req.auth!.userId },
        {
          $set: {
            toUserId: plan.hostId,
            status: dateStatus,
            note: parsed.data.message ?? null,
            voiceNoteUrl: parsed.data.voiceNoteUrl ?? null,
          },
        },
        { upsert: true, new: true }
      );

      // Product rule: Save/Interested NEVER notifies host; only explicit request_join notifies host!
      if (parsed.data.action === 'request_join') {
        await dispatchNotification({
          userId: String(plan.hostId),
          type: 'date_interest',
          title: 'New Date Interest',
          body: `Someone sent interest in "${plan.title}"`,
          entityType: 'plan',
          entityId: String(plan._id),
        });
      }
      return res.json({ ok: true, status: dateStatus });
    }

    const existingMembership = await PlanMembershipModel.findOne({
      planId: plan._id,
      userId: req.auth!.userId,
    }).lean();

    if (parsed.data.action === 'request_join') {
      if (plan.status !== 'open' || plan.acceptedCount >= plan.maxParticipants) {
        return res.status(409).json({ error: 'This plan is no longer accepting requests.' });
      }
      if (existingMembership?.status === 'declined' || existingMembership?.status === 'removed') {
        return res.status(403).json({ error: 'You cannot re-request to join this plan.' });
      }
      if (existingMembership?.status === 'accepted' || existingMembership?.status === 'pending') {
        return res.json({ ok: true, status: existingMembership.status });
      }
    }

    const wasAccepted = existingMembership?.status === 'accepted';
    const nextStatus = statusMap[parsed.data.action];
    await PlanMembershipModel.findOneAndUpdate(
      { planId: plan._id, userId: req.auth!.userId },
      {
        $set: {
          role: 'guest',
          status: nextStatus,
          message: parsed.data.message ?? null,
          voiceNoteUrl: parsed.data.voiceNoteUrl ?? null,
        },
      },
      { upsert: true, new: true }
    );

    if (parsed.data.action === 'withdraw' && wasAccepted) {
      const hoursUntilStart = (plan.startsAt.getTime() - Date.now()) / 3600_000;
      const isLastMinute = hoursUntilStart >= 0 && hoursUntilStart <= 2;

      const updated = await PlanModel.findOneAndUpdate(
        { _id: plan._id, acceptedCount: { $gt: 1 } },
        { $inc: { acceptedCount: -1 } },
        { new: true }
      );
      if (updated && updated.status === 'closed' && updated.acceptedCount < updated.maxParticipants) {
        updated.status = 'open';
        await updated.save();
      }

      // Remove leaving guest from the plan's group chat so they lose chat access immediately
      await ConversationModel.updateOne(
        { pairKey: `plan_group:${String(plan._id)}` },
        { $pull: { participantIds: req.auth!.userId } }
      );

      if (isLastMinute) {
        await ProfileModel.updateOne(
          { userId: req.auth!.userId },
          { $inc: { lastMinuteCancelCount: 1 } }
        );
        await recomputeProfileReliability(req.auth!.userId);
      }

      await dispatchNotification({
        userId: String(plan.hostId),
        type: isLastMinute ? 'guest_left_last_minute' : 'guest_left',
        title: isLastMinute ? 'Last-minute spot opened' : 'A guest left your plan',
        body: isLastMinute
          ? `A guest left "${plan.title}" less than 2 hours before start. The spot is open again.`
          : `A guest left "${plan.title}". The spot is open again.`,
        entityType: 'plan',
        entityId: String(plan._id),
      });

      return res.json({ ok: true, status: nextStatus, lastMinute: isLastMinute });
    }

    if (parsed.data.action === 'request_join') {
      await dispatchNotification({
        userId: String(plan.hostId),
        type: 'join_request',
        title: 'New Join Request',
        body: `Someone requested to join "${plan.title}"`,
        entityType: 'plan',
        entityId: String(plan._id),
      });
    }

    return res.json({ ok: true, status: nextStatus });
  } catch (err) {
    return next(err);
  }
});

plansRouter.post('/:id/respond', writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      guestUserId: z.string().min(1),
      decision: z.enum(['accepted', 'declined']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid response payload.' });
    }

    const plan = await PlanModel.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    if (String(plan.hostId) !== req.auth!.userId) {
      return res.status(403).json({ error: 'Only the host can respond to requests.' });
    }

    if (parsed.data.decision === 'accepted') {
      // Atomic capacity check: never overbook!
      const updated = await PlanModel.findOneAndUpdate(
        { _id: plan._id, $expr: { $lt: ['$acceptedCount', '$maxParticipants'] } },
        { $inc: { acceptedCount: 1 } },
        { new: true }
      );
      if (!updated) {
        return res.status(409).json({ error: 'This plan is already full.' });
      }
      if (updated.acceptedCount >= updated.maxParticipants) {
        updated.status = 'closed';
        await updated.save();
      }
    }

    if (plan.mode === 'date') {
      await DateInterestModel.updateOne(
        { planId: plan._id, fromUserId: parsed.data.guestUserId },
        { $set: { status: parsed.data.decision } }
      );
      if (parsed.data.decision === 'accepted') {
        const pair = [String(plan.hostId), parsed.data.guestUserId].sort();
        await ConversationModel.findOneAndUpdate(
          { pairKey: `date_private:${String(plan._id)}:${pair[0]}:${pair[1]}` },
          {
            $setOnInsert: {
              type: 'date_private',
              mode: 'date',
              planId: plan._id,
              participantIds: pair,
            },
          },
          { upsert: true }
        );
      }
    } else {
      await PlanMembershipModel.updateOne(
        { planId: plan._id, userId: parsed.data.guestUserId },
        { $set: { status: parsed.data.decision, respondedAt: new Date() } }
      );
      if (parsed.data.decision === 'accepted') {
        // One plan = One group chat: add accepted guest to the shared plan_group
        await ConversationModel.findOneAndUpdate(
          { pairKey: `plan_group:${String(plan._id)}` },
          {
            $setOnInsert: {
              type: 'plan_group',
              mode: 'social',
              planId: plan._id,
            },
            $addToSet: { participantIds: { $each: [plan.hostId, parsed.data.guestUserId] } },
          },
          { upsert: true }
        );
      }
    }

    await dispatchNotification({
      userId: parsed.data.guestUserId,
      type: parsed.data.decision === 'accepted' ? 'request_accepted' : 'request_declined',
      title: parsed.data.decision === 'accepted' ? 'You’re in!' : 'Request update',
      body:
        parsed.data.decision === 'accepted'
          ? `Your request for "${plan.title}" was accepted!`
          : `Your request for "${plan.title}" was declined.`,
      entityType: 'plan',
      entityId: String(plan._id),
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

plansRouter.post('/:id/rate', writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      rateeId: z.string().min(1),
      stars: z.number().int().min(1).max(5),
      comment: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid rateeId and 1-5 stars required.' });
    }
    if (parsed.data.rateeId === req.auth!.userId) {
      return res.status(400).json({ error: 'You cannot rate yourself.' });
    }

    const plan = await PlanModel.findById(req.params.id).lean();
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });

    const [raterMember, rateeMember] = await Promise.all([
      PlanMembershipModel.findOne({ planId: plan._id, userId: req.auth!.userId, status: 'accepted' }).lean(),
      PlanMembershipModel.findOne({ planId: plan._id, userId: parsed.data.rateeId, status: 'accepted' }).lean(),
    ]);
    if (!raterMember || !rateeMember) {
      return res.status(403).json({ error: 'Only accepted participants of this plan can rate each other.' });
    }

    const role = String(plan.hostId) === parsed.data.rateeId ? 'host' : 'guest';
    await RatingModel.findOneAndUpdate(
      { planId: plan._id, raterId: req.auth!.userId, rateeId: parsed.data.rateeId },
      { $set: { role, stars: parsed.data.stars, comment: parsed.data.comment?.trim() || '' } },
      { upsert: true, new: true }
    );

    const summary = await recomputeProfileReliability(parsed.data.rateeId);
    return res.json({ ok: true, ...summary });
  } catch (err) {
    return next(err);
  }
});
