'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileText, PhoneCall, Search } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@jewelwish/shared';
import { apiRequest } from '@/lib/api';
import { formatDateTime, formatDuration, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';
import { Input, Label, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface VoiceCall {
  id: string;
  provider: string;
  externalCallId: string | null;
  isSimulated: boolean;
  status: string;
  language: string;
  durationSeconds: number;
  scriptSummary: string | null;
  transcript: Array<{ speaker: string; timestampSec: number; text: string }> | null;
  createdAt: string;
  customer: { id: string; fullName: string; mobileNumber: string };
  campaign: { id: string; name: string; type: string } | null;
}

interface VoiceConfig {
  mode: string;
  activeProvider: string;
  exotelCallerId: string | null;
  liveFlagEnabled: boolean;
  exotelCredentialsConfigured: boolean;
  sttProvider: string;
  ttsProvider: string;
  notice: string;
}

interface CustomerOption {
  id: string;
  fullName: string;
  preferredLanguage: string;
  voiceConsent: boolean;
  status: string;
}

interface OfferOption {
  id: string;
  name: string;
}

export default function VoiceAIPage() {
  const [config, setConfig] = useState<VoiceConfig | null>(null);
  const [calls, setCalls] = useState<VoiceCall[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [offers, setOffers] = useState<OfferOption[]>([]);
  const [search, setSearch] = useState('');
  const [transcriptCall, setTranscriptCall] = useState<VoiceCall | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [calling, setCalling] = useState(false);

  const [form, setForm] = useState({
    customerId: '',
    language: 'en',
    occasion: 'BIRTHDAY',
    offerId: '',
    includeRates: true,
  });

  const loadData = useCallback(async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [cfgRes, callsRes, custRes, offerRes] = await Promise.all([
        apiRequest<VoiceConfig>('/voice/config'),
        apiRequest<VoiceCall[]>(`/voice/calls${qs}`),
        apiRequest<CustomerOption[]>('/customers?limit=100'),
        apiRequest<OfferOption[]>('/offers'),
      ]);
      setConfig(cfgRes.data);
      setCalls(callsRes.data);
      setCustomers(custRes.data);
      setOffers(offerRes.data);
      if (!form.customerId) {
        const firstConsented = custRes.data.find((c) => c.voiceConsent && c.status !== 'OPTED_OUT');
        if (firstConsented) {
          setForm((prev) => ({
            ...prev,
            customerId: firstConsented.id,
            language: firstConsented.preferredLanguage,
          }));
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load Voice AI data.',
      });
    }
  }, [search, form.customerId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSimulateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerId) return;
    setCalling(true);
    setFeedback(null);
    try {
      const res = await apiRequest<VoiceCall>('/voice/simulate-call', {
        method: 'POST',
        body: JSON.stringify({
          customerId: form.customerId,
          language: form.language,
          occasion: form.occasion,
          offerId: form.offerId || null,
          includeRates: form.includeRates,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Simulated call logged (${res.data.status}, ${formatDuration(res.data.durationSeconds)}).`,
      });
      setTranscriptCall(res.data);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Simulated call failed.',
      });
    } finally {
      setCalling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Voice AI"
        subtitle="Outbound birthday & anniversary calling simulator with modular Exotel / STT / TTS adapters."
        actions={<Badge variant="gold">Simulated Only — No Real Calls</Badge>}
      />

      <SimulationBanner
        title="Exotel Sandbox Adapter"
        message={
          config?.notice ??
          'All calls shown here are simulated using the MockExotelProvider adapter. Zero real phone calls are placed.'
        }
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Simulate Outbound Call */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PhoneCall className="h-4 w-4 text-gold-400" />
              Simulate AI Outbound Call
            </CardTitle>
            <CardDescription>
              Generates a multilingual AI script &amp; simulated transcript respecting voice consent.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSimulateCall} className="space-y-3.5">
              <div>
                <Label htmlFor="v-cust">Customer</Label>
                <Select
                  id="v-cust"
                  value={form.customerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const found = customers.find((c) => c.id === id);
                    setForm((prev) => ({
                      ...prev,
                      customerId: id,
                      language: found?.preferredLanguage ?? prev.language,
                    }));
                  }}
                  required
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} {!c.voiceConsent || c.status === 'OPTED_OUT' ? '(No Voice Consent)' : ''}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="v-lang">Language</Label>
                  <Select
                    id="v-lang"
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
                  <Label htmlFor="v-occ">Occasion</Label>
                  <Select
                    id="v-occ"
                    value={form.occasion}
                    onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                  >
                    <option value="BIRTHDAY">Birthday</option>
                    <option value="ANNIVERSARY">Anniversary</option>
                    <option value="FESTIVAL">Festival</option>
                    <option value="PROMOTIONAL">Promotional</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="v-offer">Offer Mention (Optional)</Label>
                <Select
                  id="v-offer"
                  value={form.offerId}
                  onChange={(e) => setForm({ ...form, offerId: e.target.value })}
                >
                  <option value="">No offer</option>
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </div>
              <label className="flex items-center gap-2 text-xs text-ivory-muted">
                <input
                  type="checkbox"
                  checked={form.includeRates}
                  onChange={(e) => setForm({ ...form, includeRates: e.target.checked })}
                  className="accent-gold-500"
                />
                Mention sample 22K gold rate
              </label>
              <Button type="submit" className="w-full" disabled={calling}>
                <PhoneCall className="h-4 w-4" />
                {calling ? 'Simulating Call...' : 'Place Simulated Call'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Provider Readiness */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Voice Pipeline Readiness</CardTitle>
            <CardDescription>Modular adapter status for future live telephony activation</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              {
                title: 'Telephony Adapter',
                value: config?.activeProvider ?? 'mock-exotel',
                badge: config?.exotelCredentialsConfigured ? 'Keys Present' : 'Mock Mode',
              },
              {
                title: 'Caller ID',
                value: config?.exotelCallerId ?? 'Not configured',
                badge: 'Optional',
              },
              {
                title: 'Speech-to-Text (STT)',
                value: config?.sttProvider ?? 'mock-stt',
                badge: 'Stub Ready',
              },
              {
                title: 'Text-to-Speech (TTS)',
                value: config?.ttsProvider ?? 'mock-tts',
                badge: 'Stub Ready',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-charcoal-700 bg-charcoal-900 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-ivory-dim">
                    {item.title}
                  </span>
                  <Badge variant="gold">{item.badge}</Badge>
                </div>
                <p className="mt-2 font-mono text-sm font-medium text-ivory">{item.value}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Call History */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Simulated Call History</CardTitle>
            <CardDescription>{calls.length} recorded call log(s)</CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ivory-dim" />
            <Input
              className="pl-9"
              placeholder="Search customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-charcoal-700 text-ivory-dim">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Language</th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Campaign</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-5 py-3 text-right font-medium">Transcript</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/60">
              {calls.map((call) => (
                <tr key={call.id} className="hover:bg-charcoal-750/40">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-ivory">{call.customer.fullName}</p>
                    <p className="text-[11px] text-ivory-dim">{call.customer.mobileNumber}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        call.status === 'COMPLETED'
                          ? 'success'
                          : call.status === 'NO_ANSWER'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {call.status} (Sim)
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-ivory-muted">{languageLabel(call.language)}</td>
                  <td className="px-4 py-3 text-ivory-muted">{formatDuration(call.durationSeconds)}</td>
                  <td className="px-4 py-3 text-ivory-muted">
                    {call.campaign?.name ?? 'Direct Simulation'}
                  </td>
                  <td className="px-4 py-3 text-ivory-dim">{formatDateTime(call.createdAt)}</td>
                  <td className="px-5 py-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => setTranscriptCall(call)}>
                      <FileText className="h-3.5 w-3.5" /> View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal
        open={Boolean(transcriptCall)}
        onClose={() => setTranscriptCall(null)}
        title={`Call Transcript — ${transcriptCall?.customer.fullName ?? ''}`}
        description="Simulated conversational transcript (not a real telephone recording)."
      >
        <div className="space-y-3 text-xs">
          {transcriptCall?.transcript && transcriptCall.transcript.length > 0 ? (
            transcriptCall.transcript.map((line, i) => (
              <div
                key={i}
                className={`rounded-xl border p-3 ${
                  line.speaker === 'AI_AGENT'
                    ? 'border-gold-500/30 bg-gold-500/[0.06]'
                    : 'border-charcoal-700 bg-charcoal-900'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider">
                  <span className={line.speaker === 'AI_AGENT' ? 'text-gold-300' : 'text-ivory-dim'}>
                    {line.speaker === 'AI_AGENT' ? 'JewelWish AI Agent' : 'Customer'}
                  </span>
                  <span className="text-ivory-dim">00:{String(line.timestampSec).padStart(2, '0')}</span>
                </div>
                <p className="text-ivory-muted">{line.text}</p>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-ivory-dim">
              No transcript recorded (status: {transcriptCall?.status}).
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
