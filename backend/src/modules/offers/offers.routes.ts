import { Router } from 'express';
import { z } from 'zod';
import { DiscountType, OfferStatus, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { formatDateOnly, parseDateOnly } from '../../lib/dates';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth, requireRole } from '../../middleware/auth.middleware';

export const offersRouter = Router();

offersRouter.use(requireAuth);

const createOfferSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(600),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'MAKING_CHARGE_PERCENT']),
  discountValue: z.coerce.number().positive().max(1_000_000),
  makingChargeDiscount: z.coerce.number().min(0).max(100).nullable().optional(),
  promoCode: z.string().trim().max(40).nullable().optional().or(z.literal('')),
  startDate: z.string().trim().min(8),
  expiryDate: z.string().trim().min(8),
  status: z.enum(['ACTIVE', 'SCHEDULED', 'EXPIRED', 'PAUSED']).default('ACTIVE'),
});

const updateOfferSchema = createOfferSchema.partial();

const idParamSchema = z.object({
  id: z.string().uuid(),
});

function serializeOffer(o: any) {
  return {
    id: o.id,
    tenantId: o.tenantId,
    name: o.name,
    description: o.description,
    discountType: o.discountType,
    discountValue: Number(o.discountValue),
    makingChargeDiscount: o.makingChargeDiscount !== null ? Number(o.makingChargeDiscount) : null,
    promoCode: o.promoCode,
    startDate: formatDateOnly(o.startDate),
    expiryDate: formatDateOnly(o.expiryDate),
    status: o.status,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

offersRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: any = { tenantId: req.tenantId! };
    if (status && ['ACTIVE', 'SCHEDULED', 'EXPIRED', 'PAUSED'].includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { promoCode: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const offers = await prisma.offer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    sendSuccess(res, offers.map(serializeOffer));
  }),
);

offersRouter.post(
  '/',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ body: createOfferSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof createOfferSchema>;
    const startDate = parseDateOnly(body.startDate);
    const expiryDate = parseDateOnly(body.expiryDate);

    if (expiryDate < startDate) {
      throw new AppError(400, 'INVALID_DATE_RANGE', 'Expiry date must be on or after start date.');
    }

    const created = await prisma.offer.create({
      data: {
        tenantId: req.tenantId!,
        name: body.name,
        description: body.description,
        discountType: body.discountType as DiscountType,
        discountValue: body.discountValue,
        makingChargeDiscount: body.makingChargeDiscount ?? null,
        promoCode: body.promoCode ? body.promoCode.toUpperCase() : null,
        startDate,
        expiryDate,
        status: body.status as OfferStatus,
        createdByUserId: req.user!.id,
      },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'OFFER_CREATED',
      entityType: 'Offer',
      entityId: created.id,
      metadata: { name: created.name, status: created.status },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeOffer(created), 201);
  }),
);

offersRouter.patch(
  '/:id',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ params: idParamSchema, body: updateOfferSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const existing = await prisma.offer.findFirst({
      where: { id: req.params.id, tenantId },
    });

    if (!existing) {
      throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
    }

    const body = req.body as z.infer<typeof updateOfferSchema>;
    const nextStart = body.startDate ? parseDateOnly(body.startDate) : existing.startDate;
    const nextExpiry = body.expiryDate ? parseDateOnly(body.expiryDate) : existing.expiryDate;

    if (nextExpiry < nextStart) {
      throw new AppError(400, 'INVALID_DATE_RANGE', 'Expiry date must be on or after start date.');
    }

    const updated = await prisma.offer.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.discountType !== undefined ? { discountType: body.discountType as DiscountType } : {}),
        ...(body.discountValue !== undefined ? { discountValue: body.discountValue } : {}),
        ...(body.makingChargeDiscount !== undefined
          ? { makingChargeDiscount: body.makingChargeDiscount }
          : {}),
        ...(body.promoCode !== undefined
          ? { promoCode: body.promoCode ? body.promoCode.toUpperCase() : null }
          : {}),
        startDate: nextStart,
        expiryDate: nextExpiry,
        ...(body.status !== undefined ? { status: body.status as OfferStatus } : {}),
      },
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'OFFER_UPDATED',
      entityType: 'Offer',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(body) },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeOffer(updated));
  }),
);

offersRouter.delete(
  '/:id',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const existing = await prisma.offer.findFirst({
      where: { id: req.params.id, tenantId },
    });

    if (!existing) {
      throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
    }

    await prisma.offer.delete({ where: { id: existing.id } });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'OFFER_DELETED',
      entityType: 'Offer',
      entityId: existing.id,
      metadata: { name: existing.name },
      ipAddress: req.ip,
    });

    sendSuccess(res, { id: existing.id, deleted: true });
  }),
);
