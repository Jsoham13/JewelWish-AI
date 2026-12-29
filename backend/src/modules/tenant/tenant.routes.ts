import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { readTenantLogoDataUrl, saveTenantLogoDataUrl } from '../../lib/logo';
import { getTenantSubscriptionUsage } from '../../lib/quota';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth, requireRole } from '../../middleware/auth.middleware';
import { getIntegrationStatuses } from '../../integrations';

export const tenantRouter = Router();

tenantRouter.use(requireAuth);

const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(180).nullable().optional(),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color')
    .optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  address: z.string().trim().max(240).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
  defaultLanguage: z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']).optional(),
  exotelCallerId: z.string().trim().max(30).nullable().optional(),
});

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']).default('STAFF'),
});

const updateStaffSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MANAGER', 'STAFF']).optional(),
  isActive: z.boolean().optional(),
});

const logoUploadSchema = z.object({
  dataUrl: z.string().min(30).max(2_000_000),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

tenantRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.tenantId! },
      select: {
        id: true,
        name: true,
        slug: true,
        tagline: true,
        logoUrl: true,
        primaryColor: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        state: true,
        currency: true,
        timezone: true,
        defaultLanguage: true,
        simulationMode: true,
        whatsappBusinessId: true,
        whatsappPhoneId: true,
        whatsappDisplayName: true,
        whatsappLiveEnabled: true,
        whatsappAutoDailyBirthday: true,
        whatsappAutoSendHourIst: true,
        exotelCallerId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            users: true,
            customers: true,
            campaigns: true,
          },
        },
      },
    });

    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Store not found.');
    }

    const [subscription, logoDataUrl] = await Promise.all([
      getTenantSubscriptionUsage(req.tenantId!),
      readTenantLogoDataUrl(tenant.logoUrl),
    ]);

    sendSuccess(res, {
      ...tenant,
      hasLogo: Boolean(logoDataUrl),
      logoDataUrl,
      subscription,
      integrations: getIntegrationStatuses(),
    });
  }),
);

tenantRouter.patch(
  '/',
  requireRole(UserRole.OWNER, UserRole.ADMIN),
  validate({ body: updateTenantSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof updateTenantSchema>;
    const updated = await prisma.tenant.update({
      where: { id: req.tenantId! },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.tagline !== undefined ? { tagline: body.tagline } : {}),
        ...(body.primaryColor !== undefined ? { primaryColor: body.primaryColor } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.email !== undefined ? { email: body.email || null } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        ...(body.state !== undefined ? { state: body.state } : {}),
        ...(body.defaultLanguage !== undefined ? { defaultLanguage: body.defaultLanguage } : {}),
        ...(body.exotelCallerId !== undefined ? { exotelCallerId: body.exotelCallerId } : {}),
      },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'TENANT_UPDATED',
      entityType: 'Tenant',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(body) },
      ipAddress: req.ip,
    });

    sendSuccess(res, updated);
  }),
);

tenantRouter.post(
  '/logo',
  requireRole(UserRole.OWNER, UserRole.ADMIN, UserRole.MANAGER),
  validate({ body: logoUploadSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { dataUrl } = req.body as z.infer<typeof logoUploadSchema>;
    let saved;
    try {
      saved = await saveTenantLogoDataUrl(req.tenantId!, dataUrl);
    } catch (err) {
      throw new AppError(
        400,
        'INVALID_LOGO',
        err instanceof Error ? err.message : 'Unable to save logo image.',
      );
    }

    await prisma.tenant.update({
      where: { id: req.tenantId! },
      data: { logoUrl: saved.relativePath },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'STORE_LOGO_UPDATED',
      entityType: 'Tenant',
      entityId: req.tenantId!,
      metadata: { mimeType: saved.mimeType, sizeBytes: saved.sizeBytes },
      ipAddress: req.ip,
    });

    const logoDataUrl = await readTenantLogoDataUrl(saved.relativePath);
    sendSuccess(res, { logoUrl: saved.relativePath, logoDataUrl, sizeBytes: saved.sizeBytes }, 201);
  }),
);

tenantRouter.get(
  '/logo',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.tenantId! },
      select: { logoUrl: true },
    });
    const logoDataUrl = await readTenantLogoDataUrl(tenant?.logoUrl);
    sendSuccess(res, { hasLogo: Boolean(logoDataUrl), logoDataUrl });
  }),
);

tenantRouter.get(
  '/users',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const users = await prisma.user.findMany({
      where: { tenantId: req.tenantId! },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    sendSuccess(res, users);
  }),
);

tenantRouter.post(
  '/users',
  requireRole(UserRole.OWNER, UserRole.ADMIN),
  validate({ body: createStaffSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof createStaffSchema>;
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await prisma.user.create({
      data: {
        tenantId: req.tenantId!,
        fullName: body.fullName,
        email: body.email,
        passwordHash,
        role: body.role as UserRole,
        isActive: true,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'STAFF_USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      metadata: { email: created.email, role: created.role },
      ipAddress: req.ip,
    });

    sendSuccess(res, created, 201);
  }),
);

tenantRouter.patch(
  '/users/:id',
  requireRole(UserRole.OWNER, UserRole.ADMIN),
  validate({ params: idParamSchema, body: updateStaffSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof updateStaffSchema>;
    const target = await prisma.user.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
    });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Team member not found.');
    }
    if (target.id === req.user!.id && body.isActive === false) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account.');
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(body.role !== undefined ? { role: body.role as UserRole } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      tenantId: req.tenantId!,
      userId: req.user!.id,
      action: 'STAFF_USER_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      metadata: body,
      ipAddress: req.ip,
    });

    sendSuccess(res, updated);
  }),
);

tenantRouter.get(
  '/audit-logs',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const limit = Math.min(Number(req.query.limit ?? 30) || 30, 100);
    const logs = await prisma.auditLog.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    sendSuccess(res, logs);
  }),
);
