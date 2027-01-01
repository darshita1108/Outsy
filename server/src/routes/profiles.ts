import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { calculateAgeFromDob, serializePublicProfile } from '../lib/serializers';
import { DateProfileModel, PlanModel, ProfileModel, SafetyReportModel, UserBlockModel, UserModel } from '../models';

export const profilesRouter = Router();

profilesRouter.use(requireAuth);

profilesRouter.get('/me', async (req, res, next) => {
  try {
    const [profile, dateProfile] = await Promise.all([
      ProfileModel.findOne({ userId: req.auth!.userId }).lean(),
      DateProfileModel.findOne({ userId: req.auth!.userId }).lean(),
    ]);
    return res.json({ profile, dateProfile });
  } catch (err) {
    return next(err);
  }
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  dateOfBirth: z.string().optional(),
  gender: z.string().max(40).optional(),
  city: z.string().trim().max(80).optional(),
  locality: z.string().trim().max(100).nullable().optional(),
  approxLat: z.number().min(-90).max(90).nullable().optional(),
  approxLng: z.number().min(-180).max(180).nullable().optional(),
  bio: z.string().max(500).optional(),
  avatarUrl: z.string().max(600).nullable().optional(),
  photos: z.array(z.string().max(600)).max(9).optional(),
  interests: z.array(z.string().max(40)).max(25).optional(),
  languages: z.array(z.string().max(40)).max(10).optional(),
  occupation: z.string().max(80).nullable().optional(),
  prompts: z.array(z.object({ question: z.string().max(160), answer: z.string().max(400) })).max(6).optional(),
  onboardingCompleted: z.boolean().optional(),
  showAge: z.boolean().optional(),
  showCity: z.boolean().optional(),
  showInterests: z.boolean().optional(),
  showActivity: z.boolean().optional(),
  showLifestyle: z.boolean().optional(),
  allowDirectMessages: z.boolean().optional(),
});

profilesRouter.put('/me', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
    }
    const update: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.dateOfBirth) {
      const dob = new Date(parsed.data.dateOfBirth);
      const age = calculateAgeFromDob(dob);
      if (age === null || age < 18) {
        return res.status(400).json({ error: 'You must be at least 18 years old to use OUTSY.' });
      }
      update.dateOfBirth = dob;
      update.age = age;
    }

    const profile = await ProfileModel.findOneAndUpdate(
      { userId: req.auth!.userId },
      { $set: update },
      { new: true, upsert: true }
    ).lean();
    return res.json({ profile });
  } catch (err) {
    return next(err);
  }
});

const updateDateProfileSchema = z.object({
  dateModeStatus: z.enum(['not_started', 'active', 'paused']).optional(),
  datingIntentions: z.array(z.string().max(40)).max(6).optional(),
  openToIntentions: z.array(z.string().max(40)).max(6).optional(),
  interestedIn: z.array(z.string().max(40)).max(6).optional(),
  preferredMinAge: z.number().int().min(18).max(99).optional(),
  preferredMaxAge: z.number().int().min(18).max(99).optional(),
  preferredDistanceKm: z.number().int().min(1).max(200).optional(),
  preferredActivities: z.array(z.string().max(50)).max(20).optional(),
  idealFirstDate: z.string().max(300).optional(),
  prompts: z.array(z.object({ question: z.string().max(160), answer: z.string().max(400) })).max(6).optional(),
  discloseIntention: z.boolean().optional(),
  dateOnboardingCompleted: z.boolean().optional(),
});

profilesRouter.put('/me/date', writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = updateDateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Date preferences.' });
    }
    const baseProfile = await ProfileModel.findOne({ userId: req.auth!.userId }).select('age dateOfBirth').lean();
    const age = baseProfile?.age ?? calculateAgeFromDob(baseProfile?.dateOfBirth);
    if (age !== null && age < 18) {
      return res.status(403).json({ error: 'Date mode requires 18+ verification.' });
    }

    const dateProfile = await DateProfileModel.findOneAndUpdate(
      { userId: req.auth!.userId },
      { $set: parsed.data },
      { new: true, upsert: true }
    ).lean();
    return res.json({ dateProfile });
  } catch (err) {
    return next(err);
  }
});

profilesRouter.get('/:userId', async (req, res, next) => {
  try {
    const targetId = req.params.userId === 'me' ? req.auth!.userId : req.params.userId;
    if (!mongoose.isValidObjectId(targetId)) {
      return res.status(404).json({ error: 'Profile not found.' });
    }
    const blocked = await UserBlockModel.findOne({
      $or: [
        { blockerId: req.auth!.userId, blockedId: targetId },
        { blockerId: targetId, blockedId: req.auth!.userId },
      ],
    }).lean();
    if (blocked) {
      return res.status(404).json({ error: 'Profile not found.' });
    }

    const profile = await ProfileModel.findOne({ userId: targetId }).lean();
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found.' });
    }
    return res.json({ profile: serializePublicProfile(profile as any) });
  } catch (err) {
    return next(err);
  }
});

profilesRouter.post('/block', writeRateLimiter, async (req, res, next) => {
  try {
    const blockedId = String(req.body?.userId || '').trim();
    if (!blockedId || blockedId === req.auth!.userId) {
      return res.status(400).json({ error: 'Invalid user to block.' });
    }
    await UserBlockModel.findOneAndUpdate(
      { blockerId: req.auth!.userId, blockedId },
      { $setOnInsert: { blockerId: req.auth!.userId, blockedId } },
      { upsert: true }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

profilesRouter.delete('/block/:userId', writeRateLimiter, async (req, res, next) => {
  try {
    await UserBlockModel.deleteOne({ blockerId: req.auth!.userId, blockedId: req.params.userId });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

profilesRouter.post('/report', writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      targetType: z.enum(['user', 'plan', 'message']),
      targetId: z.string().min(1).max(120),
      reason: z.string().trim().min(2).max(120),
      details: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid report payload.' });
    }
    const existing = await SafetyReportModel.findOne({
      reporterId: req.auth!.userId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
    }).lean();
    if (existing) {
      return res.status(200).json({ reportId: String(existing._id), alreadyReported: true });
    }

    const report = await SafetyReportModel.create({
      reporterId: req.auth!.userId,
      ...parsed.data,
    });

    // Auto-hide / auto-suspend if >= 3 independent users report the same target
    const distinctCount = await SafetyReportModel.countDocuments({
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      status: { $ne: 'resolved' },
    });
    if (distinctCount >= 3) {
      if (parsed.data.targetType === 'plan' && mongoose.isValidObjectId(parsed.data.targetId)) {
        await PlanModel.updateOne(
          { _id: parsed.data.targetId, status: 'open' },
          { $set: { status: 'closed' } }
        );
      } else if (parsed.data.targetType === 'user' && mongoose.isValidObjectId(parsed.data.targetId)) {
        await Promise.all([
          UserModel.updateOne({ _id: parsed.data.targetId }, { $set: { accountStatus: 'suspended' } }),
          PlanModel.updateMany({ hostId: parsed.data.targetId, status: 'open' }, { $set: { status: 'closed' } }),
        ]);
      }
    }

    return res.status(201).json({ reportId: String(report._id), autoModerated: distinctCount >= 3 });
  } catch (err) {
    return next(err);
  }
});
