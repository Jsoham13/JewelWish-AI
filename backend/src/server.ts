import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`JewelWish AI backend listening on http://localhost:${env.PORT}`);
  console.log(`  Environment:    ${env.NODE_ENV}`);
  console.log(`  Live Voice:     ${env.ENABLE_LIVE_VOICE}`);
  console.log(`  Live WhatsApp:  ${env.ENABLE_LIVE_WHATSAPP}`);
  console.log(`  Live AI:        ${env.ENABLE_LIVE_AI}`);
});

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
