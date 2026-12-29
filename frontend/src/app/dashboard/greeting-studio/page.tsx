'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Image as ImageIcon, Sparkles, Trash2 } from 'lucide-react';
import { GREETING_TEMPLATES, SUPPORTED_LANGUAGES, type GreetingOccasion } from '@jewelwish/shared';
import { apiRequest, downloadProtectedFile } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import { formatDateTime, formatINR, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

interface CustomerOption {
  id: string;
  fullName: string;
  preferredLanguage: string;
}

interface OfferOption {
  id: string;
  name: string;
  promoCode: string | null;
  discountType: string;
  discountValue: number;
}

interface RateSnapshot {
  gold24kPerGram: number;
  gold22kPerGram: number;
  gold18kPerGram: number;
  silverPerGram: number;
  isSampleRate: boolean;
}

interface SavedCard {
  id: string;
  recipientName: string;
  templateKey: string;
  language: string;
  fileName: string;
  fileSizeBytes: number;
  downloadUrl: string;
  hasFile: boolean;
  createdAt: string;
}

export default function GreetingStudioPage() {
  const { tenant } = useAuth();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [offers, setOffers] = useState<OfferOption[]>([]);
  const [latestRate, setLatestRate] = useState<RateSnapshot | null>(null);
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [storeLogoDataUrl, setStoreLogoDataUrl] = useState<string | null>(null);

  const [templateKey, setTemplateKey] = useState(GREETING_TEMPLATES[0].key);
  const [customerId, setCustomerId] = useState('');
  const [recipientName, setRecipientName] = useState('Priya Sharma');
  const [occasion, setOccasion] = useState<GreetingOccasion>('BIRTHDAY');
  const [language, setLanguage] = useState('en');
  const [offerId, setOfferId] = useState('');
  const [includeRates, setIncludeRates] = useState(true);
  const [customMessage, setCustomMessage] = useState(
    'Wishing you a luminous year ahead filled with prosperity, elegance, and timeless golden moments.',
  );

  const [generating, setGenerating] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<SavedCard | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [custRes, offerRes, rateRes, cardsRes, logoRes] = await Promise.all([
        apiRequest<CustomerOption[]>('/customers?limit=100'),
        apiRequest<OfferOption[]>('/offers'),
        apiRequest<{ latest: RateSnapshot | null }>('/rates'),
        apiRequest<SavedCard[]>('/greetings'),
        apiRequest<{ hasLogo: boolean; logoDataUrl: string | null }>('/tenant/logo').catch(() => ({
          data: { hasLogo: false, logoDataUrl: null },
        })),
      ]);
      setCustomers(custRes.data);
      setOffers(offerRes.data);
      setLatestRate(rateRes.data.latest);
      setSavedCards(cardsRes.data);
      setStoreLogoDataUrl(logoRes.data.logoDataUrl);

      // Respect query params if user clicked "Create Card" from Overview/Profile
      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        const qCustId = sp.get('customerId');
        const qOccasion = sp.get('occasion');
        if (qCustId) {
          const found = custRes.data.find((c) => c.id === qCustId);
          if (found) {
            setCustomerId(found.id);
            setRecipientName(found.fullName);
            setLanguage(found.preferredLanguage);
          }
        }
        if (qOccasion && ['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'PROMOTIONAL'].includes(qOccasion)) {
          setOccasion(qOccasion as GreetingOccasion);
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load studio data.',
      });
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeTemplate =
    GREETING_TEMPLATES.find((t) => t.key === templateKey) ?? GREETING_TEMPLATES[0];
  const activeLang =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];
  const activeOffer = offers.find((o) => o.id === offerId) ?? null;

  const headline =
    occasion === 'BIRTHDAY'
      ? activeLang.birthdayHeadline
      : occasion === 'ANNIVERSARY'
        ? activeLang.anniversaryHeadline
        : occasion === 'FESTIVAL'
          ? activeLang.festivalHeadline
          : activeLang.promotionalHeadline;

  const monogram = (tenant?.name ?? 'RH')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleGenerate = async () => {
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await apiRequest<SavedCard>('/greetings/generate', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerId || null,
          recipientName: recipientName.trim() || 'Valued Patron',
          occasion,
          language,
          templateKey,
          customMessage,
          offerId: offerId || null,
          includeRates,
        }),
      });
      setLastGenerated(res.data);
      setFeedback({
        type: 'success',
        text: `Greeting card PNG generated (${Math.round(res.data.fileSizeBytes / 1024)} KB) using deterministic local renderer.`,
      });
      const cardsRes = await apiRequest<SavedCard[]>('/greetings');
      setSavedCards(cardsRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate PNG greeting card.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteCard = async (id: string) => {
    try {
      await apiRequest(`/greetings/${id}`, { method: 'DELETE' });
      setSavedCards((prev) => prev.filter((c) => c.id !== id));
      if (lastGenerated?.id === id) setLastGenerated(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete greeting card.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Greeting Studio"
        subtitle="Create and download personalized luxury PNG greeting cards with deterministic text & rate rendering."
        actions={<Badge variant="gold">Local Deterministic Renderer</Badge>}
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls Panel */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold-400" />
              Card Composer
            </CardTitle>
            <CardDescription>
              Customer names, offers &amp; sample rates are never garbled by AI image models.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Template Style</Label>
              <div className="grid grid-cols-2 gap-2">
                {GREETING_TEMPLATES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTemplateKey(t.key)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      templateKey === t.key
                        ? 'border-gold-400 bg-gold-500/12'
                        : 'border-charcoal-700 bg-charcoal-900 hover:border-charcoal-600'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/20"
                        style={{ background: t.backgroundPrimary, boxShadow: `inset 0 0 0 2px ${t.accentPrimary}` }}
                      />
                      <span className="truncate text-xs font-medium text-ivory">{t.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="gs-customer">Pick Customer (Optional)</Label>
              <Select
                id="gs-customer"
                value={customerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCustomerId(id);
                  const found = customers.find((c) => c.id === id);
                  if (found) {
                    setRecipientName(found.fullName);
                    setLanguage(found.preferredLanguage);
                  }
                }}
              >
                <option value="">Custom recipient name</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({languageLabel(c.preferredLanguage)})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="gs-name">Recipient Display Name *</Label>
              <Input
                id="gs-name"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="gs-occ">Occasion</Label>
                <Select
                  id="gs-occ"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value as GreetingOccasion)}
                >
                  <option value="BIRTHDAY">Birthday</option>
                  <option value="ANNIVERSARY">Anniversary</option>
                  <option value="FESTIVAL">Festival</option>
                  <option value="PROMOTIONAL">Promotional</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="gs-lang">Language</Label>
                <Select
                  id="gs-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="gs-offer">Promotional Offer (Optional)</Label>
              <Select
                id="gs-offer"
                value={offerId}
                onChange={(e) => setOfferId(e.target.value)}
              >
                <option value="">No promotional offer</option>
                {offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} {o.promoCode ? `(${o.promoCode})` : ''}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="gs-msg">Custom Greeting Message</Label>
              <Textarea
                id="gs-msg"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                maxLength={260}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-ivory-muted">
              <input
                type="checkbox"
                checked={includeRates}
                onChange={(e) => setIncludeRates(e.target.checked)}
                className="accent-gold-500"
              />
              Include store’s latest sample gold &amp; silver rates strip
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button className="flex-1" onClick={() => void handleGenerate()} disabled={generating}>
                <ImageIcon className="h-4 w-4" />
                {generating ? 'Rendering PNG...' : 'Generate PNG Card'}
              </Button>
              {lastGenerated && (
                <Button
                  variant="outline"
                  onClick={() =>
                    void downloadProtectedFile(lastGenerated.downloadUrl, lastGenerated.fileName)
                  }
                >
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Live Luxury Card Preview */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Live Preview</CardTitle>
              <CardDescription>{activeTemplate.subtitle}</CardDescription>
            </div>
            <Badge variant="neutral">1080 × 1080 PNG</Badge>
          </CardHeader>
          <CardContent className="flex items-center justify-center">
            <div
              className="relative flex aspect-square w-full max-w-[500px] flex-col items-center justify-between overflow-hidden rounded-xl p-8 text-center shadow-2xl"
              style={{
                background: `radial-gradient(circle at 50% 35%, ${activeTemplate.backgroundSecondary}, ${activeTemplate.backgroundPrimary})`,
                border: `2px solid ${activeTemplate.accentPrimary}`,
              }}
            >
              {/* Inner hairline frame */}
              <div
                className="pointer-events-none absolute inset-3 rounded-lg"
                style={{ border: `1px solid ${activeTemplate.accentSecondary}90` }}
              />

              {/* Logo monogram & store header */}
              <div className="relative z-10 flex flex-col items-center">
                <div
                  className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full font-serif text-lg font-bold tracking-widest"
                  style={{
                    border: `1.5px solid ${activeTemplate.accentPrimary}`,
                    color: activeTemplate.accentPrimary,
                    backgroundColor: `${activeTemplate.accentPrimary}15`,
                  }}
                >
                  {storeLogoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={storeLogoDataUrl} alt="Store logo" className="h-full w-full object-cover" />
                  ) : (
                    monogram
                  )}
                </div>
                <p
                  className="mt-3 font-serif text-sm uppercase tracking-[0.22em]"
                  style={{ color: activeTemplate.textPrimary }}
                >
                  {tenant?.name ?? 'Royal Heritage Jewellers'}
                </p>
                <p className="mt-0.5 text-[10px]" style={{ color: activeTemplate.textSecondary }}>
                  {tenant?.tagline ?? 'Timeless Gold & Heirloom Craftsmanship'}
                </p>
              </div>

              {/* Greeting Core */}
              <div className="relative z-10 space-y-2.5 px-4">
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.26em]"
                  style={{ color: activeTemplate.accentPrimary }}
                >
                  {occasion} CELEBRATION
                </p>
                <p className="font-serif text-lg" style={{ color: activeTemplate.textPrimary }}>
                  {headline}
                </p>
                <p
                  className="font-serif text-3xl font-semibold sm:text-4xl"
                  style={{ color: activeTemplate.accentPrimary }}
                >
                  {recipientName || 'Valued Patron'}
                </p>
                <p
                  className="mx-auto max-w-sm font-serif text-xs leading-relaxed"
                  style={{ color: activeTemplate.textSecondary }}
                >
                  {customMessage}
                </p>
              </div>

              {/* Offer & Rates Footer */}
              <div className="relative z-10 w-full space-y-2 px-3">
                {activeOffer && (
                  <div
                    className="rounded-lg px-3 py-2"
                    style={{
                      backgroundColor: `${activeTemplate.accentPrimary}18`,
                      border: `1px solid ${activeTemplate.accentPrimary}88`,
                    }}
                  >
                    <p
                      className="font-serif text-xs font-semibold"
                      style={{ color: activeTemplate.accentPrimary }}
                    >
                      {activeOffer.name}
                    </p>
                    {activeOffer.promoCode && (
                      <p className="text-[10px]" style={{ color: activeTemplate.textPrimary }}>
                        CODE: {activeOffer.promoCode}
                      </p>
                    )}
                  </div>
                )}

                {includeRates && latestRate && (
                  <div
                    className="rounded-lg px-3 py-1.5"
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.34)',
                      border: `1px solid ${activeTemplate.accentSecondary}70`,
                    }}
                  >
                    <p
                      className="text-[9px] uppercase tracking-[0.18em]"
                      style={{ color: activeTemplate.accentPrimary }}
                    >
                      {latestRate.isSampleRate ? 'Sample Store Rates (Demo)' : 'Store Rates'}
                    </p>
                    <p className="text-[10px] font-medium" style={{ color: activeTemplate.textPrimary }}>
                      24K: {formatINR(latestRate.gold24kPerGram)}/g • 22K:{' '}
                      {formatINR(latestRate.gold22kPerGram)}/g • Silver:{' '}
                      {formatINR(latestRate.silverPerGram, 2)}/g
                    </p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Saved Gallery */}
      <Card>
        <CardHeader>
          <CardTitle>Generated Greeting Cards</CardTitle>
          <CardDescription>Download previously rendered PNG assets from this store.</CardDescription>
        </CardHeader>
        <CardContent>
          {savedCards.length === 0 ? (
            <p className="py-6 text-center text-xs text-ivory-dim">
              No greeting cards generated yet. Click “Generate PNG Card” above.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedCards.map((card) => (
                <div
                  key={card.id}
                  className="flex items-center justify-between rounded-xl border border-charcoal-700 bg-charcoal-900 p-3.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold text-ivory">{card.recipientName}</p>
                    <p className="text-[11px] text-ivory-dim">
                      {languageLabel(card.language)} • {card.templateKey}
                    </p>
                    <p className="text-[10px] text-ivory-dim">{formatDateTime(card.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {card.hasFile ? (
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => void downloadProtectedFile(card.downloadUrl, card.fileName)}
                        aria-label="Download PNG"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Badge variant="neutral">Sample</Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-red-300 hover:bg-red-500/15"
                      onClick={() => void handleDeleteCard(card.id)}
                      aria-label="Delete card"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
