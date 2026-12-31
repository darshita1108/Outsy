import http from 'http';
import express from 'express';
import { Server as SocketServer } from 'socket.io';
import mongoose from 'mongoose';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/db';
import {
  firewallErrorHandler,
  globalRateLimiter,
  noSqlSanitizer,
  requestIdMiddleware,
  securityHeaders,
  strictCors,
  verifyAccessToken,
} from './middleware/firewall';
import { authRouter } from './routes/auth';
import { profilesRouter } from './routes/profiles';
import { plansRouter } from './routes/plans';
import { messagesRouter } from './routes/messages';
import { notificationsRouter } from './routes/notifications';
import { mediaRouter } from './routes/media';
import { socialRouter } from './routes/social';
import { expensesRouter } from './routes/expenses';
import { dateRouter } from './routes/date';
import { docsRouter } from './routes/docs';
import { attachNotificationSocket } from './services/notificationService';
import { LOCAL_UPLOAD_DIR } from './services/mediaService';

export function createApp() {
  const app = express();

  // 1. OUTSY Security Firewall Layer
  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(securityHeaders);
  app.use(strictCors);
  app.use(globalRateLimiter);
  app.use(express.json({ limit: '1mb' }));
  app.use(noSqlSanitizer);

  // Local media dev static serving
  app.use('/uploads', express.static(LOCAL_UPLOAD_DIR));

  // Health probe
  app.get('/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      ok: dbReady,
      service: 'outsy-server',
      database: dbReady ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Application Routers & Swagger Docs
  app.use('/', docsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/profiles', profilesRouter);
  app.use('/api/plans', plansRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/social', socialRouter);
  app.use('/api/expenses', expensesRouter);
  app.use('/api/date', dateRouter);

  // 3. Firewall Error Handler
  app.use(firewallErrorHandler);

  return app;
}

async function start() {
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  const io = new SocketServer(server, {
    cors: {
      origin: env.isProd ? env.corsOrigins : '*',
      credentials: true,
    },
  });

  // Socket.io Auth Firewall
  io.use((socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token || '');
      if (!token) return next(new Error('Unauthorized'));
      const ctx = verifyAccessToken(token);
      (socket as any).userId = ctx.userId;
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = (socket as any).userId as string;
    socket.join(`user:${userId}`);
  });

  attachNotificationSocket(io);

  server.listen(env.port, () => {
    console.log(`[OUTSY Server] Listening on http://127.0.0.1:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('[OUTSY Server] Fatal startup error:', err);
    process.exit(1);
  });
}
