import { GREETING_TEMPLATES, type GreetingTemplate } from '@jewelwish/shared';

export interface IImageBackgroundProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  getTemplatePalette(templateKey: string): GreetingTemplate;
}

export class LocalLuxuryTemplateProvider implements IImageBackgroundProvider {
  public readonly name = 'local-luxury-svg';
  public readonly isConfigured = true;
  public readonly isSimulated = false;

  getTemplatePalette(templateKey: string): GreetingTemplate {
    return (
      GREETING_TEMPLATES.find((t) => t.key === templateKey) ?? GREETING_TEMPLATES[0]
    );
  }
}

export class GeminiImageProviderStub implements IImageBackgroundProvider {
  public readonly name = 'gemini-imagen';
  public readonly isConfigured: boolean;
  public readonly isSimulated = false;

  constructor(apiKey: string) {
    this.isConfigured = Boolean(apiKey);
  }

  getTemplatePalette(templateKey: string): GreetingTemplate {
    // Future: generate AI backdrop art ONLY; text, names, and rates are ALWAYS
    // composited deterministically by GreetingRendererService.
    return (
      GREETING_TEMPLATES.find((t) => t.key === templateKey) ?? GREETING_TEMPLATES[0]
    );
  }
}
