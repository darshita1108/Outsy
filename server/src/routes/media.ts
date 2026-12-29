import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import express from 'express';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { createSignedUploadUrl, LOCAL_UPLOAD_DIR } from '../services/mediaService';

export const mediaRouter = Router();

const signedSchema = z.object({
  folder: z.enum(['avatars', 'plans', 'voice', 'chat']),
  contentType: z.string().min(3).max(100),
  ext: z.string().min(1).max(10),
});

mediaRouter.post('/signed-url', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = signedSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid media upload request.' });
    }
    const result = await createSignedUploadUrl({
      userId: req.auth!.userId,
      ...parsed.data,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// Local disk upload fallback for development when S3/R2 is not configured
mediaRouter.put(
  '/upload',
  requireAuth,
  express.raw({ type: '*/*', limit: '15mb' }),
  async (req, res, next) => {
    try {
      const key = String(req.query.key || '');
      if (!key || key.includes('..') || !key.includes(`/${req.auth!.userId}/`)) {
        return res.status(403).json({ error: 'Invalid upload key.' });
      }
      const target = path.join(LOCAL_UPLOAD_DIR, key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, req.body as Buffer);
      return res.json({ ok: true, publicUrl: `/uploads/${key}` });
    } catch (err) {
      return next(err);
    }
  }
);
