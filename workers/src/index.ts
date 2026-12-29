import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient } from '../../backend/node_modules/.prisma/client';
import { InProcessJobQueue } from './queue/queue.interface';
import { runBirthdayScannerJob } from './jobs/birthday-scanner.job';
import { runCampaignDispatcherJob } from './jobs/campaign-dispatcher.job';

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const prisma = new PrismaClient();
const queue = new InProcessJobQueue();

queue.process('birthday-scanner', async () => {
  await runBirthdayScannerJob(prisma, 7);
});

queue.process('campaign-dispatcher', async () => {
  await runCampaignDispatcherJob(prisma);
});

async function runSweep() {
  console.log(`[JewelWish Worker] Running sweep (driver: ${queue.driverName})...`);
  await queue.enqueue('birthday-scanner', {});
  await queue.enqueue('campaign-dispatcher', {});
}

async function main() {
  const once = process.argv.includes('--once');
  const intervalMs = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 60_000);

  await runSweep();

  if (once) {
    await prisma.$disconnect();
    console.log('[JewelWish Worker] Single sweep complete.');
    return;
  }

  console.log(`[JewelWish Worker] Polling every ${intervalMs}ms. Press Ctrl+C to stop.`);
  const timer = setInterval(() => {
    void runSweep().catch((err) => console.error('[JewelWish Worker] Sweep error:', err));
  }, intervalMs);

  const shutdown = async () => {
    clearInterval(timer);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch(async (err) => {
  console.error('[JewelWish Worker] Fatal error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
