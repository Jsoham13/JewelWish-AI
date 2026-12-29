import { Router } from 'express';
import { z } from 'zod';
import { CallStatus } from '@prisma/client';
import type { GreetingOccasion, SupportedLanguage } from '@jewelwish/shared';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';
import { aiProvider, sttProvider, ttsProvider, voiceProvider } from '../../integrations';

export const voiceRouter = Router();

voiceRouter.use(requireAuth);

const simulateCallSchema = z.object({
  customerId: z.string().uuid(),
  language: z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']).optional(),
  occasion: z.enum(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'PROMOTIONAL']).default('BIRTHDAY'),
  offerId: z.string().uuid().nullable().optional(),
  includeRates: z.boolean().default(true),
});

voiceRouter.get(
  '/config',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.tenantId! },
      select: { exotelCallerId: true, simulationMode: true },
    });

    sendSuccess(res, {
      mode: voiceProvider.isSimulated ? 'SIMULATION_ONLY' : 'LIVE',
      activeProvider: voiceProvider.name,
      exotelCallerId: tenant?.exotelCallerId ?? null,
      liveFlagEnabled: env.ENABLE_LIVE_VOICE,
      exotelCredentialsConfigured: Boolean(
        env.EXOTEL_ACCOUNT_SID && env.EXOTEL_API_KEY && env.EXOTEL_API_TOKEN,
      ),
      sttProvider: sttProvider.name,
      ttsProvider: ttsProvider.name,
      notice:
        'All outbound calls are safely simulated in Stage 1 MVP. No real telephone calls are placed.',
    });
  }),
);

voiceRouter.get(
  '/calls',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const language = typeof req.query.language === 'string' ? req.query.language : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: any = { tenantId: req.tenantId! };
    if (status && ['COMPLETED', 'NO_ANSWER', 'FAILED', 'SKIPPED_NO_CONSENT', 'QUEUED', 'SIMULATED_RINGING'].includes(status)) {
      where.status = status;
    }
    if (language && ['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn'].includes(language)) {
      where.language = language;
    }
    if (search) {
      where.customer = {
        fullName: { contains: search, mode: 'insensitive' },
      };
    }

    const calls = await prisma.call.findMany({
      where,
      include: {
        customer: { select: { id: true, fullName: true, mobileNumber: true } },
        campaign: { select: { id: true, name: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    sendSuccess(res, calls);
  }),
);

voiceRouter.post(
  '/simulate-call',
  validate({ body: simulateCallSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body as z.infer<typeof simulateCallSchema>;

    const [tenant, customer] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId } }),
      prisma.customer.findFirst({ where: { id: body.customerId, tenantId } }),
    ]);

    if (!tenant) throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
    if (!customer) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');

    if (!customer.voiceConsent || customer.status === 'OPTED_OUT') {
      throw new AppError(
        400,
        'NO_VOICE_CONSENT',
        `${customer.fullName} has not opted in for voice calls. Update consent first before simulating a call.`,
      );
    }

    const offer = body.offerId
      ? await prisma.offer.findFirst({ where: { id: body.offerId, tenantId } })
      : null;

    const latestRate = body.includeRates
      ? await prisma.storeRate.findFirst({
          where: { tenantId },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        })
      : null;

    const language = (body.language ?? customer.preferredLanguage ?? 'en') as SupportedLanguage;
    const offerSummary = offer
      ? `${offer.name}${offer.promoCode ? ` (code ${offer.promoCode})` : ''}.`
      : undefined;

    const aiScript = await aiProvider.generateGreeting({
      customerName: customer.fullName,
      storeName: tenant.name,
      occasion: body.occasion as GreetingOccasion,
      language,
      offerSummary,
      gold22kRate: latestRate ? Number(latestRate.gold22kPerGram) : undefined,
      silverRate: latestRate ? Number(latestRate.silverPerGram) : undefined,
      isSampleRate: latestRate?.isSampleRate ?? true,
    });

    const callResult = await voiceProvider.placeOutboundCall({
      tenantId,
      customerName: customer.fullName,
      phoneNumber: customer.mobileNumber,
      storeName: tenant.name,
      language,
      occasion: body.occasion,
      scriptSummary: aiScript.voiceScript,
      offerSummary,
      gold22kRate: latestRate ? Number(latestRate.gold22kPerGram) : undefined,
    });

    const callRecord = await prisma.call.create({
      data: {
        tenantId,
        customerId: customer.id,
        provider: callResult.provider,
        externalCallId: callResult.externalCallId,
        isSimulated: true,
        status: callResult.status as CallStatus,
        language,
        durationSeconds: callResult.durationSeconds,
        scriptSummary: aiScript.voiceScript,
        transcript: callResult.transcript as any,
        startedAt: callResult.startedAt,
        endedAt: callResult.endedAt,
      },
      include: {
        customer: { select: { id: true, fullName: true, mobileNumber: true } },
      },
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'VOICE_CALL_SIMULATED',
      entityType: 'Call',
      entityId: callRecord.id,
      metadata: { customerName: customer.fullName, language, status: callRecord.status },
      ipAddress: req.ip,
    });

    sendSuccess(res, callRecord, 201);
  }),
);
