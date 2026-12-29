import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { Resvg } from '@resvg/resvg-js';
import {
  DEFAULT_STORE_TAGLINE,
  LANGUAGE_MAP,
  type GreetingOccasion,
  type GreetingTemplate,
  type SupportedLanguage,
} from '@jewelwish/shared';
import { env } from '../../config/env';
import { LocalLuxuryTemplateProvider } from './image-gen.adapter';

export interface GreetingCardRenderInput {
  tenantId: string;
  storeName: string;
  storeTagline?: string | null;
  storeLogoDataUrl?: string | null;
  recipientName: string;
  occasion: GreetingOccasion;
  language: SupportedLanguage;
  templateKey: string;
  customMessage?: string;
  offerTitle?: string | null;
  offerDetail?: string | null;
  promoCode?: string | null;
  rates?: {
    gold24k: number;
    gold22k: number;
    gold18k: number;
    silver: number;
    isSampleRate: boolean;
  } | null;
}

export interface RenderedGreetingCard {
  fileName: string;
  relativePath: string;
  absolutePath: string;
  mimeType: 'image/png';
  fileSizeBytes: number;
  templateKey: string;
  svgPreview: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number, maxLines = 4): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s]*$/, '') + '…';
  }
  return lines;
}

function storeMonogram(storeName: string): string {
  const parts = storeName
    .split(/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return 'JW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function buildOrnamentSvg(template: GreetingTemplate): string {
  const a1 = template.accentPrimary;
  const a2 = template.accentSecondary;

  if (template.borderStyle === 'arch') {
    return `
      <rect x="44" y="44" width="992" height="992" fill="none" stroke="${a2}" stroke-width="1.5" opacity="0.65"/>
      <path d="M 140 990 L 140 360 Q 140 120 540 120 Q 940 120 940 360 L 940 990" fill="none" stroke="${a1}" stroke-width="2.5" opacity="0.85"/>
      <path d="M 162 970 L 162 368 Q 162 148 540 148 Q 918 148 918 368 L 918 970" fill="none" stroke="${a2}" stroke-width="1" opacity="0.6"/>
      <circle cx="540" cy="120" r="8" fill="${a1}"/>
    `;
  }

  if (template.borderStyle === 'corner-filigree') {
    return `
      <rect x="48" y="48" width="984" height="984" fill="none" stroke="${a1}" stroke-width="2" opacity="0.8"/>
      <rect x="66" y="66" width="948" height="948" fill="none" stroke="${a2}" stroke-width="1" opacity="0.55"/>
      <g stroke="${a1}" stroke-width="2" fill="none" opacity="0.9">
        <path d="M48 118 L118 118 L118 48"/>
        <path d="M1032 118 L962 118 L962 48"/>
        <path d="M48 962 L118 962 L118 1032"/>
        <path d="M1032 962 L962 962 L962 1032"/>
        <circle cx="83" cy="83" r="6" fill="${a1}"/>
        <circle cx="997" cy="83" r="6" fill="${a1}"/>
        <circle cx="83" cy="997" r="6" fill="${a1}"/>
        <circle cx="997" cy="997" r="6" fill="${a1}"/>
      </g>
    `;
  }

  if (template.borderStyle === 'lotus') {
    return `
      <rect x="44" y="44" width="992" height="992" rx="18" fill="none" stroke="${a1}" stroke-width="2.2" opacity="0.8"/>
      <rect x="64" y="64" width="952" height="952" rx="12" fill="none" stroke="${a2}" stroke-width="1" opacity="0.6"/>
      <g fill="${a1}" opacity="0.35">
        <path d="M540 82 Q565 112 540 132 Q515 112 540 82 Z"/>
        <path d="M540 948 Q565 978 540 998 Q515 978 540 948 Z"/>
        <path d="M90 540 Q120 515 140 540 Q120 565 90 540 Z"/>
        <path d="M990 540 Q960 515 940 540 Q960 565 990 540 Z"/>
      </g>
    `;
  }

  if (template.borderStyle === 'minimal-heirloom') {
    return `
      <rect x="56" y="56" width="968" height="968" fill="none" stroke="${a1}" stroke-width="1.5" opacity="0.7"/>
      <line x1="220" y1="92" x2="860" y2="92" stroke="${a2}" stroke-width="1" opacity="0.6"/>
      <line x1="220" y1="988" x2="860" y2="988" stroke="${a2}" stroke-width="1" opacity="0.6"/>
      <polygon points="540,46 550,56 540,66 530,56" fill="${a1}"/>
      <polygon points="540,1014 550,1024 540,1034 530,1024" fill="${a1}"/>
    `;
  }

  // double-frame (default)
  return `
    <rect x="40" y="40" width="1000" height="1000" rx="6" fill="none" stroke="${a1}" stroke-width="2.5" opacity="0.88"/>
    <rect x="58" y="58" width="964" height="964" rx="4" fill="none" stroke="${a2}" stroke-width="1.2" opacity="0.65"/>
    <polygon points="540,28 552,40 540,52 528,40" fill="${a1}"/>
    <polygon points="540,1028 552,1040 540,1052 528,1040" fill="${a1}"/>
    <polygon points="28,540 40,528 52,540 40,552" fill="${a1}"/>
    <polygon points="1028,540 1040,528 1052,540 1040,552" fill="${a1}"/>
  `;
}

/**
 * Deterministic SVG-to-PNG greeting card renderer.
 * Always composites customer names, offers, and gold/silver rates deterministically
 * (never relies on AI image models to render text).
 */
export class GreetingRendererService {
  private readonly templateProvider = new LocalLuxuryTemplateProvider();

  buildSvg(input: GreetingCardRenderInput): { svg: string; template: GreetingTemplate } {
    const template = this.templateProvider.getTemplatePalette(input.templateKey);
    const langInfo = LANGUAGE_MAP[input.language] ?? LANGUAGE_MAP.en;

    const headlineMap: Record<GreetingOccasion, string> = {
      BIRTHDAY: langInfo.birthdayHeadline,
      ANNIVERSARY: langInfo.anniversaryHeadline,
      FESTIVAL: langInfo.festivalHeadline,
      PROMOTIONAL: langInfo.promotionalHeadline,
    };

    const headline = headlineMap[input.occasion] ?? langInfo.birthdayHeadline;
    const message = (input.customMessage?.trim() || langInfo.defaultGreeting).slice(0, 260);
    const messageLines = wrapText(message, 46, 4);
    const tagline = (input.storeTagline?.trim() || DEFAULT_STORE_TAGLINE).slice(0, 72);
    const monogram = storeMonogram(input.storeName);

    const safeStoreName = escapeXml(input.storeName.toUpperCase());
    const safeTagline = escapeXml(tagline);
    const safeHeadline = escapeXml(headline);
    const safeRecipient = escapeXml(input.recipientName.trim() || 'Valued Patron');
    const safeMonogram = escapeXml(monogram);

    const occasionBadgeLabel = escapeXml(
      input.occasion === 'BIRTHDAY'
        ? 'BIRTHDAY CELEBRATION'
        : input.occasion === 'ANNIVERSARY'
          ? 'ANNIVERSARY CELEBRATION'
          : input.occasion === 'FESTIVAL'
            ? 'FESTIVE GREETINGS'
            : 'EXCLUSIVE PRIVILEGE',
    );

    const recipientFontSize = input.recipientName.length > 22 ? 52 : input.recipientName.length > 15 ? 62 : 72;

    const messageSvg = messageLines
      .map(
        (line, idx) =>
          `<text x="540" y="${578 + idx * 40}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="25" fill="${template.textSecondary}">${escapeXml(line)}</text>`,
      )
      .join('\n');

    const hasOffer = Boolean(input.offerTitle);
    const offerSvg = hasOffer
      ? `
        <g>
          <rect x="190" y="756" width="700" height="96" rx="10" fill="${template.accentPrimary}" fill-opacity="0.1" stroke="${template.accentPrimary}" stroke-width="1.2" stroke-opacity="0.7"/>
          <text x="540" y="794" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="bold" fill="${template.accentPrimary}">${escapeXml((input.offerTitle ?? '').slice(0, 56))}</text>
          <text x="540" y="828" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="${template.textPrimary}" opacity="0.9">${escapeXml(
            [input.offerDetail, input.promoCode ? `CODE: ${input.promoCode}` : null]
              .filter(Boolean)
              .join('  •  ')
              .slice(0, 82),
          )}</text>
        </g>
      `
      : '';

    const ratesY = hasOffer ? 892 : 828;
    const ratesSvg = input.rates
      ? `
        <g>
          <rect x="170" y="${ratesY}" width="740" height="66" rx="8" fill="#000000" fill-opacity="0.32" stroke="${template.accentSecondary}" stroke-width="1" stroke-opacity="0.55"/>
          <text x="540" y="${ratesY + 23}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" letter-spacing="2.2" fill="${template.accentPrimary}">${escapeXml(
            input.rates.isSampleRate ? 'SAMPLE STORE RATES (DEMO)' : 'TODAY’S STORE RATES',
          )}</text>
          <text x="540" y="${ratesY + 49}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="${template.textPrimary}">${escapeXml(
            `24K: ₹${input.rates.gold24k.toLocaleString('en-IN')}/g   •   22K: ₹${input.rates.gold22k.toLocaleString('en-IN')}/g   •   18K: ₹${input.rates.gold18k.toLocaleString('en-IN')}/g   •   Silver: ₹${input.rates.silver.toLocaleString('en-IN')}/g`,
          )}</text>
        </g>
      `
      : '';

    const logoClipId = 'storeLogoClip';
    const emblemSvg = input.storeLogoDataUrl
      ? `
  <defs>
    <clipPath id="${logoClipId}">
      <circle cx="540" cy="184" r="39"/>
    </clipPath>
  </defs>
  <circle cx="540" cy="184" r="46" fill="none" stroke="${template.accentPrimary}" stroke-width="2"/>
  <circle cx="540" cy="184" r="40" fill="${template.backgroundPrimary}" stroke="${template.accentSecondary}" stroke-width="1"/>
  <image href="${escapeXml(input.storeLogoDataUrl)}" x="501" y="145" width="78" height="78" preserveAspectRatio="xMidYMid slice" clip-path="url(#${logoClipId})"/>`
      : `
  <circle cx="540" cy="184" r="46" fill="none" stroke="${template.accentPrimary}" stroke-width="2"/>
  <circle cx="540" cy="184" r="39" fill="${template.accentPrimary}" fill-opacity="0.08" stroke="${template.accentSecondary}" stroke-width="1"/>
  <text x="540" y="196" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="30" font-weight="bold" letter-spacing="3" fill="${template.accentPrimary}">${safeMonogram}</text>`;

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="${template.backgroundSecondary}"/>
      <stop offset="100%" stop-color="${template.backgroundPrimary}"/>
    </radialGradient>
    <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${template.accentSecondary}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${template.accentPrimary}" stop-opacity="1"/>
      <stop offset="100%" stop-color="${template.accentSecondary}" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1080" height="1080" fill="url(#bgGlow)"/>

  <!-- Ornamental Frame -->
  ${buildOrnamentSvg(template)}

  <!-- Store Logo or Monogram Emblem -->
  ${emblemSvg}

  <!-- Store Branding -->
  <text x="540" y="274" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="28" letter-spacing="6" fill="${template.textPrimary}">${safeStoreName}</text>
  <text x="540" y="305" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" letter-spacing="2" fill="${template.textSecondary}">${safeTagline}</text>

  <!-- Divider -->
  <rect x="240" y="330" width="600" height="1.5" fill="url(#goldLine)"/>

  <!-- Occasion Pill -->
  <text x="540" y="378" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" letter-spacing="4" fill="${template.accentPrimary}">${occasionBadgeLabel}</text>

  <!-- Localized Headline -->
  <text x="540" y="428" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="34" fill="${template.textPrimary}">${safeHeadline}</text>

  <!-- Customer Name -->
  <text x="540" y="510" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${recipientFontSize}" font-weight="bold" fill="${template.accentPrimary}">${safeRecipient}</text>

  <!-- Small Ornament Under Name -->
  <line x1="390" y1="538" x2="690" y2="538" stroke="${template.accentSecondary}" stroke-width="1.2" opacity="0.8"/>
  <polygon points="540,532 546,538 540,544 534,538" fill="${template.accentPrimary}"/>

  <!-- Personalized Greeting Message -->
  ${messageSvg}

  <!-- Optional Promotional Offer -->
  ${offerSvg}

  <!-- Optional Gold & Silver Rates -->
  ${ratesSvg}

  <!-- Footer -->
  <text x="540" y="1008" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" letter-spacing="2.5" fill="${template.textSecondary}" opacity="0.72">CRAFTED WITH JEWELWISH AI  •  PERSONALIZED GREETING</text>
</svg>`;

    return { svg, template };
  }

  async renderToPng(input: GreetingCardRenderInput): Promise<RenderedGreetingCard> {
    const { svg } = this.buildSvg(input);
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 1080 },
      font: {
        loadSystemFonts: true,
        defaultFontFamily: 'Georgia',
      },
    });
    const pngData = resvg.render();
    const pngBuffer = pngData.asPng();

    const safeTenantDir = path.join(env.RESOLVED_STORAGE_DIR, input.tenantId);
    await fs.mkdir(safeTenantDir, { recursive: true });

    const slugName = input.recipientName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'patron';
    const fileName = `greeting-${slugName}-${crypto.randomUUID().slice(0, 8)}.png`;
    const relativePath = `${input.tenantId}/${fileName}`;
    const absolutePath = path.join(safeTenantDir, fileName);

    await fs.writeFile(absolutePath, pngBuffer);

    return {
      fileName,
      relativePath,
      absolutePath,
      mimeType: 'image/png',
      fileSizeBytes: pngBuffer.byteLength,
      templateKey: input.templateKey,
      svgPreview: svg,
    };
  }
}

export const greetingRendererService = new GreetingRendererService();
