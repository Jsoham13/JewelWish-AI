export interface TranscriptionResult {
  provider: string;
  isSimulated: boolean;
  language: string;
  text: string;
  confidence: number;
}

export interface ISpeechToTextProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  transcribe(audioBuffer: Buffer, language: string): Promise<TranscriptionResult>;
}

export class MockSTTProvider implements ISpeechToTextProvider {
  public readonly name = 'mock-stt';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async transcribe(_audioBuffer: Buffer, language: string): Promise<TranscriptionResult> {
    return {
      provider: this.name,
      isSimulated: true,
      language,
      text: '[Simulated transcription] Thank you for the wishes!',
      confidence: 0.96,
    };
  }
}
