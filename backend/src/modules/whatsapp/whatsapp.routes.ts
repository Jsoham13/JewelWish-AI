import { Router } from 'express';
import { z } from 'zod';
import {
  ConsentAction,
  ConsentChannel,
  CustomerStatus,
  MessageChannel,
  MessageStatus,
  UserRole,
} from '@prisma/client';
import { WHATSAPP_TEMPLATES, type SupportedLanguage } from '@jewelwish/shared';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import {
  decryptSecret,
  encryptSecret,
  generateVerifyToken,
  maskSecretTail,
} from '../../lib/crypto';
import { assertWhatsAppQuota, getTenantSubscriptionUsage, incrementWhatsAppUsage } from '../../lib/quota';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth, requireRole } from '../../middleware/auth.middleware';
import {
  MetaWhatsAppCloudProvider,
  resolveWhatsAppProviderForTenant,
} from '../../integrations/whatsapp/whatsapp.adapter';

export const whatsappRouter = Router();

whatsappRouter.use(requireAuth);

const configSchema = z.object({
  whatsappBusinessId: z.string().trim().max(100).nullable().optional(),
  whatsappPhoneId: z.string().trim().max(100).nullable().optional(),
  whatsappDisplayName: z.string().trim().max(120).nullable().optional(),
  whatsappAccessToken: z.string().trim().max(600).optional(),
  clearAccessToken: z.boolean().optional(),
  whatsappWebhookSecret: z.string().trim().max(240).optional(),
  whatsappVerifyToken: z.string().trim().min(6).max(120).optional(),
  whatsappLiveEnabled: z.boolean().optional(),
  whatsappAutoDailyBirthday: z.boolean().optional(),
  whatsappAutoSendHourIst: z.coerce.number().int().min(7).max(21).optional(),
});

const sendMessageSchema = z.object({
  customerId: z.string().uuid(),
  templateName: z.string().trim().optional(),
  templateVariables: z.array(z.string()).optional(),
  language: z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']).optional(),
  body: z.string().trim().min(4).max(1000),
  mediaAssetId: z.string().uuid().nullable().optional(),
});

const testWebhookSchema = z.object({
  action: z.enum(['DELIVERY_READ', 'CUSTOMER_STOP']),
  messageId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
});

whatsappRouter.get(
  '/status',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    let tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        whatsappBusinessId: true,
        whatsappPhoneId: true,
        whatsappDisplayName: true,
        whatsappAccessTokenEnc: true,
        whatsappWebhookSecretEnc: true,
        whatsappVerifyToken: true,
        whatsappLiveEnabled: true,
        whatsappAutoDailyBirthday: true,
        whatsappAutoSendHourIst: true,
        simulationMode: true,
      },
    });

    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
    }

    // Auto-provision a unique verify token for the tenant if absent
    let verifyToken = tenant.whatsappVerifyToken;
    if (!verifyToken) {
      verifyToken = generateVerifyToken();
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { whatsappVerifyToken: verifyToken },
      });
    }

    const decryptedToken = decryptSecret(tenant.whatsappAccessTokenEnc);
    const hasAccessToken = Boolean(decryptedToken || env.WHATSAPP_ACCESS_TOKEN);
    const provider = resolveWhatsAppProviderForTenant(tenant);
    const quota = await getTenantSubscriptionUsage(tenantId);
    const webhookUrl = `${env.PUBLIC_API_URL.replace(/\/$/, '')}/api/v1/webhooks/whatsapp`;

    sendSuccess(res, {
      connectionStatus: provider.isSimulated ? 'MOCK_CONNECTED' : 'LIVE_ENABLED',
      activeProvider: provider.name,
      mode: provider.isSimulated ? 'SIMULATION_ONLY' : 'LIVE',
      whatsappLiveEnabled: tenant.whatsappLiveEnabled,
      metaCredentialsConfigured: Boolean(hasAccessToken && (tenant.whatsappPhoneId || env.WHATSAPP_PHONE_NUMBER_ID)),
      hasAccessToken,
      accessTokenHint: decryptedToken ? maskSecretTail(decryptedToken) : env.WHATSAPP_ACCESS_TOKEN ? maskSecretTail(env.WHATSAPP_ACCESS_TOKEN) : null,
      hasWebhookSecret: Boolean(tenant.whatsappWebhookSecretEnc || env.WHATSAPP_APP_SECRET),
      verifyToken,
      webhookUrl,
      apiVersion: env.WHATSAPP_API_VERSION,
      autoDailyBirthday: tenant.whatsappAutoDailyBirthday,
      autoSendHourIst: tenant.whatsappAutoSendHourIst,
      quota,
      businessAccount: {
        businessId: tenant.whatsappBusinessId ?? null,
        phoneNumberId: tenant.whatsappPhoneId ?? null,
        displayName: tenant.whatsappDisplayName ?? null,
      },
      notice: provider.isSimulated
        ? 'Using safe Mock WhatsApp Provider. Add your Meta Phone Number ID & Permanent Access Token and toggle Live Mode when ready to send real messages.'
        : 'LIVE Meta WhatsApp Cloud API mode is active for this store. Outbound messages will deliver to real customer WhatsApp numbers.',
    });
  }),
);

whatsappRouter.patch(
  '/config',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ body: configSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body as z.infer<typeof configSchema>;

    const existing = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        whatsappPhoneId: true,
        whatsappAccessTokenEnc: true,
      },
    });
    if (!existing) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
    }

    const nextPhoneId =
      body.whatsappPhoneId !== undefined ? body.whatsappPhoneId : existing.whatsappPhoneId;
    const nextTokenEnc = body.clearAccessToken
      ? null
      : body.whatsappAccessToken && body.whatsappAccessToken.length > 0
        ? encryptSecret(body.whatsappAccessToken)
        : existing.whatsappAccessTokenEnc;

    if (body.whatsappLiveEnabled === true) {
      const resolvedToken = decryptSecret(nextTokenEnc) || env.WHATSAPP_ACCESS_TOKEN;
      const resolvedPhoneId = nextPhoneId || env.WHATSAPP_PHONE_NUMBER_ID;
      if (!resolvedToken || !resolvedPhoneId) {
        throw new AppError(
          400,
          'MISSING_META_CREDENTIALS',
          'Add both a Meta Phone Number ID and Permanent Access Token before enabling Live WhatsApp Mode.',
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (body.whatsappBusinessId !== undefined) updateData.whatsappBusinessId = body.whatsappBusinessId;
    if (body.whatsappPhoneId !== undefined) updateData.whatsappPhoneId = body.whatsappPhoneId;
    if (body.whatsappDisplayName !== undefined) updateData.whatsappDisplayName = body.whatsappDisplayName;
    if (body.clearAccessToken) {
      updateData.whatsappAccessTokenEnc = null;
      updateData.whatsappLiveEnabled = false;
    } else if (body.whatsappAccessToken && body.whatsappAccessToken.length > 0) {
      updateData.whatsappAccessTokenEnc = encryptSecret(body.whatsappAccessToken);
    }
    if (body.whatsappWebhookSecret && body.whatsappWebhookSecret.length > 0) {
      updateData.whatsappWebhookSecretEnc = encryptSecret(body.whatsappWebhookSecret);
    }
    if (body.whatsappVerifyToken !== undefined) updateData.whatsappVerifyToken = body.whatsappVerifyToken;
    if (body.whatsappLiveEnabled !== undefined) updateData.whatsappLiveEnabled = body.whatsappLiveEnabled;
    if (body.whatsappAutoDailyBirthday !== undefined) {
      updateData.whatsappAutoDailyBirthday = body.whatsappAutoDailyBirthday;
    }
    if (body.whatsappAutoSendHourIst !== undefined) {
      updateData.whatsappAutoSendHourIst = body.whatsappAutoSendHourIst;
    }

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: updateData,
      select: {
        whatsappBusinessId: true,
        whatsappPhoneId: true,
        whatsappDisplayName: true,
        whatsappVerifyToken: true,
        whatsappLiveEnabled: true,
        whatsappAutoDailyBirthday: true,
        whatsappAutoSendHourIst: true,
        whatsappAccessTokenEnc: true,
      },
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'WHATSAPP_CONFIG_UPDATED',
      entityType: 'Tenant',
      entityId: tenantId,
      metadata: {
        updatedFields: Object.keys(body).filter((k) => k !== 'whatsappAccessToken' && k !== 'whatsappWebhookSecret'),
        tokenUpdated: Boolean(body.whatsappAccessToken),
        whatsappLiveEnabled: updated.whatsappLiveEnabled,
      },
      ipAddress: req.ip,
    });

    const decrypted = decryptSecret(updated.whatsappAccessTokenEnc);
    sendSuccess(res, {
      whatsappBusinessId: updated.whatsappBusinessId,
      whatsappPhoneId: updated.whatsappPhoneId,
      whatsappDisplayName: updated.whatsappDisplayName,
      whatsappVerifyToken: updated.whatsappVerifyToken,
      whatsappLiveEnabled: updated.whatsappLiveEnabled,
      whatsappAutoDailyBirthday: updated.whatsappAutoDailyBirthday,
      whatsappAutoSendHourIst: updated.whatsappAutoSendHourIst,
      hasAccessToken: Boolean(decrypted),
      accessTokenHint: maskSecretTail(decrypted),
    });
  }),
);

whatsappRouter.post(
  '/verify-connection',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.tenantId! },
      select: {
        whatsappPhoneId: true,
        whatsappAccessTokenEnc: true,
      },
    });

    const token = decryptSecret(tenant?.whatsappAccessTokenEnc) || env.WHATSAPP_ACCESS_TOKEN;
    const phoneId = tenant?.whatsappPhoneId || env.WHATSAPP_PHONE_NUMBER_ID;

    if (!token || !phoneId) {
      sendSuccess(res, {
        ok: false,
        error: 'Save a Meta Phone Number ID and Permanent Access Token first to test live connectivity.',
      });
      return;
    }

    const metaProvider = new MetaWhatsAppCloudProvider(token, phoneId, env.WHATSAPP_API_VERSION);
    const result = await metaProvider.verifyConnection();
    sendSuccess(res, result);
  }),
);

whatsappRouter.get(
  '/templates',
  asyncHandler(async (_req, res) => {
    sendSuccess(res, WHATSAPP_TEMPLATES);
  }),
);

whatsappRouter.get(
  '/messages',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: any = { tenantId: req.tenantId! };
    if (
      status &&
      ['QUEUED', 'SIMULATED_SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED_NO_CONSENT'].includes(
        status,
      )
    ) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { body: { contains: search, mode: 'insensitive' } },
        { customer: { fullName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const messages = await prisma.message.findMany({
      where,
      include: {
        customer: { select: { id: true, fullName: true, mobileNumber: true } },
        campaign: { select: { id: true, name: true, type: true } },
        mediaAsset: { select: { id: true, fileName: true, fileSizeBytes: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    sendSuccess(
      res,
      messages.map((m) => ({
        ...m,
        mediaDownloadUrl:
          m.mediaAsset && m.mediaAsset.fileSizeBytes > 0
            ? `/api/v1/greetings/${m.mediaAsset.id}/download`
            : null,
      })),
    );
  }),
);

async function handleSendMessage(req: AuthenticatedRequest, res: any) {
  const tenantId = req.tenantId!;
  const body = req.body as z.infer<typeof sendMessageSchema>;

  const [tenant, customer] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        whatsappLiveEnabled: true,
        whatsappPhoneId: true,
        whatsappAccessTokenEnc: true,
      },
    }),
    prisma.customer.findFirst({
      where: { id: body.customerId, tenantId },
    }),
  ]);

  if (!tenant) throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
  if (!customer) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');

  if (!customer.whatsappConsent || customer.status === 'OPTED_OUT') {
    throw new AppError(
      400,
      'NO_WHATSAPP_CONSENT',
      `${customer.fullName} has not opted in for WhatsApp messages. Update consent first.`,
    );
  }

  let mediaAssetPath: string | null = null;
  if (body.mediaAssetId) {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: body.mediaAssetId, tenantId },
    });
    if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', 'Selected greeting card not found.');
    mediaAssetPath = asset.filePath;
  }

  const provider = resolveWhatsAppProviderForTenant(tenant);
  if (!provider.isSimulated) {
    await assertWhatsAppQuota(tenantId, 1);
  }

  const language = (body.language ?? customer.preferredLanguage ?? 'en') as SupportedLanguage;
  const sendResult = await provider.sendMessage({
    tenantId,
    toPhoneNumber: customer.mobileNumber,
    customerName: customer.fullName,
    body: body.body,
    templateName: body.templateName,
    templateVariables: body.templateVariables,
    language,
    mediaAssetPath,
  });

  if (sendResult.status !== 'FAILED') {
    await incrementWhatsAppUsage(tenantId, 1);
  }

  const msg = await prisma.message.create({
    data: {
      tenantId,
      customerId: customer.id,
      mediaAssetId: body.mediaAssetId ?? null,
      channel: MessageChannel.WHATSAPP,
      direction: 'OUTBOUND',
      provider: sendResult.provider,
      externalMessageId: sendResult.externalMessageId,
      isSimulated: sendResult.isSimulated,
      templateName: body.templateName ?? null,
      language,
      body: body.body,
      status: sendResult.status as MessageStatus,
      sentAt: sendResult.sentAt,
      deliveredAt: sendResult.deliveredAt,
      errorMessage: sendResult.errorMessage ?? null,
      providerRawResponse: (sendResult.rawResponse as any) ?? undefined,
    },
    include: {
      customer: { select: { id: true, fullName: true, mobileNumber: true } },
    },
  });

  await recordAuditLog({
    tenantId,
    userId: req.user!.id,
    action: sendResult.isSimulated ? 'WHATSAPP_MESSAGE_SIMULATED' : 'WHATSAPP_MESSAGE_SENT_LIVE',
    entityType: 'Message',
    entityId: msg.id,
    metadata: {
      customerName: customer.fullName,
      templateName: body.templateName,
      provider: sendResult.provider,
      status: sendResult.status,
    },
    ipAddress: req.ip,
  });

  sendSuccess(res, msg, 201);
}

whatsappRouter.post('/send', validate({ body: sendMessageSchema }), asyncHandler(handleSendMessage));
whatsappRouter.post(
  '/simulate-send',
  validate({ body: sendMessageSchema }),
  asyncHandler(handleSendMessage),
);

/**
 * Local test helper to exercise webhook status updates & STOP auto opt-out
 * without waiting for external Meta webhook traffic.
 */
whatsappRouter.post(
  '/test-webhook',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ body: testWebhookSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { action, messageId, customerId } = req.body as z.infer<typeof testWebhookSchema>;

    if (action === 'DELIVERY_READ') {
      const targetMsg = messageId
        ? await prisma.message.findFirst({ where: { id: messageId, tenantId } })
        : await prisma.message.findFirst({
            where: { tenantId, direction: 'OUTBOUND' },
            orderBy: { createdAt: 'desc' },
          });

      if (!targetMsg) {
        throw new AppError(404, 'MESSAGE_NOT_FOUND', 'No outbound message found to mark as READ.');
      }

      const now = new Date();
      const updated = await prisma.message.update({
        where: { id: targetMsg.id },
        data: {
          status: MessageStatus.READ,
          deliveredAt: targetMsg.deliveredAt ?? now,
          readAt: now,
        },
      });
      sendSuccess(res, { action, message: updated });
      return;
    }

    const customer = customerId
      ? await prisma.customer.findFirst({ where: { id: customerId, tenantId } })
      : await prisma.customer.findFirst({ where: { tenantId, whatsappConsent: true } });

    if (!customer) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'No eligible customer found.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          whatsappConsent: false,
          optedOutAt: new Date(),
          status: !customer.voiceConsent ? CustomerStatus.OPTED_OUT : customer.status,
        },
      });
      await tx.consentRecord.create({
        data: {
          tenantId,
          customerId: customer.id,
          channel: ConsentChannel.WHATSAPP,
          action: ConsentAction.OPT_OUT,
          source: 'WHATSAPP_WEBHOOK_STOP_TEST',
          notes: 'Simulated customer STOP reply via webhook test utility',
        },
      });
      await tx.message.create({
        data: {
          tenantId,
          customerId: customer.id,
          channel: MessageChannel.WHATSAPP,
          direction: 'INBOUND',
          provider: 'mock-webhook',
          externalMessageId: `SIM_INBOUND_STOP_${Date.now()}`,
          isSimulated: true,
          language: customer.preferredLanguage,
          body: 'STOP',
          status: MessageStatus.DELIVERED,
          deliveredAt: new Date(),
        },
      });
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CUSTOMER_WHATSAPP_AUTO_OPT_OUT',
      entityType: 'Customer',
      entityId: customer.id,
      metadata: { simulatedTest: true, keyword: 'STOP' },
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      action,
      customerId: customer.id,
      customerName: customer.fullName,
      whatsappConsent: false,
    });
  }),
);
