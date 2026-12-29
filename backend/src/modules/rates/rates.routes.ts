import { Router } from 'express';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { formatDateOnly, parseDateOnly } from '../../lib/dates';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth, requireRole } from '../../middleware/auth.middleware';

export const ratesRouter = Router();

ratesRouter.use(requireAuth);

const createRateSchema = z.object({
  gold24kPerGram: z.coerce.number().positive().max(1_000_000),
  gold22kPerGram: z.coerce.number().positive().max(1_000_000),
  gold18kPerGram: z.coerce.number().positive().max(1_000_000),
  silverPerGram: z.coerce.number().positive().max(100_000),
  effectiveDate: z.string().trim().min(8).optional(),
  isSampleRate: z.boolean().default(true),
  notes: z.string().trim().max(400).optional(),
});

function serializeRate(r: any) {
  return {
    id: r.id,
    tenantId: r.tenantId,
    gold24kPerGram: Number(r.gold24kPerGram),
    gold22kPerGram: Number(r.gold22kPerGram),
    gold18kPerGram: Number(r.gold18kPerGram),
    silverPerGram: Number(r.silverPerGram),
    currency: r.currency,
    effectiveDate: formatDateOnly(r.effectiveDate),
    isSampleRate: r.isSampleRate,
    notes: r.notes,
    updatedBy: r.updatedByUser
      ? { id: r.updatedByUser.id, fullName: r.updatedByUser.fullName, email: r.updatedByUser.email }
      : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

ratesRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 30) || 30, 1), 120);
    const rates = await prisma.storeRate.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        updatedByUser: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });

    const serialized = rates.map(serializeRate);
    sendSuccess(res, {
      latest: serialized[0] ?? null,
      history: serialized,
    });
  }),
);

ratesRouter.post(
  '/',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ body: createRateSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof createRateSchema>;
    const effectiveDate = body.effectiveDate
      ? parseDateOnly(body.effectiveDate)
      : parseDateOnly(new Date().toISOString().slice(0, 10));

    const created = await prisma.storeRate.create({
      data: {
        tenantId: req.tenantId!,
        gold24kPerGram: body.gold24kPerGram,
        gold22kPerGram: body.gold22kPerGram,
        gold18kPerGram: body.gold18kPerGram,
        silverPerGram: body.silverPerGram,
        currency: 'INR',
        effectiveDate,
        isSampleRate: body.isSampleRate,
        notes:
          body.notes ??
          (body.isSampleRate
            ? 'Manually entered sample rate for demo store.'
            : 'Manually verified store rate.'),
        updatedByUserId: req.user!.id,
      },
      include: {
        updatedByUser: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'RATES_UPDATED',
      entityType: 'StoreRate',
      entityId: created.id,
      metadata: {
        gold24kPerGram: body.gold24kPerGram,
        gold22kPerGram: body.gold22kPerGram,
        gold18kPerGram: body.gold18kPerGram,
        silverPerGram: body.silverPerGram,
        isSampleRate: body.isSampleRate,
      },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeRate(created), 201);
  }),
);
