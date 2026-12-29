import { Router } from 'express';
import { z } from 'zod';
import {
  CallStatus,
  CampaignChannel,
  CampaignStatus,
  CampaignType,
  MediaAssetType,
  MessageChannel,
  MessageStatus,
  RecipientStatus,
} from '@prisma/client';
import type { GreetingOccasion, SupportedLanguage } from '@jewelwish/shared';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { daysUntilNextOccurrence } from '../../lib/dates';
import { readTenantLogoDataUrl } from '../../lib/logo';
import { assertWhatsAppQuota, incrementWhatsAppUsage } from '../../lib/quota';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';
import { aiProvider, voiceProvider } from '../../integrations';
import { resolveWhatsAppProviderForTenant } from '../../integrations/whatsapp/whatsapp.adapter';
import { greetingRendererService } from '../../integrations/image/greeting-renderer.service';

export const campaignsRouter = Router();

campaignsRouter.use(requireAuth);

const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(140),
  type: z.enum(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'PROMOTIONAL']),
  channel: z.enum(['WHATSAPP', 'VOICE', 'BOTH']).default('BOTH'),
  greetingMessage: z.string().trim().min(5).max(800),
  language: z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']).default('en'),
  offerId: z.string().uuid().nullable().optional(),
  includeRates: z.boolean().default(true),
  includeGreetingCard: z.boolean().default(true),
  templateKey: z.string().trim().default('royal-velvet-gold'),
  scheduledAt: z.string().trim().nullable().optional(),
  customerIds: z.array(z.string().uuid()).min(1, 'Select at least one recipient'),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

function formatOfferLine(offer: any): string {
  if (!offer) return '';
  if (offer.discountType === 'MAKING_CHARGE_PERCENT') {
    return `${offer.name}: ${Number(offer.discountValue)}% off making charges${offer.promoCode ? ` (Code: ${offer.promoCode})` : ''}`;
  }
  if (offer.discountType === 'PERCENTAGE') {
    return `${offer.name}: ${Number(offer.discountValue)}% off${offer.promoCode ? ` (Code: ${offer.promoCode})` : ''}`;
  }
  return `${offer.name}: Flat ₹${Number(offer.discountValue).toLocaleString('en-IN')} off${offer.promoCode ? ` (Code: ${offer.promoCode})` : ''}`;
}

function interpolateMessage(
  template: string,
  vars: { customerName: string; storeName: string; offerText: string; rate22k: string },
): string {
  return template
    .replace(/\{\{customer_name\}\}/gi, vars.customerName)
    .replace(/\{\{store_name\}\}/gi, vars.storeName)
    .replace(/\{\{offer\}\}/gi, vars.offerText)
    .replace(/\{\{gold_22k\}\}/gi, vars.rate22k);
}

campaignsRouter.get(
  '/eligible-customers',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : 'BIRTHDAY';
    const withinDays = Math.min(Math.max(Number(req.query.days ?? 30) || 30, 1), 365);

    const customers = await prisma.customer.findMany({
      where: { tenantId: req.tenantId! },
      orderBy: { fullName: 'asc' },
    });

    const mapped = customers
      .map((c) => ({
        id: c.id,
        fullName: c.fullName,
        mobileNumber: c.mobileNumber,
        preferredLanguage: c.preferredLanguage,
        whatsappConsent: c.whatsappConsent,
        voiceConsent: c.voiceConsent,
        status: c.status,
        daysUntilBirthday: daysUntilNextOccurrence(c.birthday),
        daysUntilAnniversary: daysUntilNextOccurrence(c.anniversaryDate),
      }))
      .filter((c) => {
        if (type === 'BIRTHDAY') {
          return c.daysUntilBirthday !== null && c.daysUntilBirthday <= withinDays;
        }
        if (type === 'ANNIVERSARY') {
          return c.daysUntilAnniversary !== null && c.daysUntilAnniversary <= withinDays;
        }
        return true;
      })
      .sort((a, b) => {
        if (type === 'BIRTHDAY') return (a.daysUntilBirthday ?? 999) - (b.daysUntilBirthday ?? 999);
        if (type === 'ANNIVERSARY') return (a.daysUntilAnniversary ?? 999) - (b.daysUntilAnniversary ?? 999);
        return a.fullName.localeCompare(b.fullName);
      });

    sendSuccess(res, mapped);
  }),
);

campaignsRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const campaigns = await prisma.campaign.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        offer: { select: { id: true, name: true, promoCode: true } },
        recipients: {
          select: {
            status: true,
            voiceStatus: true,
            whatsappStatus: true,
          },
        },
        _count: {
          select: {
            recipients: true,
            calls: true,
            messages: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    sendSuccess(
      res,
      campaigns.map((c) => {
        const completed = c.recipients.filter((r) => r.status === RecipientStatus.COMPLETED).length;
        const skipped = c.recipients.filter(
          (r) => r.status === RecipientStatus.SKIPPED_NO_CONSENT,
        ).length;
        const pending = c.recipients.filter((r) => r.status === RecipientStatus.PENDING).length;
        return {
          id: c.id,
          name: c.name,
          type: c.type,
          status: c.status,
          channel: c.channel,
          isSimulated: c.isSimulated,
          greetingMessage: c.greetingMessage,
          language: c.language,
          includeRates: c.includeRates,
          includeGreetingCard: c.includeGreetingCard,
          templateKey: c.templateKey,
          offer: c.offer,
          scheduledAt: c.scheduledAt,
          executedAt: c.executedAt,
          completedAt: c.completedAt,
          createdAt: c.createdAt,
          stats: {
            totalRecipients: c._count.recipients,
            completed,
            skipped,
            pending,
            callsCount: c._count.calls,
            messagesCount: c._count.messages,
          },
        };
      }),
    );
  }),
);

campaignsRouter.post(
  '/',
  validate({ body: createCampaignSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body as z.infer<typeof createCampaignSchema>;

    if (body.offerId) {
      const offer = await prisma.offer.findFirst({
        where: { id: body.offerId, tenantId },
      });
      if (!offer) {
        throw new AppError(404, 'OFFER_NOT_FOUND', 'Selected offer not found.');
      }
    }

    const validCustomers = await prisma.customer.findMany({
      where: {
        tenantId,
        id: { in: body.customerIds },
      },
      select: { id: true },
    });

    if (validCustomers.length === 0) {
      throw new AppError(400, 'NO_VALID_CUSTOMERS', 'None of the selected customers were found.');
    }

    const created = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.create({
        data: {
          tenantId,
          name: body.name,
          type: body.type as CampaignType,
          status: body.scheduledAt ? CampaignStatus.SCHEDULED : CampaignStatus.DRAFT,
          channel: body.channel as CampaignChannel,
          isSimulated: true,
          greetingMessage: body.greetingMessage,
          language: body.language,
          offerId: body.offerId ?? null,
          includeRates: body.includeRates,
          includeGreetingCard: body.includeGreetingCard,
          templateKey: body.templateKey,
          scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
          createdByUserId: req.user!.id,
        },
      });

      await tx.campaignRecipient.createMany({
        data: validCustomers.map((c) => ({
          tenantId,
          campaignId: campaign.id,
          customerId: c.id,
          status: RecipientStatus.PENDING,
        })),
      });

      return campaign;
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CAMPAIGN_CREATED',
      entityType: 'Campaign',
      entityId: created.id,
      metadata: { name: created.name, type: created.type, recipientCount: validCustomers.length },
      ipAddress: req.ip,
    });

    sendSuccess(res, { ...created, recipientCount: validCustomers.length }, 201);
  }),
);

campaignsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
      include: {
        offer: true,
        recipients: {
          include: {
            customer: {
              select: {
                id: true,
                fullName: true,
                mobileNumber: true,
                preferredLanguage: true,
                whatsappConsent: true,
                voiceConsent: true,
                status: true,
              },
            },
            mediaAsset: {
              select: {
                id: true,
                fileName: true,
                fileSizeBytes: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        calls: {
          orderBy: { createdAt: 'desc' },
          include: { customer: { select: { id: true, fullName: true } } },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          include: { customer: { select: { id: true, fullName: true } } },
        },
      },
    });

    if (!campaign) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    sendSuccess(res, {
      ...campaign,
      offer: campaign.offer
        ? {
            ...campaign.offer,
            discountValue: Number(campaign.offer.discountValue),
            makingChargeDiscount:
              campaign.offer.makingChargeDiscount !== null
                ? Number(campaign.offer.makingChargeDiscount)
                : null,
          }
        : null,
      recipients: campaign.recipients.map((r) => ({
        ...r,
        downloadUrl: r.mediaAsset && r.mediaAsset.fileSizeBytes > 0
          ? `/api/v1/greetings/${r.mediaAsset.id}/download`
          : null,
      })),
    });
  }),
);

campaignsRouter.post(
  '/:id/preview',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, tenantId },
      include: {
        tenant: true,
        offer: true,
        recipients: {
          include: { customer: true },
          take: 5,
        },
      },
    });

    if (!campaign) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    const latestRate = campaign.includeRates
      ? await prisma.storeRate.findFirst({
          where: { tenantId },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        })
      : null;

    const offerSummary = formatOfferLine(campaign.offer);
    const rate22kStr = latestRate ? `₹${Number(latestRate.gold22kPerGram).toLocaleString('en-IN')}` : '';

    const previews = await Promise.all(
      campaign.recipients.map(async (r) => {
        const aiResult = await aiProvider.generateGreeting({
          customerName: r.customer.fullName,
          storeName: campaign.tenant.name,
          occasion: campaign.type as GreetingOccasion,
          language: (r.customer.preferredLanguage || campaign.language) as SupportedLanguage,
          offerSummary: offerSummary || undefined,
          gold22kRate: latestRate ? Number(latestRate.gold22kPerGram) : undefined,
          silverRate: latestRate ? Number(latestRate.silverPerGram) : undefined,
          isSampleRate: latestRate?.isSampleRate ?? true,
        });

        const messageText = campaign.greetingMessage.includes('{{')
          ? interpolateMessage(campaign.greetingMessage, {
              customerName: r.customer.fullName,
              storeName: campaign.tenant.name,
              offerText: offerSummary,
              rate22k: rate22kStr,
            })
          : `${campaign.greetingMessage}${offerSummary ? ` — ${offerSummary}.` : ''}${rate22kStr ? ` (Sample 22K Gold: ${rate22kStr}/g)` : ''}`;

        return {
          customerId: r.customer.id,
          customerName: r.customer.fullName,
          language: r.customer.preferredLanguage,
          whatsappConsent: r.customer.whatsappConsent,
          voiceConsent: r.customer.voiceConsent,
          sampleMessage: messageText,
          sampleVoiceScript: aiResult.voiceScript,
          mode: 'SIMULATION_ONLY',
        };
      }),
    );

    sendSuccess(res, {
      campaignId: campaign.id,
      campaignName: campaign.name,
      isSimulated: true,
      previews,
    });
  }),
);

campaignsRouter.post(
  '/:id/execute',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, tenantId },
      include: {
        tenant: true,
        offer: true,
        recipients: {
          include: { customer: true },
        },
      },
    });

    if (!campaign) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    if (campaign.status === CampaignStatus.RUNNING) {
      throw new AppError(409, 'ALREADY_RUNNING', 'Campaign is currently running.');
    }

    const waProvider = resolveWhatsAppProviderForTenant(campaign.tenant);
    const storeLogoDataUrl = await readTenantLogoDataUrl(campaign.tenant.logoUrl);

    if ((campaign.channel === 'WHATSAPP' || campaign.channel === 'BOTH') && !waProvider.isSimulated) {
      const eligibleWaCount = campaign.recipients.filter(
        (r) => r.customer.whatsappConsent && r.customer.status !== 'OPTED_OUT',
      ).length;
      if (eligibleWaCount > 0) {
        await assertWhatsAppQuota(tenantId, eligibleWaCount);
      }
    }

    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: CampaignStatus.RUNNING,
        executedAt: new Date(),
        isSimulated: waProvider.isSimulated,
      },
    });

    const latestRate = campaign.includeRates
      ? await prisma.storeRate.findFirst({
          where: { tenantId },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        })
      : null;

    const offerSummary = formatOfferLine(campaign.offer);
    const rate22kNum = latestRate ? Number(latestRate.gold22kPerGram) : undefined;
    const rate22kStr = rate22kNum !== undefined ? `₹${rate22kNum.toLocaleString('en-IN')}` : '';

    let completedCount = 0;
    let skippedCount = 0;
    let callsCreated = 0;
    let messagesCreated = 0;
    let cardsGenerated = 0;

    for (const recipient of campaign.recipients) {
      const cust = recipient.customer;
      const wantsVoice = campaign.channel === 'VOICE' || campaign.channel === 'BOTH';
      const wantsWa = campaign.channel === 'WHATSAPP' || campaign.channel === 'BOTH';

      const canCall = wantsVoice && cust.voiceConsent && cust.status !== 'OPTED_OUT';
      const canWa = wantsWa && cust.whatsappConsent && cust.status !== 'OPTED_OUT';

      if (!canCall && !canWa) {
        await prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: RecipientStatus.SKIPPED_NO_CONSENT,
            voiceStatus: wantsVoice ? CallStatus.SKIPPED_NO_CONSENT : null,
            whatsappStatus: wantsWa ? MessageStatus.SKIPPED_NO_CONSENT : null,
            processedAt: new Date(),
            errorMessage: 'Skipped: customer lacks communication consent or opted out.',
          },
        });
        skippedCount++;
        continue;
      }

      const personalizedMessage = campaign.greetingMessage.includes('{{')
        ? interpolateMessage(campaign.greetingMessage, {
            customerName: cust.fullName,
            storeName: campaign.tenant.name,
            offerText: offerSummary,
            rate22k: rate22kStr,
          })
        : `Dear ${cust.fullName}, ${campaign.greetingMessage}${offerSummary ? ` Offer: ${offerSummary}.` : ''}${rate22kStr ? ` Sample 22K Gold: ${rate22kStr}/g.` : ''} Reply STOP to opt out.`;

      let mediaAssetId: string | null = recipient.mediaAssetId;
      let mediaAssetPath: string | null = null;

      if (campaign.includeGreetingCard && !mediaAssetId && cardsGenerated < 15) {
        try {
          const rendered = await greetingRendererService.renderToPng({
            tenantId,
            storeName: campaign.tenant.name,
            storeTagline: campaign.tenant.tagline,
            storeLogoDataUrl,
            recipientName: cust.fullName,
            occasion: campaign.type as GreetingOccasion,
            language: (cust.preferredLanguage || campaign.language) as SupportedLanguage,
            templateKey: campaign.templateKey,
            customMessage: campaign.greetingMessage.slice(0, 220),
            offerTitle: campaign.offer?.name ?? null,
            offerDetail: offerSummary || null,
            promoCode: campaign.offer?.promoCode ?? null,
            rates: latestRate
              ? {
                  gold24k: Number(latestRate.gold24kPerGram),
                  gold22k: Number(latestRate.gold22kPerGram),
                  gold18k: Number(latestRate.gold18kPerGram),
                  silver: Number(latestRate.silverPerGram),
                  isSampleRate: latestRate.isSampleRate,
                }
              : null,
          });
          const asset = await prisma.mediaAsset.create({
            data: {
              tenantId,
              customerId: cust.id,
              offerId: campaign.offerId,
              type: MediaAssetType.GREETING_CARD,
              templateKey: rendered.templateKey,
              language: cust.preferredLanguage,
              recipientName: cust.fullName,
              fileName: rendered.fileName,
              filePath: rendered.relativePath,
              mimeType: rendered.mimeType,
              fileSizeBytes: rendered.fileSizeBytes,
              metadata: { campaignId: campaign.id, occasion: campaign.type },
              createdByUserId: req.user!.id,
            },
          });
          mediaAssetId = asset.id;
          mediaAssetPath = rendered.relativePath;
          cardsGenerated++;
        } catch (err) {
          console.error('Campaign greeting card render failed:', err);
        }
      }

      let voiceStatus: CallStatus | null = wantsVoice ? CallStatus.SKIPPED_NO_CONSENT : null;
      if (canCall) {
        const callResult = await voiceProvider.placeOutboundCall({
          tenantId,
          customerName: cust.fullName,
          phoneNumber: cust.mobileNumber,
          storeName: campaign.tenant.name,
          language: (cust.preferredLanguage || campaign.language) as SupportedLanguage,
          occasion: campaign.type,
          scriptSummary: `Simulated ${campaign.type.toLowerCase()} campaign wish.`,
          offerSummary: offerSummary || undefined,
          gold22kRate: rate22kNum,
        });
        await prisma.call.create({
          data: {
            tenantId,
            customerId: cust.id,
            campaignId: campaign.id,
            provider: callResult.provider,
            externalCallId: callResult.externalCallId,
            isSimulated: callResult.isSimulated,
            status: callResult.status as CallStatus,
            language: cust.preferredLanguage,
            durationSeconds: callResult.durationSeconds,
            scriptSummary: `Campaign "${campaign.name}" — simulated outbound call.`,
            transcript: callResult.transcript as any,
            startedAt: callResult.startedAt,
            endedAt: callResult.endedAt,
          },
        });
        voiceStatus = callResult.status as CallStatus;
        callsCreated++;
      }

      let whatsappStatus: MessageStatus | null = wantsWa ? MessageStatus.SKIPPED_NO_CONSENT : null;
      if (canWa) {
        const templateName =
          campaign.type === 'BIRTHDAY'
            ? 'jewelwish_birthday_greeting'
            : campaign.type === 'ANNIVERSARY'
              ? 'jewelwish_anniversary_wish'
              : 'jewelwish_festive_gold_update';

        const waResult = await waProvider.sendMessage({
          tenantId,
          toPhoneNumber: cust.mobileNumber,
          customerName: cust.fullName,
          body: personalizedMessage,
          templateName,
          language: (cust.preferredLanguage || campaign.language) as SupportedLanguage,
          mediaAssetPath,
        });
        if (waResult.status !== 'FAILED') {
          await incrementWhatsAppUsage(tenantId, 1);
        }
        await prisma.message.create({
          data: {
            tenantId,
            customerId: cust.id,
            campaignId: campaign.id,
            mediaAssetId,
            channel: MessageChannel.WHATSAPP,
            direction: 'OUTBOUND',
            provider: waResult.provider,
            externalMessageId: waResult.externalMessageId,
            isSimulated: waResult.isSimulated,
            templateName,
            language: cust.preferredLanguage,
            body: personalizedMessage,
            status: waResult.status as MessageStatus,
            sentAt: waResult.sentAt,
            deliveredAt: waResult.deliveredAt,
            errorMessage: waResult.errorMessage ?? null,
            providerRawResponse: (waResult.rawResponse as any) ?? undefined,
          },
        });
        whatsappStatus = waResult.status as MessageStatus;
        messagesCreated++;
      }

      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: RecipientStatus.COMPLETED,
          personalizedMessage,
          voiceStatus,
          whatsappStatus,
          mediaAssetId,
          processedAt: new Date(),
          errorMessage: null,
        },
      });
      completedCount++;
    }

    const updatedCampaign = await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: CampaignStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CAMPAIGN_SIMULATED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: {
        campaignName: campaign.name,
        completedCount,
        skippedCount,
        callsCreated,
        messagesCreated,
        cardsGenerated,
      },
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      campaign: updatedCampaign,
      summary: {
        isSimulated: true,
        completedCount,
        skippedCount,
        callsCreated,
        messagesCreated,
        cardsGenerated,
      },
    });
  }),
);

campaignsRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const existing = await prisma.campaign.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
    });
    if (!existing) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    await prisma.campaign.delete({ where: { id: existing.id } });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'CAMPAIGN_DELETED',
      entityType: 'Campaign',
      entityId: existing.id,
      metadata: { name: existing.name },
      ipAddress: req.ip,
    });

    sendSuccess(res, { id: existing.id, deleted: true });
  }),
);
