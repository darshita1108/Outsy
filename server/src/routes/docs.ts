import { Router } from 'express';

export const docsRouter = Router();

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'OUTSY Production API',
    version: '1.0.0',
    description: 'MongoDB Atlas + OUTSY Auth Firewall + Real-time Socket.io & Expo Push Notification API',
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': { get: { tags: ['System'], summary: 'Server & MongoDB health check', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/register': { post: { tags: ['Auth'], summary: 'Register with email & password', security: [], responses: { 201: { description: 'Created' } } } },
    '/api/auth/login': { post: { tags: ['Auth'], summary: 'Login with email & password', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/google': { post: { tags: ['Auth'], summary: 'Sign in with Google accessToken', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate JWT access & refresh tokens', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/me': { get: { tags: ['Auth'], summary: 'Current user & profile', responses: { 200: { description: 'OK' } } } },
    '/api/auth/forgot-password': { post: { tags: ['Auth'], summary: 'Request password reset code', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/reset-password': { post: { tags: ['Auth'], summary: 'Confirm password reset with code', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/auth/account': { delete: { tags: ['Auth'], summary: 'Delete current account & revoke sessions', responses: { 200: { description: 'OK' } } } },
    '/api/profiles/me': {
      get: { tags: ['Profiles'], summary: 'Get my profile', responses: { 200: { description: 'OK' } } },
      put: { tags: ['Profiles'], summary: 'Update onboarding/profile', responses: { 200: { description: 'OK' } } },
    },
    '/api/profiles/{userId}': { get: { tags: ['Profiles'], summary: 'Get public profile', responses: { 200: { description: 'OK' } } } },
    '/api/plans': {
      get: { tags: ['Plans'], summary: 'Explore plans (social/date)', responses: { 200: { description: 'OK' } } },
      post: { tags: ['Plans'], summary: 'Create a new plan', responses: { 201: { description: 'Created' } } },
    },
    '/api/plans/mine/buckets': { get: { tags: ['Plans'], summary: 'Created, joined, pending, saved buckets', responses: { 200: { description: 'OK' } } } },
    '/api/plans/{id}': {
      get: { tags: ['Plans'], summary: 'Get plan detail', responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Plans'], summary: 'Edit plan (host only)', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Plans'], summary: 'Delete plan (host only)', responses: { 200: { description: 'OK' } } },
    },
    '/api/plans/{id}/action': { post: { tags: ['Plans'], summary: 'Join, skip, interest, or withdraw', responses: { 200: { description: 'OK' } } } },
    '/api/plans/{id}/cancel': { post: { tags: ['Plans'], summary: 'Cancel plan & notify guests', responses: { 200: { description: 'OK' } } } },
    '/api/plans/requests/{requestId}': { patch: { tags: ['Plans'], summary: 'Accept or decline join request', responses: { 200: { description: 'OK' } } } },
    '/api/messages/conversations': { get: { tags: ['Messages'], summary: 'List user conversations', responses: { 200: { description: 'OK' } } } },
    '/api/messages/conversations/{id}/messages': {
      get: { tags: ['Messages'], summary: 'Get chat messages', responses: { 200: { description: 'OK' } } },
      post: { tags: ['Messages'], summary: 'Send chat message', responses: { 201: { description: 'Created' } } },
    },
    '/api/notifications': { get: { tags: ['Notifications'], summary: 'List notifications', responses: { 200: { description: 'OK' } } } },
    '/api/notifications/devices': { post: { tags: ['Notifications'], summary: 'Register Expo push token', responses: { 200: { description: 'OK' } } } },
    '/api/notifications/test': { post: { tags: ['Notifications'], summary: 'Send test notification to self', responses: { 200: { description: 'OK' } } } },
    '/api/media/signed-url': { post: { tags: ['Media'], summary: 'Get S3/R2 or local upload URL', responses: { 200: { description: 'OK' } } } },
    '/api/social/saved': { get: { tags: ['Social'], summary: 'Get saved items', responses: { 200: { description: 'OK' } } } },
    '/api/social/events': { get: { tags: ['Social'], summary: 'List upcoming events', security: [], responses: { 200: { description: 'OK' } } } },
    '/api/expenses/groups': { get: { tags: ['Expenses'], summary: 'List expense groups', responses: { 200: { description: 'OK' } } } },
    '/api/date/preferences': {
      get: { tags: ['Date'], summary: 'Get Date preferences', responses: { 200: { description: 'OK' } } },
      put: { tags: ['Date'], summary: 'Save Date preferences', responses: { 200: { description: 'OK' } } },
    },
    '/api/date/matches': { get: { tags: ['Date'], summary: 'List Date matches', responses: { 200: { description: 'OK' } } } },
  },
};

docsRouter.get('/', (_req, res) => {
  res.redirect('/docs');
});

docsRouter.get('/openapi.json', (_req, res) => {
  res.json(openApiSpec);
});

docsRouter.get('/docs', (_req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https:;"
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>OUTSY API Docs (Swagger)</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      SwaggerUIBundle({ url: '/openapi.json', dom_id: '#swagger-ui' });
    };
  </script>
</body>
</html>`);
});
