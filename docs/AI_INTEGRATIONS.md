# JewelWish AI — Modular AI & Channel Integrations

All external providers live behind TypeScript adapter interfaces in `backend/src/integrations/`. During Stage 1 development, **zero API keys or paid subscriptions are needed**.

| Capability | Interface | Default Adapter (Local MVP) | Future Production Adapter |
|---|---|---|---|
| Conversational AI | `IConversationalAIProvider` | `MockGeminiProvider` | `GeminiProviderStub` (`GEMINI_API_KEY`) |
| Outbound Voice | `IVoiceCallProvider` | `MockExotelProvider` | `ExotelProviderStub` (`EXOTEL_*`) |
| Speech-to-Text | `ISpeechToTextProvider` | `MockSTTProvider` | Deepgram / Whisper / Google STT |
| Text-to-Speech | `ITextToSpeechProvider` | `MockTTSProvider` | ElevenLabs / Google TTS / Sarvam |
| Messaging | `IWhatsAppProvider` | `MockWhatsAppProvider` | `MetaWhatsAppCloudAdapterStub` |
| Greeting Images | `IImageBackgroundProvider` | `LocalLuxuryTemplateProvider` + `@resvg/resvg-js` | `GeminiImageProviderStub` (backdrop only!) |
| Background Queue | `IJobQueue` (`workers/`) | `InProcessJobQueue` | `BullMQAdapterStub` (`REDIS_URL`) |

## Deterministic Text Guarantee for Greeting Studio

When `GeminiImageProviderStub` is later activated to generate bespoke decorative backgrounds, **customer names, gold/silver rates, promo codes, and offer details will continue to be composited deterministically** inside `GreetingRendererService` via SVG-to-PNG rasterization. This prevents garbled or hallucinated text/pricing in customer-facing cards.

## Activating Live Providers Later

1. Implement the HTTP calls inside the relevant `*ProviderStub` class.
2. Add verified credentials to `backend/.env` (never commit `.env`).
3. Flip the corresponding safety flag (`ENABLE_LIVE_AI=true`, `ENABLE_LIVE_VOICE=true`, or `ENABLE_LIVE_WHATSAPP=true`).
4. Verify customer opt-in consent, DND/TRAI compliance (for Indian outbound calls), and Meta template approvals before enabling live sends.
