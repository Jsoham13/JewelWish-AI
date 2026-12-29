import type { SupportedLanguage, TranscriptLine } from '@jewelwish/shared';

export interface OutboundCallRequest {
  tenantId: string;
  customerName: string;
  phoneNumber: string;
  storeName: string;
  language: SupportedLanguage;
  occasion: string;
  scriptSummary: string;
  offerSummary?: string;
  gold22kRate?: number;
}

export interface OutboundCallResult {
  provider: string;
  externalCallId: string;
  isSimulated: boolean;
  status: 'COMPLETED' | 'NO_ANSWER' | 'FAILED';
  durationSeconds: number;
  transcript: TranscriptLine[];
  startedAt: Date;
  endedAt: Date;
}

export interface IVoiceCallProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  placeOutboundCall(request: OutboundCallRequest): Promise<OutboundCallResult>;
}

export class MockExotelProvider implements IVoiceCallProvider {
  public readonly name = 'mock-exotel';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async placeOutboundCall(request: OutboundCallRequest): Promise<OutboundCallResult> {
    const startedAt = new Date();
    // Deterministic-feel simulation: ~88% answered, ~12% no answer
    const answered = Math.random() > 0.12;
    const durationSeconds = answered ? 32 + Math.floor(Math.random() * 48) : 0;
    const endedAt = new Date(startedAt.getTime() + durationSeconds * 1000);

    const rateLine = request.gold22kRate
      ? ` As a quick update, today's sample 22K gold rate is ₹${request.gold22kRate.toLocaleString('en-IN')} per gram.`
      : '';
    const offerLine = request.offerSummary ? ` ${request.offerSummary}` : '';

    const transcript: TranscriptLine[] = answered
      ? [
          {
            speaker: 'AI_AGENT',
            timestampSec: 0,
            text: `[Simulated ${request.language.toUpperCase()} Call] Namaste ${request.customerName}! Calling from ${request.storeName} with warm ${request.occasion.toLowerCase()} wishes.`,
          },
          {
            speaker: 'CUSTOMER',
            timestampSec: 8,
            text: 'Thank you so much for remembering and calling!',
          },
          {
            speaker: 'AI_AGENT',
            timestampSec: 14,
            text: `${request.scriptSummary}${offerLine}${rateLine}`,
          },
          {
            speaker: 'CUSTOMER',
            timestampSec: 27,
            text: 'That sounds lovely. Please share the greeting card on WhatsApp too.',
          },
          {
            speaker: 'AI_AGENT',
            timestampSec: 34,
            text: `Absolutely! Sending your personalized greeting card right away. Have a wonderful day from ${request.storeName}.`,
          },
        ]
      : [];

    return {
      provider: this.name,
      externalCallId: `SIM_EXO_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      isSimulated: true,
      status: answered ? 'COMPLETED' : 'NO_ANSWER',
      durationSeconds,
      transcript,
      startedAt,
      endedAt,
    };
  }
}

export class ExotelProviderStub implements IVoiceCallProvider {
  public readonly name = 'exotel';
  public readonly isConfigured: boolean;
  public readonly isSimulated = false;

  constructor(accountSid: string, apiKey: string, apiToken: string, callerId: string) {
    this.isConfigured = Boolean(accountSid && apiKey && apiToken && callerId);
  }

  async placeOutboundCall(_request: OutboundCallRequest): Promise<OutboundCallResult> {
    throw new Error(
      'Live Exotel calling is disabled. Configure Exotel credentials and set ENABLE_LIVE_VOICE=true only after compliance approval.',
    );
  }
}
