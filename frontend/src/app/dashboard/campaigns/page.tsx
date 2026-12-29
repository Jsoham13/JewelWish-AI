'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Megaphone,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { GREETING_TEMPLATES, SUPPORTED_LANGUAGES } from '@jewelwish/shared';
import { apiRequest, downloadProtectedFile } from '@/lib/api';
import { formatDateTime, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface Campaign {
  id: string;
  name: string;
  type: 'BIRTHDAY' | 'ANNIVERSARY' | 'FESTIVAL' | 'PROMOTIONAL';
  status: 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'COMPLETED' | 'CANCELLED';
  channel: 'WHATSAPP' | 'VOICE' | 'BOTH';
  isSimulated: boolean;
  greetingMessage: string;
  language: string;
  offer: { id: string; name: string; promoCode: string | null } | null;
  executedAt: string | null;
  createdAt: string;
  stats: {
    totalRecipients: number;
    completed: number;
    skipped: number;
    pending: number;
    callsCount: number;
    messagesCount: number;
  };
}

interface EligibleCustomer {
  id: string;
  fullName: string;
  mobileNumber: string;
  preferredLanguage: string;
  whatsappConsent: boolean;
  voiceConsent: boolean;
  status: string;
  daysUntilBirthday: number | null;
  daysUntilAnniversary: number | null;
}

interface OfferItem {
  id: string;
  name: string;
  status: string;
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [eligible, setEligible] = useState<EligibleCustomer[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);

  const [previewData, setPreviewData] = useState<{
    campaignName: string;
    previews: Array<{
      customerId: string;
      customerName: string;
      language: string;
      whatsappConsent: boolean;
      voiceConsent: boolean;
      sampleMessage: string;
      sampleVoiceScript: string;
    }>;
  } | null>(null);

  const [detailData, setDetailData] = useState<any | null>(null);

  const [form, setForm] = useState({
    name: '',
    type: 'BIRTHDAY',
    channel: 'WHATSAPP',
    language: 'en',
    offerId: '',
    includeRates: true,
    includeGreetingCard: true,
    templateKey: GREETING_TEMPLATES[0].key,
    greetingMessage:
      'Warmest birthday wishes, {{customer_name}}! From all of us at {{store_name}}, enjoy {{offer}}. Sample 22K Gold: {{gold_22k}}/g.',
  });

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const [cmpRes, offerRes] = await Promise.all([
        apiRequest<Campaign[]>('/campaigns'),
        apiRequest<OfferItem[]>('/offers'),
      ]);
      setCampaigns(cmpRes.data);
      setOffers(offerRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load campaigns.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const loadEligible = useCallback(async (type: string) => {
    try {
      const res = await apiRequest<EligibleCustomer[]>(
        `/campaigns/eligible-customers?type=${type}&days=30`,
      );
      setEligible(res.data);
      setSelectedIds(res.data.map((c) => c.id));
    } catch {
      setEligible([]);
      setSelectedIds([]);
    }
  }, []);

  const openCreate = () => {
    setCreateOpen(true);
    void loadEligible(form.type);
  };

  const handleTypeChange = (nextType: string) => {
    setForm((prev) => ({
      ...prev,
      type: nextType,
      templateKey:
        nextType === 'ANNIVERSARY'
          ? 'pearl-anniversary'
          : nextType === 'FESTIVAL'
            ? 'heritage-arch'
            : 'royal-velvet-gold',
    }));
    void loadEligible(nextType);
  };

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setFeedback({ type: 'error', text: 'Select at least one customer recipient.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          offerId: form.offerId || null,
          customerIds: selectedIds,
        }),
      });
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, name: '' }));
      setFeedback({ type: 'success', text: 'Campaign created in safe simulation mode.' });
      await loadCampaigns();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create campaign.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async (id: string) => {
    try {
      const res = await apiRequest<any>(`/campaigns/${id}/preview`, { method: 'POST' });
      setPreviewData(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Preview failed.',
      });
    }
  };

  const handleExecute = async (c: Campaign) => {
    setExecutingId(c.id);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        summary: {
          completedCount: number;
          skippedCount: number;
          callsCreated: number;
          messagesCreated: number;
          cardsGenerated: number;
        };
      }>(`/campaigns/${c.id}/execute`, { method: 'POST' });
      const s = res.data.summary;
      setFeedback({
        type: 'success',
        text: `Simulated "${c.name}": ${s.completedCount} reached, ${s.skippedCount} skipped (no consent), ${s.callsCreated} simulated calls, ${s.messagesCreated} WhatsApp deliveries, ${s.cardsGenerated} greeting cards generated.`,
      });
      await loadCampaigns();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Campaign execution failed.',
      });
    } finally {
      setExecutingId(null);
    }
  };

  const handleViewDetail = async (id: string) => {
    try {
      const res = await apiRequest<any>(`/campaigns/${id}`);
      setDetailData(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load campaign details.',
      });
    }
  };

  const handleDelete = async (c: Campaign) => {
    try {
      await apiRequest(`/campaigns/${c.id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: `Deleted campaign "${c.name}".` });
      await loadCampaigns();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Delete failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        subtitle="Orchestrate birthday, anniversary, festival, and promotional outreach in safe simulation mode."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Create Campaign
          </Button>
        }
      />

      <SimulationBanner
        title="Simulation Execution Only"
        message="Running a campaign generates local PNG cards and logs simulated Voice AI calls and mock WhatsApp messages while strictly skipping opted-out patrons."
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-ivory-muted">Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns created yet"
          description="Create your first simulated birthday campaign targeting upcoming celebrations."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Create Campaign
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {campaigns.map((c) => (
            <Card key={c.id} className="transition-colors hover:border-gold-500/35">
              <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-xl font-semibold text-ivory">{c.name}</h3>
                    <Badge variant="gold">{c.type}</Badge>
                    <Badge variant={c.status === 'COMPLETED' ? 'success' : c.status === 'DRAFT' ? 'neutral' : 'info'}>
                      {c.status}
                    </Badge>
                    <Badge variant="info">{c.channel}</Badge>
                    <Badge variant={c.isSimulated ? 'warning' : 'success'}>
                      {c.isSimulated ? 'Simulated' : 'Live WhatsApp'}
                    </Badge>
                  </div>
                  <p className="max-w-2xl text-xs text-ivory-muted">{c.greetingMessage}</p>
                  <p className="text-[11px] text-ivory-dim">
                    {c.stats.totalRecipients} recipients • {c.stats.completed} reached •{' '}
                    {c.stats.skipped} skipped (no consent) • {c.stats.callsCount} sim calls •{' '}
                    {c.stats.messagesCount} sim WhatsApp
                    {c.offer ? ` • Offer: ${c.offer.name}` : ''}
                    {c.executedAt ? ` • Executed ${formatDateTime(c.executedAt)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void handlePreview(c.id)}>
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void handleViewDetail(c.id)}>
                    Results
                  </Button>
                  {c.status !== 'COMPLETED' && (
                    <Button
                      size="sm"
                      disabled={executingId === c.id}
                      onClick={() => void handleExecute(c)}
                    >
                      <Play className="h-3.5 w-3.5" />
                      {executingId === c.id ? 'Simulating...' : 'Run Simulation'}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-red-300 hover:bg-red-500/15"
                    onClick={() => void handleDelete(c)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Campaign Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Simulated Campaign"
        description="Select eligible patrons, attach an offer, and preview personalized messages before running."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cmp-name">Campaign Name *</Label>
              <Input
                id="cmp-name"
                placeholder="e.g., January Birthday Wishes"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="cmp-type">Campaign Type</Label>
              <Select
                id="cmp-type"
                value={form.type}
                onChange={(e) => handleTypeChange(e.target.value)}
              >
                <option value="BIRTHDAY">Birthday Campaign</option>
                <option value="ANNIVERSARY">Anniversary Campaign</option>
                <option value="FESTIVAL">Festival Campaign</option>
                <option value="PROMOTIONAL">Promotional Campaign</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="cmp-channel">Channel</Label>
              <Select
                id="cmp-channel"
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value })}
              >
                <option value="WHATSAPP">WhatsApp (Live / Mock)</option>
                <option value="BOTH">WhatsApp + Voice AI (Voice Simulated)</option>
                <option value="VOICE">Voice AI Only (Simulated — Stage 2B)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="cmp-lang">Default Language</Label>
              <Select
                id="cmp-lang"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cmp-offer">Attach Offer (Optional)</Label>
              <Select
                id="cmp-offer"
                value={form.offerId}
                onChange={(e) => setForm({ ...form, offerId: e.target.value })}
              >
                <option value="">No offer attached</option>
                {offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.status})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="cmp-msg">Greeting Message Template *</Label>
            <Textarea
              id="cmp-msg"
              value={form.greetingMessage}
              onChange={(e) => setForm({ ...form, greetingMessage: e.target.value })}
              required
            />
            <p className="mt-1 text-[10px] text-ivory-dim">
              Variables: <code>{'{{customer_name}}'}</code>, <code>{'{{store_name}}'}</code>,{' '}
              <code>{'{{offer}}'}</code>, <code>{'{{gold_22k}}'}</code>
            </p>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-ivory-muted">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.includeRates}
                onChange={(e) => setForm({ ...form, includeRates: e.target.checked })}
                className="accent-gold-500"
              />
              Include sample gold &amp; silver rates
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.includeGreetingCard}
                onChange={(e) => setForm({ ...form, includeGreetingCard: e.target.checked })}
                className="accent-gold-500"
              />
              Auto-generate PNG greeting cards
            </label>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label className="mb-0">
                Eligible Customers ({selectedIds.length} / {eligible.length} selected)
              </Label>
              <button
                type="button"
                className="text-[11px] text-gold-400 hover:underline"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === eligible.length ? [] : eligible.map((c) => c.id),
                  )
                }
              >
                {selectedIds.length === eligible.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-charcoal-700 bg-charcoal-900 p-2.5">
              {eligible.length === 0 ? (
                <p className="py-4 text-center text-xs text-ivory-dim">
                  No eligible customers for this occasion in the next 30 days.
                </p>
              ) : (
                eligible.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-charcoal-800"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleRecipient(c.id)}
                        className="accent-gold-500"
                      />
                      <span className="font-medium text-ivory">{c.fullName}</span>
                      <span className="text-[11px] text-ivory-dim">
                        {languageLabel(c.preferredLanguage)}
                      </span>
                    </span>
                    <span className="flex gap-1">
                      {!c.whatsappConsent && !c.voiceConsent ? (
                        <Badge variant="danger">Opted Out</Badge>
                      ) : (
                        <>
                          {c.whatsappConsent && <Badge variant="success">WA</Badge>}
                          {c.voiceConsent && <Badge variant="gold">Voice</Badge>}
                        </>
                      )}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Campaign'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={`Preview: ${previewData?.campaignName ?? ''}`}
        description="Sample personalized messages & voice scripts (Simulation Mode)."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          {previewData?.previews.map((p) => (
            <div
              key={p.customerId}
              className="space-y-2 rounded-xl border border-charcoal-700 bg-charcoal-900 p-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gold-300">
                  {p.customerName} ({languageLabel(p.language)})
                </span>
                <div className="flex gap-1">
                  <Badge variant={p.whatsappConsent ? 'success' : 'danger'}>
                    WA {p.whatsappConsent ? 'OK' : 'No'}
                  </Badge>
                  <Badge variant={p.voiceConsent ? 'success' : 'danger'}>
                    Voice {p.voiceConsent ? 'OK' : 'No'}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-ivory-dim">WhatsApp Draft</p>
                <p className="mt-1 text-ivory-muted">{p.sampleMessage}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-ivory-dim">Voice AI Script</p>
                <p className="mt-1 italic text-ivory-dim">{p.sampleVoiceScript}</p>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Results Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Campaign Results: ${detailData?.name ?? ''}`}
        description="Per-recipient simulated execution log and consent enforcement."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-2 text-xs">
          {detailData?.recipients?.map((r: any) => (
            <div
              key={r.id}
              className="flex flex-col gap-2 rounded-lg border border-charcoal-700 bg-charcoal-900 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-semibold text-ivory">{r.customer.fullName}</p>
                <p className="text-[11px] text-ivory-dim">
                  {r.errorMessage ?? r.personalizedMessage ?? 'Pending execution'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant={
                    r.status === 'COMPLETED'
                      ? 'success'
                      : r.status === 'SKIPPED_NO_CONSENT'
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  {r.status === 'COMPLETED' && <CheckCircle2 className="h-3 w-3" />}
                  {r.status}
                </Badge>
                {r.downloadUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void downloadProtectedFile(r.downloadUrl, r.mediaAsset?.fileName ?? 'card.png')
                    }
                  >
                    PNG
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
