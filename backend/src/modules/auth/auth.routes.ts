import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { SubscriptionStatus, UserRole } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { validate } from '../../middleware/validate.middleware';
import { AUTH_COOKIE_NAME, AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';
import { authRateLimiter } from '../../middleware/rateLimit.middleware';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  storeName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(160).optional(),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(24).optional(),
  city: z.string().trim().max(80).optional(),
});

function createToken(user: { id: string; tenantId: string; role: UserRole; email: string }): string {
  return jwt.sign(
    {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );
}

function setAuthCookie(res: any, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function slugifyStore(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${base || 'store'}-${Math.random().toString(36).slice(2, 6)}`;
}

authRouter.post(
  '/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { tenant: true },
    });

    if (!user || !user.isActive || !user.tenant.isActive) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = createToken(user);
    setAuthCookie(res, token);

    await recordAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        tagline: user.tenant.tagline,
        primaryColor: user.tenant.primaryColor,
        currency: user.tenant.currency,
        defaultLanguage: user.tenant.defaultLanguage,
        simulationMode: user.tenant.simulationMode,
      },
    });
  }),
);

authRouter.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof registerSchema>;

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const now = new Date();
    const trialEnds = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const { tenant, user } = await prisma.$transaction(async (tx) => {
      const createdTenant = await tx.tenant.create({
        data: {
          name: body.storeName,
          slug: slugifyStore(body.storeName),
          tagline: body.tagline ?? 'Fine Jewellery & Personalized Client Concierge',
          phone: body.phone ?? null,
          city: body.city ?? null,
          simulationMode: true,
        },
      });

      const createdUser = await tx.user.create({
        data: {
          tenantId: createdTenant.id,
          fullName: body.fullName,
          email: body.email,
          passwordHash,
          role: UserRole.OWNER,
        },
      });

      await tx.subscription.create({
        data: {
          tenantId: createdTenant.id,
          planName: 'JewelWish Trial Sandbox',
          status: SubscriptionStatus.TRIAL,
          monthlyPrice: 0,
          currency: 'INR',
          maxCustomers: 500,
          maxCampaigns: 25,
          startsAt: now,
          renewsAt: trialEnds,
        },
      });

      return { tenant: createdTenant, user: createdUser };
    });

    const token = createToken(user);
    setAuthCookie(res, token);

    await recordAuditLog({
      tenantId: tenant.id,
      userId: user.id,
      action: 'TENANT_REGISTERED',
      entityType: 'Tenant',
      entityId: tenant.id,
      metadata: { storeName: tenant.name },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        token,
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId,
        },
        tenant: {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          tagline: tenant.tagline,
          primaryColor: tenant.primaryColor,
          currency: tenant.currency,
          defaultLanguage: tenant.defaultLanguage,
          simulationMode: tenant.simulationMode,
        },
      },
      201,
    );
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await prisma.user.findFirst({
      where: { id: req.user!.id, tenantId: req.tenantId! },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        tenantId: true,
        lastLoginAt: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            tagline: true,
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
          },
        },
      },
    });

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    sendSuccess(res, {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        lastLoginAt: user.lastLoginAt,
      },
      tenant: user.tenant,
    });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (_req, res) => {
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    sendSuccess(res, { message: 'Signed out successfully.' });
  }),
);
