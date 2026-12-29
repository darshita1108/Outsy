import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import {
  authRateLimiter,
  requireAuth,
  signAccessToken,
} from '../middleware/firewall';
import {
  DateInterestModel,
  DateProfileModel,
  DeviceTokenModel,
  NotificationModel,
  NotificationPrefModel,
  PlanMembershipModel,
  ProfileModel,
  SessionModel,
  UserBlockModel,
  UserModel,
} from '../models';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(2).max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(72),
});

const googleSchema = z.object({
  idToken: z.string().min(10).optional(),
  accessToken: z.string().min(10).optional(),
});

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function issueSessionTokens(
  user: { _id: unknown; roles?: string[]; email?: string | null },
  reqInfo: { userAgent?: string; ip?: string }
) {
  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 86400_000);

  const session = await SessionModel.create({
    userId: user._id,
    refreshTokenHash: hashToken(rawRefresh),
    userAgent: reqInfo.userAgent ?? null,
    ipAddress: reqInfo.ip ?? null,
    expiresAt,
  });

  const accessToken = signAccessToken({
    userId: String(user._id),
    sessionId: String(session._id),
    roles: user.roles ?? ['user'],
    email: user.email ?? null,
  });

  return {
    accessToken,
    refreshToken: `${String(session._id)}.${rawRefresh}`,
    expiresAt: expiresAt.toISOString(),
  };
}

authRouter.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    }

    const { email, password, fullName } = parsed.data;
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await UserModel.create({
      email,
      passwordHash,
      emailVerified: false,
      roles: ['user'],
      accountStatus: 'active',
    });

    const [profile] = await Promise.all([
      ProfileModel.create({ userId: user._id, fullName, city: 'Pune' }),
      NotificationPrefModel.create({ userId: user._id }),
    ]);

    const tokens = await issueSessionTokens(user, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });

    return res.status(201).json({
      user: {
        id: String(user._id),
        email: user.email,
        roles: user.roles,
      },
      profile,
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid email and password.' });
    }

    const { email, password } = parsed.data;
    const user = await UserModel.findOne({ email }).select('+passwordHash');
    if (!user || !user.passwordHash || user.accountStatus !== 'active') {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const profile = await ProfileModel.findOne({ userId: user._id }).lean();
    const tokens = await issueSessionTokens(user, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });

    return res.json({
      user: {
        id: String(user._id),
        email: user.email,
        roles: user.roles,
      },
      profile,
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/google', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = googleSchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.idToken && !parsed.data.accessToken)) {
      return res.status(400).json({ error: 'Google ID token or access token is required.' });
    }

    let googleSub = '';
    let email = '';
    let name = 'OUTSY Member';
    let picture: string | null = null;

    if (parsed.data.idToken) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`
      );
      if (!verifyRes.ok) {
        return res.status(401).json({ error: 'Google token verification failed.' });
      }
      const info = (await verifyRes.json()) as Record<string, string>;
      if (env.googleClientIds.length > 0 && !env.googleClientIds.includes(info.aud)) {
        return res.status(401).json({ error: 'Google token audience mismatch.' });
      }
      googleSub = info.sub;
      email = (info.email || '').toLowerCase();
      name = info.name || name;
      picture = info.picture || null;
    } else if (parsed.data.accessToken) {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${parsed.data.accessToken}` },
      });
      if (!userRes.ok) {
        return res.status(401).json({ error: 'Google userinfo lookup failed.' });
      }
      const info = (await userRes.json()) as Record<string, string>;
      googleSub = info.sub;
      email = (info.email || '').toLowerCase();
      name = info.name || name;
      picture = info.picture || null;
    }

    if (!googleSub || !email) {
      return res.status(401).json({ error: 'Invalid Google profile payload.' });
    }

    let user = await UserModel.findOne({ $or: [{ googleId: googleSub }, { email }] });
    if (!user) {
      user = await UserModel.create({
        email,
        googleId: googleSub,
        emailVerified: true,
        roles: ['user'],
        accountStatus: 'active',
      });
      await Promise.all([
        ProfileModel.create({
          userId: user._id,
          fullName: name,
          avatarUrl: picture,
          photos: picture ? [picture] : [],
          city: 'Pune',
        }),
        NotificationPrefModel.create({ userId: user._id }),
      ]);
    } else {
      if (user.accountStatus !== 'active') {
        return res.status(403).json({ error: 'Account is suspended or deleted.' });
      }
      if (!user.googleId) {
        user.googleId = googleSub;
        user.emailVerified = true;
        await user.save();
      }
    }

    const profile = await ProfileModel.findOne({ userId: user._id }).lean();
    const tokens = await issueSessionTokens(user, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });

    return res.json({
      user: {
        id: String(user._id),
        email: user.email,
        roles: user.roles,
      },
      profile,
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/refresh', authRateLimiter, async (req, res, next) => {
  try {
    const raw = String(req.body?.refreshToken || '');
    const [sessionId, secret] = raw.split('.');
    if (!sessionId || !secret) {
      return res.status(401).json({ error: 'Invalid refresh token.' });
    }

    const session = await SessionModel.findById(sessionId);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Refresh session expired.' });
    }
    if (session.refreshTokenHash !== hashToken(secret)) {
      session.revokedAt = new Date();
      await session.save();
      return res.status(401).json({ error: 'Refresh token mismatch — session revoked.' });
    }

    const user = await UserModel.findById(session.userId).lean();
    if (!user || user.accountStatus !== 'active') {
      return res.status(403).json({ error: 'Account unavailable.' });
    }

    // Rotate refresh token
    session.revokedAt = new Date();
    await session.save();

    const tokens = await issueSessionTokens(user, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });

    return res.json(tokens);
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await SessionModel.updateOne(
      { _id: req.auth!.sessionId },
      { $set: { revokedAt: new Date() } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [user, profile, dateProfile] = await Promise.all([
      UserModel.findById(req.auth!.userId).select('-passwordHash').lean(),
      ProfileModel.findOne({ userId: req.auth!.userId }).lean(),
      DateProfileModel.findOne({ userId: req.auth!.userId }).lean(),
    ]);
    return res.json({ user, profile, dateProfile });
  } catch (err) {
    return next(err);
  }
});

authRouter.delete('/account', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    await Promise.all([
      SessionModel.updateMany({ userId }, { $set: { revokedAt: new Date() } }),
      DeviceTokenModel.deleteMany({ userId }),
      NotificationPrefModel.deleteMany({ userId }),
      NotificationModel.deleteMany({ userId }),
      ProfileModel.deleteMany({ userId }),
      DateProfileModel.deleteMany({ userId }),
      PlanMembershipModel.deleteMany({ userId }),
      DateInterestModel.deleteMany({ $or: [{ fromUserId: userId }, { toUserId: userId }] }),
      UserBlockModel.deleteMany({ $or: [{ blockerId: userId }, { blockedId: userId }] }),
      UserModel.updateOne(
        { _id: userId },
        {
          $set: {
            accountStatus: 'deleted',
            deletedAt: new Date(),
          },
          $unset: {
            email: 1,
            phone: 1,
            googleId: 1,
            passwordHash: 1,
          },
        }
      ),
    ]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});
