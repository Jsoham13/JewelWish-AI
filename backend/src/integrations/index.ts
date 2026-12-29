import { env } from '../config/env';
import { GeminiProviderStub, MockGeminiProvider, type IConversationalAIProvider } from './ai/gemini.adapter';
import { ExotelProviderStub, MockExotelProvider, type IVoiceCallProvider } from './voice/exotel.adapter';
import { MockSTTProvider, type ISpeechToTextProvider } from './voice/stt.adapter';
import { MockTTSProvider, type ITextToSpeechProvider } from './voice/tts.adapter';
import {
  MetaWhatsAppCloudAdapterStub,
  MockWhatsAppProvider,
  type IWhatsAppProvider,
} from './whatsapp/whatsapp.adapter';
import {
  GeminiImageProviderStub,
  LocalLuxuryTemplateProvider,
  type IImageBackgroundProvider,
} from './image/image-gen.adapter';

export const aiProvider: IConversationalAIProvider =
  env.ENABLE_LIVE_AI && env.GEMINI_API_KEY
    ? new GeminiProviderStub(env.GEMINI_API_KEY, env.GEMINI_MODEL)
    : new MockGeminiProvider();

export const voiceProvider: IVoiceCallProvider =
  env.ENABLE_LIVE_VOICE && env.EXOTEL_ACCOUNT_SID && env.EXOTEL_API_KEY
    ? new ExotelProviderStub(
        env.EXOTEL_ACCOUNT_SID,
        env.EXOTEL_API_KEY,
        env.EXOTEL_API_TOKEN,
        env.EXOTEL_CALLER_ID,
      )
    : new MockExotelProvider();

export const sttProvider: ISpeechToTextProvider = new MockSTTProvider();
export const ttsProvider: ITextToSpeechProvider = new MockTTSProvider();

export const whatsappProvider: IWhatsAppProvider =
  env.ENABLE_LIVE_WHATSAPP && env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID
    ? new MetaWhatsAppCloudAdapterStub(
        env.WHATSAPP_ACCESS_TOKEN,
        env.WHATSAPP_PHONE_NUMBER_ID,
        env.WHATSAPP_API_VERSION,
      )
    : new MockWhatsAppProvider();

export const imageBackgroundProvider: IImageBackgroundProvider = env.GEMINI_API_KEY
  ? new GeminiImageProviderStub(env.GEMINI_API_KEY)
  : new LocalLuxuryTemplateProvider();

export function getIntegrationStatuses() {
  return [
    {
      key: 'gemini-ai',
      label: 'Gemini Conversational AI',
      activeProvider: aiProvider.name,
      mode: aiProvider.isSimulated ? 'MOCK_SIMULATION' : 'LIVE',
      credentialsPresent: Boolean(env.GEMINI_API_KEY),
      liveFlagEnabled: env.ENABLE_LIVE_AI,
      description: 'Generates personalized multilingual greetings and voice scripts.',
    },
    {
      key: 'exotel-voice',
      label: 'Exotel Outbound Calling',
      activeProvider: voiceProvider.name,
      mode: voiceProvider.isSimulated ? 'MOCK_SIMULATION' : 'LIVE',
      credentialsPresent: Boolean(
        env.EXOTEL_ACCOUNT_SID && env.EXOTEL_API_KEY && env.EXOTEL_API_TOKEN,
      ),
      liveFlagEnabled: env.ENABLE_LIVE_VOICE,
      description: 'Places outbound birthday, anniversary, and festive voice calls.',
    },
    {
      key: 'stt-engine',
      label: 'Speech-to-Text (STT)',
      activeProvider: sttProvider.name,
      mode: sttProvider.isSimulated ? 'MOCK_SIMULATION' : 'LIVE',
      credentialsPresent: Boolean(env.STT_API_KEY),
      liveFlagEnabled: false,
      description: 'Transcribes customer responses during interactive AI phone calls.',
    },
    {
      key: 'tts-engine',
      label: 'Text-to-Speech (TTS)',
      activeProvider: ttsProvider.name,
      mode: ttsProvider.isSimulated ? 'MOCK_SIMULATION' : 'LIVE',
      credentialsPresent: Boolean(env.TTS_API_KEY),
      liveFlagEnabled: false,
      description: 'Synthesizes natural regional-language voice audio for calls.',
    },
    {
      key: 'whatsapp-cloud',
      label: 'Meta WhatsApp Cloud API',
      activeProvider: whatsappProvider.name,
      mode: whatsappProvider.isSimulated ? 'MOCK_SIMULATION' : 'LIVE',
      credentialsPresent: Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
      liveFlagEnabled: env.ENABLE_LIVE_WHATSAPP,
      description: 'Delivers greeting cards, rate updates, and offers via WhatsApp.',
    },
    {
      key: 'greeting-renderer',
      label: 'Greeting Studio Renderer',
      activeProvider: 'local-deterministic-resvg',
      mode: 'ACTIVE_LOCAL',
      credentialsPresent: true,
      liveFlagEnabled: true,
      description:
        'Deterministic local SVG-to-PNG renderer. Ready for optional Gemini backdrop layer.',
    },
    {
      key: 'job-queue',
      label: 'Background Job Queue',
      activeProvider: env.REDIS_URL ? 'bullmq-ready' : 'in-process',
      mode: env.REDIS_URL ? 'CONFIGURED' : 'LOCAL_IN_PROCESS',
      credentialsPresent: Boolean(env.REDIS_URL),
      liveFlagEnabled: Boolean(env.REDIS_URL),
      description: 'Runs birthday scans and campaign dispatch without Redis in local MVP.',
    },
  ];
}
