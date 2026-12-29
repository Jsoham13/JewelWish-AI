export interface SynthesisResult {
  provider: string;
  isSimulated: boolean;
  audioFormat: string;
  estimatedDurationSec: number;
  note: string;
}

export interface ITextToSpeechProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  synthesize(text: string, language: string): Promise<SynthesisResult>;
}

export class MockTTSProvider implements ITextToSpeechProvider {
  public readonly name = 'mock-tts';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async synthesize(text: string, language: string): Promise<SynthesisResult> {
    const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
    return {
      provider: this.name,
      isSimulated: true,
      audioFormat: 'audio/wav',
      estimatedDurationSec: Math.max(4, Math.round(wordCount / 2.4)),
      note: `Mock TTS synthesis prepared for language "${language}".`,
    };
  }
}
