export type UserRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF';

export type CustomerStatus = 'ACTIVE' | 'VIP' | 'INACTIVE' | 'OPTED_OUT';

export type ConsentChannel = 'WHATSAPP' | 'VOICE';

export type ConsentAction = 'OPT_IN' | 'OPT_OUT';

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'MAKING_CHARGE_PERCENT';

export type OfferStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'PAUSED';

export type CampaignType = 'BIRTHDAY' | 'ANNIVERSARY' | 'FESTIVAL' | 'PROMOTIONAL';

export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'COMPLETED' | 'CANCELLED';

export type CampaignChannel = 'WHATSAPP' | 'VOICE' | 'BOTH';

export type RecipientStatus =
  | 'PENDING'
  | 'SIMULATED_SENT'
  | 'COMPLETED'
  | 'SKIPPED_NO_CONSENT'
  | 'FAILED';

export type CallStatus =
  | 'QUEUED'
  | 'SIMULATED_RINGING'
  | 'COMPLETED'
  | 'NO_ANSWER'
  | 'FAILED'
  | 'SKIPPED_NO_CONSENT';

export type MessageChannel = 'WHATSAPP';

export type MessageStatus =
  | 'QUEUED'
  | 'SIMULATED_SENT'
  | 'DELIVERED'
  | 'READ'
  | 'FAILED'
  | 'SKIPPED_NO_CONSENT';

export type MediaAssetType = 'GREETING_CARD' | 'OFFER_BANNER' | 'STORE_LOGO';

export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';

export type SupportedLanguage = 'en' | 'hi' | 'mr' | 'gu' | 'ta' | 'te' | 'kn';

export type GreetingOccasion = 'BIRTHDAY' | 'ANNIVERSARY' | 'FESTIVAL' | 'PROMOTIONAL';

export interface LanguageOption {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  birthdayHeadline: string;
  anniversaryHeadline: string;
  festivalHeadline: string;
  promotionalHeadline: string;
  defaultGreeting: string;
}

export interface GreetingTemplate {
  key: string;
  name: string;
  subtitle: string;
  category: GreetingOccasion | 'ALL';
  backgroundPrimary: string;
  backgroundSecondary: string;
  accentPrimary: string;
  accentSecondary: string;
  textPrimary: string;
  textSecondary: string;
  borderStyle: 'double-frame' | 'arch' | 'corner-filigree' | 'lotus' | 'minimal-heirloom';
}

export interface WhatsAppTemplateDefinition {
  name: string;
  category: 'UTILITY' | 'MARKETING';
  language: SupportedLanguage;
  displayTitle: string;
  body: string;
  variables: string[];
  status: 'MOCK_APPROVED' | 'PENDING_META_APPROVAL';
}

export interface TranscriptLine {
  speaker: 'AI_AGENT' | 'CUSTOMER';
  timestampSec: number;
  text: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type WhatsAppSendMode = 'SIMULATION' | 'LIVE';

export type SaaSPlanCode = 'STARTER' | 'GROWTH' | 'ROYAL_ENTERPRISE';

export interface SaaSPlanDefinition {
  code: SaaSPlanCode;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  monthlyWhatsappQuota: number;
  maxCustomers: number;
  maxCampaigns: number;
  features: string[];
  recommended?: boolean;
}

