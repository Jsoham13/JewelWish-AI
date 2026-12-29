import { Router } from 'express';
import { CallStatus, CampaignStatus, MediaAssetType, MessageStatus, OfferStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { asyncHandler, sendSuccess } from '../../lib/http';
import { daysUntilNextOccurrence, formatDateOnly } from '../../lib/dates';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get(
  '/overview',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;

    const [
      customers,
      campaigns,
      calls,
      messages,
      greetingCardsCount,
      activeOffersCount,
      latestRate,
    ] = await Promise.all([
      prisma.customer.findMany({
        where: { tenantId },
        select: {
          id: true,
          fullName: true,
          mobileNumber: true,
          birthday: true,
          anniversaryDate: true,
          preferredLanguage: true,
          status: true,
          whatsappConsent: true,
          voiceConsent: true,
        },
      }),
      prisma.campaign.findMany({
        where: { tenantId },
        include: {
          _count: { select: { recipients: true, calls: true, messages: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.call.findMany({
        where: { tenantId },
        select: { status: true, durationSeconds: true, createdAt: true, isSimulated: true },
      }),
      prisma.message.findMany({
        where: { tenantId },
        select: { status: true, createdAt: true, isSimulated: true },
      }),
      prisma.mediaAsset.count({
        where: { tenantId, type: MediaAssetType.GREETING_CARD },
      }),
      prisma.offer.count({
        where: { tenantId, status: OfferStatus.ACTIVE },
      }),
      prisma.storeRate.findFirst({
        where: { tenantId },
        orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    const upcomingBirthdays = customers
      .map((c) => ({
        id: c.id,
        fullName: c.fullName,
        mobileNumber: c.mobileNumber,
        preferredLanguage: c.preferredLanguage,
        date: formatDateOnly(c.birthday),
        daysUntil: daysUntilNextOccurrence(c.birthday),
        occasion: 'BIRTHDAY' as const,
      }))
      .filter((c) => c.daysUntil !== null && c.daysUntil <= 30)
      .sort((a, b) => (a.daysUntil ?? 999) - (b.daysUntil ?? 999));

    const upcomingAnniversaries = customers
      .map((c) => ({
        id: c.id,
        fullName: c.fullName,
        mobileNumber: c.mobileNumber,
        preferredLanguage: c.preferredLanguage,
        date: formatDateOnly(c.anniversaryDate),
        daysUntil: daysUntilNextOccurrence(c.anniversaryDate),
        occasion: 'ANNIVERSARY' as const,
      }))
      .filter((c) => c.daysUntil !== null && c.daysUntil <= 30)
      .sort((a, b) => (a.daysUntil ?? 999) - (b.daysUntil ?? 999));

    const successfulCalls = calls.filter((c) => c.status === CallStatus.COMPLETED).length;
    const whatsappDelivered = messages.filter(
      (m) => m.status === MessageStatus.DELIVERED || m.status === MessageStatus.READ,
    ).length;
    const campaignsExecuted = campaigns.filter(
      (c) => c.status === CampaignStatus.COMPLETED || c.status === CampaignStatus.RUNNING,
    ).length;

    const campaignPerformance = campaigns.slice(0, 6).map((c) => ({
      name: c.name.length > 22 ? c.name.slice(0, 20) + '…' : c.name,
      type: c.type,
      recipients: c._count.recipients,
      calls: c._count.calls,
      messages: c._count.messages,
      isSimulated: c.isSimulated,
    }));

    // Build a 6-point weekly activity trend combining real DB timestamps
    const now = new Date();
    const engagementTrend = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now);
      start.setUTCDate(now.getUTCDate() - (i + 1) * 7);
      const end = new Date(now);
      end.setUTCDate(now.getUTCDate() - i * 7);
      const label = end.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      const weekCalls = calls.filter((c) => c.createdAt >= start && c.createdAt < end).length;
      const weekMsgs = messages.filter((m) => m.createdAt >= start && m.createdAt < end).length;
      engagementTrend.push({
        period: label,
        calls: weekCalls,
        whatsapp: weekMsgs,
        total: weekCalls + weekMsgs,
      });
    }

    sendSuccess(res, {
      kpis: {
        totalCustomers: customers.length,
        upcomingBirthdays: upcomingBirthdays.length,
        upcomingAnniversaries: upcomingAnniversaries.length,
        campaignsExecuted,
        successfulCalls,
        whatsappDelivered,
        greetingCardsGenerated: greetingCardsCount,
        activeOffers: activeOffersCount,
      },
      latestRate: latestRate
        ? {
            gold24kPerGram: Number(latestRate.gold24kPerGram),
            gold22kPerGram: Number(latestRate.gold22kPerGram),
            gold18kPerGram: Number(latestRate.gold18kPerGram),
            silverPerGram: Number(latestRate.silverPerGram),
            effectiveDate: formatDateOnly(latestRate.effectiveDate),
            isSampleRate: latestRate.isSampleRate,
            updatedAt: latestRate.updatedAt,
          }
        : null,
      upcomingCelebrations: [...upcomingBirthdays, ...upcomingAnniversaries]
        .sort((a, b) => (a.daysUntil ?? 999) - (b.daysUntil ?? 999))
        .slice(0, 8),
      campaignPerformance,
      engagementTrend,
      simulationDisclaimer:
        'Calls, WhatsApp deliveries, and sample metal rates shown in this demo sandbox are simulated.',
    });
  }),
);

analyticsRouter.get(
  '/detailed',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;

    const [customers, calls, messages, campaigns, offers] = await Promise.all([
      prisma.customer.findMany({ where: { tenantId } }),
      prisma.call.findMany({ where: { tenantId } }),
      prisma.message.findMany({ where: { tenantId } }),
      prisma.campaign.findMany({ where: { tenantId }, include: { recipients: true } }),
      prisma.offer.findMany({ where: { tenantId } }),
    ]);

    const languageCounts: Record<string, number> = {};
    const statusCounts: Record<string, number> = {};
    let whatsappOptIns = 0;
    let voiceOptIns = 0;

    for (const c of customers) {
      languageCounts[c.preferredLanguage] = (languageCounts[c.preferredLanguage] ?? 0) + 1;
      statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1;
      if (c.whatsappConsent) whatsappOptIns++;
      if (c.voiceConsent) voiceOptIns++;
    }

    const callOutcomeCounts: Record<string, number> = {};
    let totalCallDuration = 0;
    let completedCallCount = 0;
    for (const call of calls) {
      callOutcomeCounts[call.status] = (callOutcomeCounts[call.status] ?? 0) + 1;
      if (call.status === CallStatus.COMPLETED) {
        totalCallDuration += call.durationSeconds;
        completedCallCount++;
      }
    }

    const messageStatusCounts: Record<string, number> = {};
    for (const msg of messages) {
      messageStatusCounts[msg.status] = (messageStatusCounts[msg.status] ?? 0) + 1;
    }

    const campaignTypeCounts: Record<string, number> = {};
    for (const cmp of campaigns) {
      campaignTypeCounts[cmp.type] = (campaignTypeCounts[cmp.type] ?? 0) + 1;
    }

    sendSuccess(res, {
      languageDistribution: Object.entries(languageCounts).map(([language, count]) => ({
        language: language.toUpperCase(),
        count,
      })),
      customerStatusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      consentSummary: {
        totalCustomers: customers.length,
        whatsappOptIns,
        voiceOptIns,
        whatsappOptInRate:
          customers.length > 0 ? Math.round((whatsappOptIns / customers.length) * 100) : 0,
        voiceOptInRate:
          customers.length > 0 ? Math.round((voiceOptIns / customers.length) * 100) : 0,
      },
      callOutcomes: Object.entries(callOutcomeCounts).map(([status, count]) => ({
        status,
        count,
      })),
      averageCallDurationSec:
        completedCallCount > 0 ? Math.round(totalCallDuration / completedCallCount) : 0,
      messageStatuses: Object.entries(messageStatusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      channelComparison: [
        {
          channel: 'Voice AI (Simulated)',
          total: calls.length,
          successful: calls.filter((c) => c.status === CallStatus.COMPLETED).length,
        },
        {
          channel: 'WhatsApp (Simulated)',
          total: messages.length,
          successful: messages.filter(
            (m) => m.status === MessageStatus.DELIVERED || m.status === MessageStatus.READ,
          ).length,
        },
      ],
      campaignsByType: Object.entries(campaignTypeCounts).map(([type, count]) => ({
        type,
        count,
      })),
      offerSummary: {
        total: offers.length,
        active: offers.filter((o) => o.status === OfferStatus.ACTIVE).length,
        scheduled: offers.filter((o) => o.status === OfferStatus.SCHEDULED).length,
        expired: offers.filter((o) => o.status === OfferStatus.EXPIRED).length,
      },
      isSimulatedData: true,
    });
  }),
);
