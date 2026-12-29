import fs from 'fs/promises';
import path from 'path';
import type { SupportedLanguage } from '@jewelwish/shared';
import { env } from '../../config/env';
import { decryptSecret } from '../../lib/crypto';

export interface SendWhatsAppRequest {
  tenantId: string;
  toPhoneNumber: string;
  customerName: string;
  body: string;
  templateName?: string;
  templateVariables?: string[];
  language: SupportedLanguage;
  mediaAssetPath?: string | null;
}

export interface SendWhatsAppResult {
  provider: string;
  externalMessageId: string;
  isSimulated: boolean;
  status: 'SIMULATED_SENT' | 'DELIVERED' | 'QUEUED' | 'FAILED';
  sentAt: Date;
  deliveredAt: Date | null;
  rawResponse?: unknown;
  errorMessage?: string | null;
}

export interface MetaConnectionCheckResult {
  ok: boolean;
  verifiedName?: string;
  displayPhoneNumber?: string;
  qualityRating?: string;
  status?: string;
  error?: string;
}

export interface IWhatsAppProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  sendMessage(request: SendWhatsAppRequest): Promise<SendWhatsAppResult>;
  verifyConnection?(): Promise<MetaConnectionCheckResult>;
}

/**
 * Converts phone numbers to WhatsApp Cloud API E.164 digits-only format.
 * 10-digit Indian mobile numbers are prefixed with `91`.
 */
export function normalizeE164Digits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export class MockWhatsAppProvider implements IWhatsAppProvider {
  public readonly name = 'mock-whatsapp';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async sendMessage(_request: SendWhatsAppRequest): Promise<SendWhatsAppResult> {
    const now = new Date();
    return {
      provider: this.name,
      externalMessageId: `SIM_WA_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      isSimulated: true,
      status: 'DELIVERED',
      sentAt: now,
      deliveredAt: new Date(now.getTime() + 1200),
      rawResponse: { mock: true },
    };
  }

  async verifyConnection(): Promise<MetaConnectionCheckResult> {
    return {
      ok: true,
      verifiedName: 'Mock Sandbox Provider',
      displayPhoneNumber: 'Simulation Mode',
      qualityRating: 'MOCK',
      status: 'MOCK_CONNECTED',
    };
  }
}

/**
 * Production Meta WhatsApp Cloud API adapter using Node 24 built-in fetch/FormData/Blob.
 * Uploads PNG greeting cards directly to Meta's `/media` endpoint so no public S3 bucket
 * is required during initial pilot store rollouts.
 */
export class MetaWhatsAppCloudProvider implements IWhatsAppProvider {
  public readonly name = 'meta-whatsapp-cloud';
  public readonly isConfigured: boolean;
  public readonly isSimulated = false;

  constructor(
    private readonly accessToken: string,
    private readonly phoneNumberId: string,
    private readonly apiVersion: string = 'v21.0',
  ) {
    this.isConfigured = Boolean(accessToken && phoneNumberId);
  }

  private get graphBase(): string {
    return `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}`;
  }

  async verifyConnection(): Promise<MetaConnectionCheckResult> {
    if (!this.isConfigured) {
      return { ok: false, error: 'Missing WhatsApp Access Token or Phone Number ID.' };
    }
    try {
      const url = `${this.graphBase}?fields=verified_name,display_phone_number,quality_rating,status`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        return {
          ok: false,
          error: json?.error?.message ?? `Meta Graph API returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        verifiedName: json.verified_name,
        displayPhoneNumber: json.display_phone_number,
        qualityRating: json.quality_rating,
        status: json.status,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Meta Graph API.',
      };
    }
  }

  async uploadMedia(relativePath: string, mimeType = 'image/png'): Promise<string | null> {
    const absolutePath = path.resolve(env.RESOLVED_STORAGE_DIR, relativePath);
    if (!absolutePath.startsWith(path.resolve(env.RESOLVED_STORAGE_DIR))) {
      return null;
    }
    try {
      const fileBuffer = await fs.readFile(absolutePath);
      const blob = new Blob([new Uint8Array(fileBuffer)], { type: mimeType });
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');
      form.append('type', mimeType);
      form.append('file', blob, path.basename(absolutePath));

      const res = await fetch(`${this.graphBase}/media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.accessToken}` },
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as any;
      if (!res.ok || !json?.id) {
        console.error('Meta media upload failed:', json);
        return null;
      }
      return String(json.id);
    } catch (err) {
      console.error('Meta media upload error:', err);
      return null;
    }
  }

  async sendMessage(request: SendWhatsAppRequest): Promise<SendWhatsAppResult> {
    if (!this.isConfigured) {
      throw new Error(
        'Meta WhatsApp Cloud API is missing Access Token or Phone Number ID.',
      );
    }

    const to = normalizeE164Digits(request.toPhoneNumber);
    const sentAt = new Date();
    let mediaId: string | null = null;

    if (request.mediaAssetPath) {
      mediaId = await this.uploadMedia(request.mediaAssetPath, 'image/png');
    }

    let payload: Record<string, unknown>;
    if (request.templateName && request.templateVariables && request.templateVariables.length > 0) {
      const components: Array<Record<string, unknown>> = [];
      if (mediaId) {
        components.push({
          type: 'header',
          parameters: [{ type: 'image', image: { id: mediaId } }],
        });
      }
      components.push({
        type: 'body',
        parameters: request.templateVariables.map((v) => ({ type: 'text', text: v })),
      });
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: request.templateName,
          language: { code: request.language || 'en' },
          components,
        },
      };
    } else if (mediaId) {
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'image',
        image: {
          id: mediaId,
          caption: request.body,
        },
      };
    } else {
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { body: request.body, preview_url: false },
      };
    }

    const res = await fetch(`${this.graphBase}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      return {
        provider: this.name,
        externalMessageId: `FAILED_${Date.now()}`,
        isSimulated: false,
        status: 'FAILED',
        sentAt,
        deliveredAt: null,
        rawResponse: json,
        errorMessage: json?.error?.message ?? `Meta API returned HTTP ${res.status}`,
      };
    }

    const wamid = json?.messages?.[0]?.id ?? `wamid_${Date.now()}`;
    return {
      provider: this.name,
      externalMessageId: String(wamid),
      isSimulated: false,
      status: 'QUEUED',
      sentAt,
      deliveredAt: null,
      rawResponse: json,
      errorMessage: null,
    };
  }
}

export interface TenantWhatsAppCredentials {
  whatsappLiveEnabled: boolean;
  whatsappPhoneId: string | null;
  whatsappAccessTokenEnc: string | null;
}

/**
 * Resolves the active WhatsApp provider for a specific tenant.
 * Uses encrypted per-store DB credentials when live mode is explicitly enabled;
 * otherwise safely falls back to MockWhatsAppProvider.
 */
export function resolveWhatsAppProviderForTenant(
  tenant: TenantWhatsAppCredentials,
): IWhatsAppProvider {
  if (tenant.whatsappLiveEnabled) {
    const token = decryptSecret(tenant.whatsappAccessTokenEnc) || env.WHATSAPP_ACCESS_TOKEN;
    const phoneId = tenant.whatsappPhoneId || env.WHATSAPP_PHONE_NUMBER_ID;
    if (token && phoneId) {
      return new MetaWhatsAppCloudProvider(token, phoneId, env.WHATSAPP_API_VERSION);
    }
  }
  return new MockWhatsAppProvider();
}

export class MetaWhatsAppCloudAdapterStub extends MetaWhatsAppCloudProvider {}
