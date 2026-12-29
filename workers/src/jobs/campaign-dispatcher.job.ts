import type { PrismaClient } from '../../../backend/node_modules/.prisma/client';

export async function runCampaignDispatcherJob(prisma: PrismaClient): Promise<number> {
  const now = new Date();
  const dueCampaigns = await prisma.campaign.findMany({
    where: {
      status: 'SCHEDULED',
      isSimulated: true,
      scheduledAt: { lte: now },
    },
    select: { id: true, name: true, tenantId: true },
  });

  if (dueCampaigns.length === 0) {
    console.log('[CampaignDispatcher] No due scheduled campaigns found.');
    return 0;
  }

  for (const campaign of dueCampaigns) {
    console.log(
      `[CampaignDispatcher] Found due simulated campaign "${campaign.name}" (${campaign.id}). Trigger via API POST /api/v1/campaigns/${campaign.id}/execute.`,
    );
  }

  return dueCampaigns.length;
}
