import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimit.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { authRouter } from './modules/auth/auth.routes';
import { tenantRouter } from './modules/tenant/tenant.routes';
import { customersRouter } from './modules/customers/customers.routes';
import { ratesRouter } from './modules/rates/rates.routes';
import { offersRouter } from './modules/offers/offers.routes';
import { campaignsRouter } from './modules/campaigns/campaigns.routes';
import { greetingsRouter } from './modules/greetings/greetings.routes';
import { voiceRouter } from './modules/voice/voice.routes';
import { whatsappRouter } from './modules/whatsapp/whatsapp.routes';
import { whatsappWebhookRouter } from './modules/whatsapp/webhook.routes';
import { billingRouter } from './modules/billing/billing.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, env.NODE_ENV !== 'production');
      },
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '2mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'jewelwish-ai-backend',
      status: 'ok',
      mode: {
        liveVoice: env.ENABLE_LIVE_VOICE,
        liveWhatsApp: env.ENABLE_LIVE_WHATSAPP,
        liveAI: env.ENABLE_LIVE_AI,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Lightweight API endpoint catalog
  app.get('/api/v1/docs', (_req, res) => {
    res.json({
      name: 'JewelWish AI REST API',
      version: '1.0.0',
      auth: 'Bearer JWT token or HttpOnly cookie (jewelwish_token)',
      endpoints: {
        auth: ['POST /api/v1/auth/login', 'POST /api/v1/auth/register', 'GET /api/v1/auth/me', 'POST /api/v1/auth/logout'],
        tenant: ['GET /api/v1/tenant', 'PATCH /api/v1/tenant', 'GET /api/v1/tenant/users', 'GET /api/v1/tenant/audit-logs'],
        customers: ['GET /api/v1/customers', 'POST /api/v1/customers', 'GET /api/v1/customers/:id', 'PATCH /api/v1/customers/:id', 'DELETE /api/v1/customers/:id', 'POST /api/v1/customers/:id/opt-out', 'POST /api/v1/customers/import-csv'],
        rates: ['GET /api/v1/rates', 'POST /api/v1/rates'],
        offers: ['GET /api/v1/offers', 'POST /api/v1/offers', 'PATCH /api/v1/offers/:id', 'DELETE /api/v1/offers/:id'],
        campaigns: ['GET /api/v1/campaigns', 'GET /api/v1/campaigns/eligible-customers', 'POST /api/v1/campaigns', 'GET /api/v1/campaigns/:id', 'POST /api/v1/campaigns/:id/preview', 'POST /api/v1/campaigns/:id/execute', 'DELETE /api/v1/campaigns/:id'],
        greetings: ['GET /api/v1/greetings/templates', 'GET /api/v1/greetings', 'POST /api/v1/greetings/generate', 'GET /api/v1/greetings/:id/download', 'DELETE /api/v1/greetings/:id'],
        voice: ['GET /api/v1/voice/config', 'GET /api/v1/voice/calls', 'POST /api/v1/voice/simulate-call'],
        whatsapp: ['GET /api/v1/whatsapp/status', 'PATCH /api/v1/whatsapp/config', 'GET /api/v1/whatsapp/templates', 'GET /api/v1/whatsapp/messages', 'POST /api/v1/whatsapp/simulate-send'],
        analytics: ['GET /api/v1/analytics/overview', 'GET /api/v1/analytics/detailed'],
      },
    });
  });

  // Public Meta WhatsApp Cloud API Webhook (verified via verify_token & X-Hub-Signature-256)
  app.use('/api/v1/webhooks/whatsapp', whatsappWebhookRouter);

  app.use('/api/v1', apiRateLimiter);

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/tenant', tenantRouter);
  app.use('/api/v1/customers', customersRouter);
  app.use('/api/v1/rates', ratesRouter);
  app.use('/api/v1/offers', offersRouter);
  app.use('/api/v1/campaigns', campaignsRouter);
  app.use('/api/v1/greetings', greetingsRouter);
  app.use('/api/v1/voice', voiceRouter);
  app.use('/api/v1/whatsapp', whatsappRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/analytics', analyticsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
