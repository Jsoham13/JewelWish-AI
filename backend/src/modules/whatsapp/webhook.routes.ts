import { Router } from 'express';
import { ConsentAction, ConsentChannel, CustomerStatus, MessageChannel, MessageStatus } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { recordAuditLog } from '../../lib/audit';
import { decryptSecret, verifyMetaWebhookSignature } from '../../lib/crypto';
import { asyncHandler } from '../../lib/http';

export const whatsappWebhookRouter = Router();

const OPT_OUT_KEYWORDS = new Set(['stop', 'unsubscribe', 'optout', 'opt out', 'cancel', 'बंद', 'रोको']);
const OPT_IN_KEYWORDS = new Set(['start', 'yes', 'subscribe', 'optin', 'opt in', 'शुरू']);

function mapMetaStatus(status: string): MessageStatus | null {
  switch (status?.toLowerCase()) {
    case 'sent':
      return MessageStatus.QUEUED;
    case 'delivered':
      return MessageStatus.DELIVERED;
    case 'read':
      return MessageStatus.READ;
    case 'failed':
      return MessageStatus.FAILED;
    default:
      return null;
  }
}

function phoneSuffix(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Meta WhatsApp Cloud API Webhook Verification Handshake.
 * Checks `hub.verify_token` against global env or any tenant's configured verify token.
 */
whatsappWebhookRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const mode = req.query['hub.mode'];
    const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge = req.query['hub.challenge'];

    if (mode !== 'subscribe' || !token) {
      res.status(403).send('Forbidden');
      return;
    }

    const matchesGlobal =
      Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

    const matchingTenant = matchesGlobal
      ? null
      : await prisma.tenant.findFirst({
          where: { whatsappVerifyToken: token, isActive: true },
          select: { id: true },
        });

    if (!matchesGlobal && !matchingTenant) {
      res.status(403).send('Invalid verify token');
      return;
    }

    res.status(200).type('text/plain').send(String(challenge ?? ''));
  }),
);

/**
 * Meta WhatsApp Cloud API Webhook Receiver.
 * Handles:
 * 1. Delivery status callbacks (`sent`, `delivered`, `read`, `failed`)
 * 2. Inbound customer replies including automatic `STOP` opt-out and `START` opt-in
 */
whatsappWebhookRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const rawBody = (req as any).rawBody as Buffer | undefined;
    const signature = typeof req.headers['x-hub-signature-256'] === 'string'
      ? req.headers['x-hub-signature-256']
      : undefined;

    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];

    // Locate tenant from first phone_number_id in payload (if present) for per-tenant signature secret
    const firstPhoneId = entries?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
    const tenant = firstPhoneId
      ? await prisma.tenant.findFirst({
          where: { whatsappPhoneId: String(firstPhoneId), isActive: true },
          select: { id: true, whatsappWebhookSecretEnc: true },
        })
      : null;

    const secret = decryptSecret(tenant?.whatsappWebhookSecretEnc) || env.WHATSAPP_APP_SECRET;
    if (secret && !verifyMetaWebhookSignature(rawBody, signature, secret)) {
      res.status(401).json({ success: false, error: 'Invalid webhook signature' });
      return;
    }

    let statusesProcessed = 0;
    let inboundProcessed = 0;

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value ?? {};
        const phoneNumberId = value?.metadata?.phone_number_id
          ? String(value.metadata.phone_number_id)
          : null;

        const scopedTenant = phoneNumberId
          ? await prisma.tenant.findFirst({
              where: { whatsappPhoneId: phoneNumberId, isActive: true },
              select: { id: true },
            })
          : tenant;

        // 1. Delivery status updates
        const statuses = Array.isArray(value?.statuses) ? value.statuses : [];
        for (const st of statuses) {
          const wamid = st?.id ? String(st.id) : null;
          const mappedStatus = mapMetaStatus(st?.status);
          if (!wamid || !mappedStatus) continue;

          const existingMsg = await prisma.message.findFirst({
            where: {
              externalMessageId: wamid,
              ...(scopedTenant ? { tenantId: scopedTenant.id } : {}),
            },
          });
          if (!existingMsg) continue;

          const eventTime = st?.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date();
          const errorDetail = Array.isArray(st?.errors) && st.errors[0]?.title
            ? String(st.errors[0].title)
            : null;

          await prisma.message.update({
            where: { id: existingMsg.id },
            data: {
              status: mappedStatus,
              ...(mappedStatus === MessageStatus.DELIVERED ? { deliveredAt: eventTime } : {}),
              ...(mappedStatus === MessageStatus.READ
                ? { deliveredAt: existingMsg.deliveredAt ?? eventTime, readAt: eventTime }
                : {}),
              ...(errorDetail ? { errorMessage: errorDetail } : {}),
              providerRawResponse: st,
            },
          });

          if (existingMsg.campaignId) {
            await prisma.campaignRecipient.updateMany({
              where: {
                tenantId: existingMsg.tenantId,
                campaignId: existingMsg.campaignId,
                customerId: existingMsg.customerId,
              },
              data: { whatsappStatus: mappedStatus },
            });
          }

          statusesProcessed++;
        }

        // 2. Inbound messages (automatic STOP / START compliance handling)
        const messages = Array.isArray(value?.messages) ? value.messages : [];
        for (const inbound of messages) {
          const from = inbound?.from ? String(inbound.from) : null;
          const textBody = inbound?.text?.body ? String(inbound.text.body).trim() : '';
          const wamid = inbound?.id ? String(inbound.id) : `INBOUND_${Date.now()}`;
          if (!from || !scopedTenant) continue;

          const suffix = phoneSuffix(from);
          const customer = await prisma.customer.findFirst({
            where: {
              tenantId: scopedTenant.id,
              mobileNumber: { endsWith: suffix },
            },
          });

          if (customer) {
            await prisma.message.create({
              data: {
                tenantId: scopedTenant.id,
                customerId: customer.id,
                channel: MessageChannel.WHATSAPP,
                direction: 'INBOUND',
                provider: 'meta-whatsapp-cloud',
                externalMessageId: wamid,
                isSimulated: false,
                language: customer.preferredLanguage,
                body: textBody || '[Non-text message]',
                status: MessageStatus.DELIVERED,
                deliveredAt: new Date(),
                providerRawResponse: inbound,
              },
            });

            const normalized = textBody.toLowerCase();
            if (OPT_OUT_KEYWORDS.has(normalized)) {
              await prisma.$transaction(async (tx) => {
                await tx.customer.update({
                  where: { id: customer.id },
                  data: {
                    whatsappConsent: false,
                    optedOutAt: new Date(),
                    status: !customer.voiceConsent ? CustomerStatus.OPTED_OUT : customer.status,
                  },
                });
                await tx.consentRecord.create({
                  data: {
                    tenantId: scopedTenant.id,
                    customerId: customer.id,
                    channel: ConsentChannel.WHATSAPP,
                    action: ConsentAction.OPT_OUT,
                    source: 'WHATSAPP_WEBHOOK_STOP',
                    notes: `Customer replied "${textBody}" on WhatsApp`,
                  },
                });
              });

              await recordAuditLog({
                tenantId: scopedTenant.id,
                action: 'CUSTOMER_WHATSAPP_AUTO_OPT_OUT',
                entityType: 'Customer',
                entityId: customer.id,
                metadata: { keyword: textBody },
              });
            } else if (OPT_IN_KEYWORDS.has(normalized)) {
              await prisma.$transaction(async (tx) => {
                await tx.customer.update({
                  where: { id: customer.id },
                  data: {
                    whatsappConsent: true,
                    optedOutAt: null,
                    status: customer.status === CustomerStatus.OPTED_OUT ? CustomerStatus.ACTIVE : customer.status,
                  },
                });
                await tx.consentRecord.create({
                  data: {
                    tenantId: scopedTenant.id,
                    customerId: customer.id,
                    channel: ConsentChannel.WHATSAPP,
                    action: ConsentAction.OPT_IN,
                    source: 'WHATSAPP_WEBHOOK_START',
                    notes: `Customer replied "${textBody}" on WhatsApp`,
                  },
                });
              });

              await recordAuditLog({
                tenantId: scopedTenant.id,
                action: 'CUSTOMER_WHATSAPP_AUTO_OPT_IN',
                entityType: 'Customer',
                entityId: customer.id,
                metadata: { keyword: textBody },
              });
            }

            inboundProcessed++;
          }
        }
      }
    }

    res.status(200).json({
      success: true,
      statusesProcessed,
      inboundProcessed,
    });
  }),
);
