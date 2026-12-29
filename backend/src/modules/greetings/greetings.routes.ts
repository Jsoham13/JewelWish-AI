import fs from 'fs/promises';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { MediaAssetType } from '@prisma/client';
import { GREETING_TEMPLATES, SUPPORTED_LANGUAGES, type GreetingOccasion, type SupportedLanguage } from '@jewelwish/shared';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { readTenantLogoDataUrl } from '../../lib/logo';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';
import { greetingRendererService } from '../../integrations/image/greeting-renderer.service';

export const greetingsRouter = Router();

greetingsRouter.use(requireAuth);

const generateSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  recipientName: z.string().trim().min(1).max(80),
  occasion: z.enum(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'PROMOTIONAL']).default('BIRTHDAY'),
  language: z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']).default('en'),
  templateKey: z.string().trim().min(1).default('royal-velvet-gold'),
  customMessage: z.string().trim().max(260).optional(),
  offerId: z.string().uuid().nullable().optional(),
  includeRates: z.boolean().default(true),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

function formatOfferText(offer: any): { title: string; detail: string; promoCode: string | null } {
  let detail = offer.description;
  if (offer.discountType === 'MAKING_CHARGE_PERCENT') {
    detail = `${Number(offer.discountValue)}% off making charges`;
  } else if (offer.discountType === 'PERCENTAGE') {
    detail = `${Number(offer.discountValue)}% privilege on selected collections`;
  } else if (offer.discountType === 'FIXED_AMOUNT') {
    detail = `Flat ₹${Number(offer.discountValue).toLocaleString('en-IN')} off`;
  }
  return {
    title: offer.name,
    detail,
    promoCode: offer.promoCode ?? null,
  };
}

greetingsRouter.get(
  '/templates',
  asyncHandler(async (_req, res) => {
    sendSuccess(res, {
      templates: GREETING_TEMPLATES,
      languages: SUPPORTED_LANGUAGES,
      renderer: {
        engine: 'local-deterministic-resvg',
        aiBackdropReady: Boolean(env.GEMINI_API_KEY),
        note: 'Names, prices, and offer text are rendered deterministically via SVG-to-PNG.',
      },
    });
  }),
);

greetingsRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const assets = await prisma.mediaAsset.findMany({
      where: {
        tenantId: req.tenantId!,
        type: MediaAssetType.GREETING_CARD,
      },
      include: {
        customer: { select: { id: true, fullName: true } },
        offer: { select: { id: true, name: true, promoCode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    sendSuccess(
      res,
      assets.map((a) => ({
        ...a,
        downloadUrl: `/api/v1/greetings/${a.id}/download`,
        hasFile: a.fileSizeBytes > 0,
      })),
    );
  }),
);

greetingsRouter.post(
  '/generate',
  validate({ body: generateSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body as z.infer<typeof generateSchema>;

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
    }

    if (body.customerId) {
      const cust = await prisma.customer.findFirst({
        where: { id: body.customerId, tenantId },
      });
      if (!cust) {
        throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Selected customer not found.');
      }
    }

    let offerData: { title: string; detail: string; promoCode: string | null } | null = null;
    if (body.offerId) {
      const offer = await prisma.offer.findFirst({
        where: { id: body.offerId, tenantId },
      });
      if (!offer) {
        throw new AppError(404, 'OFFER_NOT_FOUND', 'Selected offer not found.');
      }
      offerData = formatOfferText(offer);
    }

    let ratesData: {
      gold24k: number;
      gold22k: number;
      gold18k: number;
      silver: number;
      isSampleRate: boolean;
    } | null = null;

    if (body.includeRates) {
      const latestRate = await prisma.storeRate.findFirst({
        where: { tenantId },
        orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      });
      if (latestRate) {
        ratesData = {
          gold24k: Number(latestRate.gold24kPerGram),
          gold22k: Number(latestRate.gold22kPerGram),
          gold18k: Number(latestRate.gold18kPerGram),
          silver: Number(latestRate.silverPerGram),
          isSampleRate: latestRate.isSampleRate,
        };
      }
    }

    const storeLogoDataUrl = await readTenantLogoDataUrl(tenant.logoUrl);

    const rendered = await greetingRendererService.renderToPng({
      tenantId,
      storeName: tenant.name,
      storeTagline: tenant.tagline,
      storeLogoDataUrl,
      recipientName: body.recipientName,
      occasion: body.occasion as GreetingOccasion,
      language: body.language as SupportedLanguage,
      templateKey: body.templateKey,
      customMessage: body.customMessage,
      offerTitle: offerData?.title ?? null,
      offerDetail: offerData?.detail ?? null,
      promoCode: offerData?.promoCode ?? null,
      rates: ratesData,
    });

    const asset = await prisma.mediaAsset.create({
      data: {
        tenantId,
        customerId: body.customerId ?? null,
        offerId: body.offerId ?? null,
        type: MediaAssetType.GREETING_CARD,
        templateKey: rendered.templateKey,
        language: body.language,
        recipientName: body.recipientName,
        fileName: rendered.fileName,
        filePath: rendered.relativePath,
        mimeType: rendered.mimeType,
        fileSizeBytes: rendered.fileSizeBytes,
        metadata: {
          occasion: body.occasion,
          includeRates: body.includeRates,
          customMessage: body.customMessage ?? null,
          renderer: 'local-deterministic-resvg',
        },
        createdByUserId: req.user!.id,
      },
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'GREETING_CARD_GENERATED',
      entityType: 'MediaAsset',
      entityId: asset.id,
      metadata: {
        recipientName: body.recipientName,
        templateKey: rendered.templateKey,
        language: body.language,
        fileSizeBytes: rendered.fileSizeBytes,
      },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        ...asset,
        downloadUrl: `/api/v1/greetings/${asset.id}/download`,
        hasFile: true,
      },
      201,
    );
  }),
);

greetingsRouter.get(
  '/:id/download',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
    });

    if (!asset) {
      throw new AppError(404, 'ASSET_NOT_FOUND', 'Greeting card not found.');
    }

    const safeResolved = path.resolve(env.RESOLVED_STORAGE_DIR, asset.filePath);
    if (!safeResolved.startsWith(path.resolve(env.RESOLVED_STORAGE_DIR))) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid asset path.');
    }

    try {
      const buffer = await fs.readFile(safeResolved);
      res.setHeader('Content-Type', asset.mimeType || 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="${asset.fileName}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch {
      throw new AppError(
        404,
        'FILE_NOT_FOUND',
        'Greeting card image file is not available locally. Please regenerate it in Greeting Studio.',
      );
    }
  }),
);

greetingsRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
    });

    if (!asset) {
      throw new AppError(404, 'ASSET_NOT_FOUND', 'Greeting card not found.');
    }

    const safeResolved = path.resolve(env.RESOLVED_STORAGE_DIR, asset.filePath);
    if (safeResolved.startsWith(path.resolve(env.RESOLVED_STORAGE_DIR))) {
      await fs.unlink(safeResolved).catch(() => undefined);
    }

    await prisma.mediaAsset.delete({ where: { id: asset.id } });
    sendSuccess(res, { id: asset.id, deleted: true });
  }),
);
