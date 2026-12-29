import { LANGUAGE_MAP, type GreetingOccasion, type SupportedLanguage } from '@jewelwish/shared';

export interface GenerateGreetingInput {
  customerName: string;
  storeName: string;
  occasion: GreetingOccasion;
  language: SupportedLanguage;
  offerSummary?: string;
  gold22kRate?: number;
  silverRate?: number;
  isSampleRate?: boolean;
}

export interface GeneratedGreetingResult {
  provider: string;
  isSimulated: boolean;
  headline: string;
  message: string;
  voiceScript: string;
}

export interface IConversationalAIProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  generateGreeting(input: GenerateGreetingInput): Promise<GeneratedGreetingResult>;
}

export class MockGeminiProvider implements IConversationalAIProvider {
  public readonly name = 'mock-gemini';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async generateGreeting(input: GenerateGreetingInput): Promise<GeneratedGreetingResult> {
    const lang = LANGUAGE_MAP[input.language] ?? LANGUAGE_MAP.en;
    const headlineMap: Record<GreetingOccasion, string> = {
      BIRTHDAY: lang.birthdayHeadline,
      ANNIVERSARY: lang.anniversaryHeadline,
      FESTIVAL: lang.festivalHeadline,
      PROMOTIONAL: lang.promotionalHeadline,
    };
    const headline = headlineMap[input.occasion];
    const rateNote =
      input.gold22kRate !== undefined
        ? ` Today's ${input.isSampleRate !== false ? 'sample ' : ''}22K gold rate is ₹${input.gold22kRate.toLocaleString('en-IN')}/g.`
        : '';
    const offerNote = input.offerSummary ? ` Exclusive privilege: ${input.offerSummary}.` : '';

    const message = `${headline}, ${input.customerName}! ${lang.defaultGreeting} With warm regards from ${input.storeName}.${offerNote}${rateNote}`;
    const voiceScript = `Namaste ${input.customerName}! This is a personalized ${input.occasion.toLowerCase()} greeting from ${input.storeName}. ${headline}!${offerNote}${rateNote} We look forward to welcoming you at our showroom. Reply STOP on WhatsApp anytime to opt out.`;

    return {
      provider: this.name,
      isSimulated: true,
      headline,
      message,
      voiceScript,
    };
  }
}

export class GeminiProviderStub implements IConversationalAIProvider {
  public readonly name = 'gemini';
  public readonly isConfigured: boolean;
  public readonly isSimulated = false;

  constructor(private readonly apiKey: string, private readonly model: string) {
    this.isConfigured = Boolean(apiKey);
  }

  async generateGreeting(_input: GenerateGreetingInput): Promise<GeneratedGreetingResult> {
    throw new Error(
      `Live Gemini integration (${this.model}) is disabled in Stage 1 MVP. Set ENABLE_LIVE_AI=true and configure GEMINI_API_KEY to activate.`,
    );
  }
}
