import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

function requireSecret(name: string, devFallback: string): string {
  const val = process.env[name]?.trim();
  if (val) return val;
  if (isProd) {
    throw new Error(`[OUTSY Server] Missing required production env var: ${name}`);
  }
  return devFallback;
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  mongodbUri: process.env.MONGODB_URI?.trim() || 'mongodb://127.0.0.1:27017/outsy',
  jwtAccessSecret: requireSecret('JWT_ACCESS_SECRET', 'outsy-dev-access-secret-do-not-use-in-prod-32c'),
  jwtRefreshSecret: requireSecret('JWT_REFRESH_SECRET', 'outsy-dev-refresh-secret-do-not-use-in-prod-32c'),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 30),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:8081,https://darshita1108.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  googleClientIds: (process.env.GOOGLE_CLIENT_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN?.trim() || '',
  s3: {
    endpoint: process.env.S3_ENDPOINT?.trim() || '',
    region: process.env.S3_REGION?.trim() || 'auto',
    bucket: process.env.S3_BUCKET?.trim() || '',
    accessKeyId: process.env.S3_ACCESS_KEY_ID?.trim() || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY?.trim() || '',
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL?.trim() || '',
  },
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || '',
  testPhoneOtps: Object.fromEntries(
    (process.env.TEST_PHONE_OTPS || '+919876543210=123456,+14155550100=123456')
      .split(',')
      .map((pair) => pair.trim().split('='))
      .filter(([p, c]) => p && c)
  ) as Record<string, string>,
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() || '',
    authToken: process.env.TWILIO_AUTH_TOKEN?.trim() || '',
    verifySid: process.env.TWILIO_VERIFY_SERVICE_SID?.trim() || '',
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
    from: process.env.EMAIL_FROM?.trim() || 'OUTSY <no-reply@outsy.app>',
  },
  events: {
    serpApiKey: process.env.SERPAPI_KEY?.trim() || '',
    ticketmasterApiKey: process.env.TICKETMASTER_API_KEY?.trim() || '',
    cacheHours: Number(process.env.EVENTS_CACHE_HOURS || 12),
  },
};

export const isS3Configured = Boolean(
  env.s3.bucket && env.s3.accessKeyId && env.s3.secretAccessKey
);
