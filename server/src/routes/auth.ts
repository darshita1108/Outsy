import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { sendTransactionalEmail } from '../services/emailService';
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
  OtpTokenModel,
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

authRouter.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const newPassword = String(req.body?.password || '');
    if (newPassword.length < 8 || newPassword.length > 72) {
      return res.status(400).json({ error: 'Password must be 8–72 characters.' });
    }
    const user = await UserModel.findById(req.auth!.userId);
    if (!user || user.accountStatus !== 'active') {
      return res.status(404).json({ error: 'Account not found.' });
    }
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();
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

authRouter.get('/providers', (_req, res) => {
  return res.json({
    email: true,
    google: Boolean(env.googleClientIds.length),
    phone: Boolean(env.twilio.verifySid || Object.keys(env.testPhoneOtps).length),
  });
});

authRouter.post('/magic-link', authRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const rawCode = crypto.randomBytes(24).toString('hex');
    await OtpTokenModel.create({
      identifier: email,
      purpose: 'magic_link',
      codeHash: hashToken(rawCode),
      expiresAt: new Date(Date.now() + 15 * 60_000),
    });
    return res.json({
      ok: true,
      message: 'Check your email for your sign-in link.',
      ...(env.isProd ? {} : { devToken: rawCode }),
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/magic-link/verify', authRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const token = String(req.body?.token || '').trim();
    if (!email || !token) {
      return res.status(400).json({ error: 'Email and verification token are required.' });
    }

    const record = await OtpTokenModel.findOne({
      identifier: email,
      purpose: 'magic_link',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!record || record.codeHash !== hashToken(token)) {
      return res.status(401).json({ error: 'Magic link is invalid or expired.' });
    }

    record.usedAt = new Date();
    await record.save();

    let user = await UserModel.findOne({ email });
    if (!user) {
      user = await UserModel.create({
        email,
        emailVerified: true,
        roles: ['user'],
        accountStatus: 'active',
      });
      await Promise.all([
        ProfileModel.create({ userId: user._id, fullName: email.split('@')[0] || 'OUTSY Member', city: 'Pune' }),
        NotificationPrefModel.create({ userId: user._id }),
      ]);
    } else if (user.accountStatus !== 'active') {
      return res.status(403).json({ error: 'Account is suspended or deleted.' });
    }

    const profile = await ProfileModel.findOne({ userId: user._id }).lean();
    const tokens = await issueSessionTokens(user, { userAgent: req.headers['user-agent'], ip: req.ip });
    return res.json({ user: { id: String(user._id), email: user.email, roles: user.roles }, profile, ...tokens });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/phone/otp', authRateLimiter, async (req, res, next) => {
  try {
    const phone = String(req.body?.phone || '').trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return res.status(400).json({ error: 'Use international E.164 format, e.g. +919876543210.' });
    }

    if (env.testPhoneOtps[phone]) {
      return res.json({ ok: true, mode: 'test' });
    }

    if (env.twilio.accountSid && env.twilio.authToken && env.twilio.verifySid) {
      const auth = Buffer.from(`${env.twilio.accountSid}:${env.twilio.authToken}`).toString('base64');
      const body = new URLSearchParams({ To: phone, Channel: 'sms' }).toString();
      const twRes = await fetch(
        `https://verify.twilio.com/v2/Services/${env.twilio.verifySid}/Verifications`,
        {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        }
      );
      if (!twRes.ok) {
        return res.status(502).json({ error: 'SMS gateway rejected verification request.' });
      }
      return res.json({ ok: true, mode: 'twilio_verify' });
    }

    return res.status(503).json({
      error: 'SMS delivery is not configured on this server yet. Connect Twilio Verify or use Google / Email sign-in.',
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/phone/verify', authRateLimiter, async (req, res, next) => {
  try {
    const phone = String(req.body?.phone || '').trim();
    const code = String(req.body?.token || '').trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{4,8}$/.test(code)) {
      return res.status(400).json({ error: 'Enter a valid phone number and verification code.' });
    }

    let verified = false;
    if (env.testPhoneOtps[phone]) {
      verified = env.testPhoneOtps[phone] === code;
    } else if (env.twilio.accountSid && env.twilio.authToken && env.twilio.verifySid) {
      const auth = Buffer.from(`${env.twilio.accountSid}:${env.twilio.authToken}`).toString('base64');
      const body = new URLSearchParams({ To: phone, Code: code }).toString();
      const twRes = await fetch(
        `https://verify.twilio.com/v2/Services/${env.twilio.verifySid}/VerificationCheck`,
        {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        }
      );
      if (twRes.ok) {
        const data = (await twRes.json()) as { status?: string };
        verified = data.status === 'approved';
      }
    }

    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired verification code.' });
    }

    let user = await UserModel.findOne({ phone });
    if (!user) {
      user = await UserModel.create({
        phone,
        phoneVerified: true,
        roles: ['user'],
        accountStatus: 'active',
      });
      await Promise.all([
        ProfileModel.create({ userId: user._id, fullName: 'OUTSY Member', city: 'Pune' }),
        NotificationPrefModel.create({ userId: user._id }),
      ]);
    } else if (user.accountStatus !== 'active') {
      return res.status(403).json({ error: 'Account is suspended or deleted.' });
    }

    const profile = await ProfileModel.findOne({ userId: user._id }).lean();
    const tokens = await issueSessionTokens(user, { userAgent: req.headers['user-agent'], ip: req.ip });
    return res.json({ user: { id: String(user._id), phone: user.phone, roles: user.roles }, profile, ...tokens });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const user = await UserModel.findOne({ email, accountStatus: 'active' }).lean();
    if (user) {
      const code = String(crypto.randomInt(100000, 999999));
      await OtpTokenModel.create({
        identifier: email,
        purpose: 'password_reset',
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + 15 * 60_000),
      });
      await sendTransactionalEmail({
        to: email,
        subject: 'Your OUTSY password reset code',
        text: `Your OUTSY password reset code is: ${code}. It expires in 15 minutes.`,
      });
      return res.json({
        ok: true,
        message: 'If an account exists, a reset code has been sent.',
        ...(env.isProd ? {} : { devCode: code }),
      });
    }
    return res.json({ ok: true, message: 'If an account exists, a reset code has been sent.' });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !code || newPassword.length < 8) {
      return res.status(400).json({ error: 'Email, valid reset code, and 8+ char password are required.' });
    }

    const record = await OtpTokenModel.findOne({
      identifier: email,
      purpose: 'password_reset',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!record || record.codeHash !== hashToken(code)) {
      return res.status(401).json({ error: 'Invalid or expired reset code.' });
    }

    record.usedAt = new Date();
    await record.save();

    const user = await UserModel.findOne({ email, accountStatus: 'active' });
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();
    await SessionModel.updateMany({ userId: user._id }, { $set: { revokedAt: new Date() } });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// HTTPS OAuth callback bridge for mobile (Expo Go exp:// & standalone outsy://)
authRouter.get('/google/callback', (_req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OUTSY Sign-In</title></head>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#FAF6F1;color:#242120;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
  <div style="text-align:center;padding:24px;max-width:360px">
    <h2 style="margin-bottom:8px">Completing OUTSY sign-in…</h2>
    <p id="msg" style="color:#6E6762;margin-bottom:20px">Returning to the app…</p>
    <a id="openBtn" href="#" style="display:inline-block;background:#E86A33;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Open OUTSY App →</a>
  </div>
  <script>
    (function () {
      var hash = window.location.hash || '';
      var params = new URLSearchParams(hash.replace(/^#/, ''));
      var state = params.get('state') || new URLSearchParams(window.location.search).get('state') || 'outsy://auth/callback';
      var allowed = /^(exp|exps|outsy):\\/\\//i.test(state) || /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)/i.test(state);
      var target = allowed ? state : 'outsy://auth/callback';
      var sep = target.indexOf('#') === -1 ? '#' : '&';
      var dest = target + (hash ? sep + hash.replace(/^#/, '') : window.location.search);
      var btn = document.getElementById('openBtn');
      if (btn) btn.href = dest;
      window.location.replace(dest);
    })();
  </script>
</body>
</html>`);
});
