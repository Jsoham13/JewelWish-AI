import { Router } from 'express';
import { z } from 'zod';
import { SubscriptionStatus, UserRole } from '@prisma/client';
import { SAAS_PLANS, type SaaSPlanCode } from '@jewelwish/shared';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { getTenantSubscriptionUsage } from '../../lib/quota';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth, requireRole } from '../../middleware/auth.middleware';
import { billingProvider } from '../../integrations/billing/razorpay.adapter';

export const billingRouter = Router();

billingRouter.use(requireAuth);

const changePlanSchema = z.object({
  planCode: z.enum(['STARTER', 'GROWTH', 'ROYAL_ENTERPRISE']),
});

billingRouter.get(
  '/plans',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const usage = await getTenantSubscriptionUsage(req.tenantId!);

    sendSuccess(res, {
      plans: SAAS_PLANS,
      currentSubscription: usage,
      billingAdapter: {
        provider: billingProvider.name,
        isSimulated: billingProvider.isSimulated,
        isConfigured: billingProvider.isConfigured,
        note: billingProvider.isSimulated
          ? 'Plan switches run in local sandbox mode. Connect RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET for live UPI Autopay / GST billing.'
          : 'Razorpay billing credentials detected.',
      },
    });
  }),
);

billingRouter.post(
  '/change-plan',
  requireRole(UserRole.OWNER, UserRole.ADMIN),
  validate({ body: changePlanSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { planCode } = req.body as z.infer<typeof changePlanSchema>;
    const plan = SAAS_PLANS.find((p) => p.code === (planCode as SaaSPlanCode));
    if (!plan) {
      throw new AppError(400, 'INVALID_PLAN', 'Selected SaaS plan was not found.');
    }

    const result = await billingProvider.changeSubscriptionPlan(tenantId, plan.code);
    const now = new Date();
    const renewsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const existing = await prisma.subscription.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      await prisma.subscription.update({
        where: { id: existing.id },
        data: {
          planCode: plan.code,
          planName: plan.name,
          status: SubscriptionStatus.ACTIVE,
          monthlyPrice: plan.monthlyPriceInr,
          maxCustomers: plan.maxCustomers,
          maxCampaigns: plan.maxCampaigns,
          monthlyWhatsappQuota: plan.monthlyWhatsappQuota,
          razorpaySubscriptionId: result.externalSubscriptionId,
          renewsAt,
        },
      });
    } else {
      await prisma.subscription.create({
        data: {
          tenantId,
          planCode: plan.code,
          planName: plan.name,
          status: SubscriptionStatus.ACTIVE,
          monthlyPrice: plan.monthlyPriceInr,
          currency: 'INR',
          maxCustomers: plan.maxCustomers,
          maxCampaigns: plan.maxCampaigns,
          monthlyWhatsappQuota: plan.monthlyWhatsappQuota,
          whatsappUsedThisMonth: 0,
          razorpaySubscriptionId: result.externalSubscriptionId,
          startsAt: now,
          renewsAt,
        },
      });
    }

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'SUBSCRIPTION_PLAN_CHANGED',
      entityType: 'Subscription',
      metadata: {
        planCode: plan.code,
        planName: plan.name,
        monthlyPriceInr: plan.monthlyPriceInr,
        monthlyWhatsappQuota: plan.monthlyWhatsappQuota,
        billingProvider: result.provider,
        isSimulated: result.isSimulated,
      },
      ipAddress: req.ip,
    });

    const updatedUsage = await getTenantSubscriptionUsage(tenantId);
    sendSuccess(res, {
      subscription: updatedUsage,
      billingMode: result.isSimulated ? 'SANDBOX_SIMULATED' : 'LIVE',
    });
  }),
);
