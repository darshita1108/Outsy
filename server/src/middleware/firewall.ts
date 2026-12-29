import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env';
import { SessionModel, UserModel } from '../models';

export interface AuthContext {
  userId: string;
  sessionId: string;
  roles: string[];
  email?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      requestId?: string;
    }
  }
}

/**
 * Recursively strips MongoDB operator keys (`$...` or keys containing `.`)
 * from incoming request payloads to block NoSQL injection attacks at the firewall.
 */
export function sanitizeNoSql(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map(sanitizeNoSql);
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = sanitizeNoSql(v);
    }
    return out;
  }
  return input;
}

export function noSqlSanitizer(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeNoSql(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeNoSql(req.query) as Request['query'];
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeNoSql(req.params) as Request['params'];
  }
  next();
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const id = req.headers['x-request-id']?.toString() || crypto.randomUUID();
  req.requestId = id;
  res.setHeader('x-request-id', id);
  next();
}

export const securityHeaders = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export const strictCors = cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (!env.isProd) return callback(null, true);
    if (env.corsOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`Origin ${origin} blocked by OUTSY CORS firewall`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id'],
});

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes.' },
});

export const writeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded for write actions. Please wait a moment.' },
});

export function signAccessToken(payload: AuthContext): string {
  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessTtl as jwt.SignOptions['expiresIn'],
    issuer: 'outsy-auth-firewall',
    audience: 'outsy-app',
  });
}

export function verifyAccessToken(token: string): AuthContext {
  const decoded = jwt.verify(token, env.jwtAccessSecret, {
    issuer: 'outsy-auth-firewall',
    audience: 'outsy-app',
  }) as AuthContext;
  return decoded;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const token = header.slice(7).trim();
    const ctx = verifyAccessToken(token);

    // Verify session is not revoked and user is active
    const [session, user] = await Promise.all([
      SessionModel.findById(ctx.sessionId).select('revokedAt expiresAt').lean(),
      UserModel.findById(ctx.userId).select('accountStatus roles email').lean(),
    ]);

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    }
    if (!user || user.accountStatus !== 'active') {
      return res.status(403).json({ error: 'Account is suspended or deleted.' });
    }

    req.auth = {
      userId: ctx.userId,
      sessionId: ctx.sessionId,
      roles: user.roles ?? ['user'],
      email: user.email ?? null,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      const ctx = verifyAccessToken(header.slice(7).trim());
      req.auth = ctx;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const roles = req.auth?.roles ?? [];
  if (!roles.some((r) => ['super_admin', 'moderator', 'support_admin'].includes(r))) {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }
  return next();
}

export function firewallErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err.message?.includes('CORS firewall')) {
    return res.status(403).json({ error: err.message });
  }
  console.error('[OUTSY Firewall Error]', err);
  return res.status(500).json({
    error: env.isProd ? 'Internal server error' : err.message || 'Internal server error',
  });
}
