import { prisma } from './prisma';
import { AppError } from './http';

export interface SubscriptionUsage {
  subscriptionId: string | null;
  planCode: string;
  planName: string;
  status: string;
  monthlyPrice: number;
  maxCustomers: number;
  maxCampaigns: number;
  monthlyWhatsappQuota: number;
  whatsappUsedThisMonth: number;
  remaining: number;
  percentUsed: number;
  renewsAt: Date | null;
}

export async function getTenantSubscriptionUsage(tenantId: string): Promise<SubscriptionUsage> {
  const sub = await prisma.subscription.findFirst({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
  });

  if (!sub) {
    return {
      subscriptionId: null,
      planCode: 'STARTER',
      planName: 'Starter Sandbox',
      status: 'TRIAL',
      monthlyPrice: 0,
      maxCustomers: 500,
      maxCampaigns: 25,
      monthlyWhatsappQuota: 1000,
      whatsappUsedThisMonth: 0,
      remaining: 1000,
      percentUsed: 0,
      renewsAt: null,
    };
  }

  const remaining = Math.max(0, sub.monthlyWhatsappQuota - sub.whatsappUsedThisMonth);
  const percentUsed =
    sub.monthlyWhatsappQuota > 0
      ? Math.min(100, Math.round((sub.whatsappUsedThisMonth / sub.monthlyWhatsappQuota) * 100))
      : 0;

  return {
    subscriptionId: sub.id,
    planCode: sub.planCode,
    planName: sub.planName,
    status: sub.status,
    monthlyPrice: Number(sub.monthlyPrice),
    maxCustomers: sub.maxCustomers,
    maxCampaigns: sub.maxCampaigns,
    monthlyWhatsappQuota: sub.monthlyWhatsappQuota,
    whatsappUsedThisMonth: sub.whatsappUsedThisMonth,
    remaining,
    percentUsed,
    renewsAt: sub.renewsAt,
  };
}

export async function assertWhatsAppQuota(tenantId: string, count = 1): Promise<SubscriptionUsage> {
  const usage = await getTenantSubscriptionUsage(tenantId);
  if (usage.remaining < count) {
    throw new AppError(
      402,
      'QUOTA_EXCEEDED',
      `Monthly WhatsApp quota reached (${usage.whatsappUsedThisMonth}/${usage.monthlyWhatsappQuota}). Upgrade your plan in Settings to continue sending.`,
    );
  }
  return usage;
}

export async function incrementWhatsAppUsage(tenantId: string, count = 1): Promise<void> {
  if (count <= 0) return;
  const sub = await prisma.subscription.findFirst({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!sub) return;
  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      whatsappUsedThisMonth: { increment: count },
    },
  });
}
