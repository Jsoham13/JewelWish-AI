import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from '../lib/http';
import { prisma } from '../lib/prisma';

export interface AuthTokenPayload {
  sub: string;
  tenantId: string;
  role: UserRole;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    tenantId: string;
    role: UserRole;
    email: string;
    fullName: string;
    tenantName: string;
  };
  tenantId?: string;
}

export const AUTH_COOKIE_NAME = 'jewelwish_token';

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && typeof req.cookies[AUTH_COOKIE_NAME] === 'string') {
      token = req.cookies[AUTH_COOKIE_NAME];
    }

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in.');
    }

    let decoded: AuthTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired or is invalid.');
    }

    const user = await prisma.user.findFirst({
      where: {
        id: decoded.sub,
        tenantId: decoded.tenantId,
        isActive: true,
        tenant: { isActive: true },
      },
      select: {
        id: true,
        tenantId: true,
        role: true,
        email: true,
        fullName: true,
        tenant: { select: { name: true } },
      },
    });

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account or store is unavailable.');
    }

    req.user = {
      id: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
      tenantName: user.tenant.name,
    };
    req.tenantId = user.tenantId;

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `This action requires one of the following roles: ${allowedRoles.join(', ')}.`,
        ),
      );
      return;
    }
    next();
  };
}
