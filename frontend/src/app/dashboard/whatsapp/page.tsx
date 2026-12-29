'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  MessageCircle,
  Radio,
  Save,
  Send,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatDateTime, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface WaStatus {
  connectionStatus: string;
  activeProvider: string;
  mode: string;
  whatsappLiveEnabled: boolean;
  metaCredentialsConfigured: boolean;
  hasAccessToken: boolean;
  accessTokenHint: string | null;
  hasWebhookSecret: boolean;
  verifyToken: string;
  webhookUrl: string;
  apiVersion: string;
  autoDailyBirthday: boolean;
  autoSendHourIst: number;
  quota: {
    planName: string;
    monthlyWhatsappQuota: number;
    whatsappUsedThisMonth: number;
    remaining: number;
    percentUsed: number;
  };
  businessAccount: {
    businessId: string | null;
    phoneNumberId: string | null;
    displayName: string | null;
  };
  notice: string;
}

interface WaTemplate {
  name: string;
  category: string;
  displayTitle: string;
  body: string;
  status: string;
}

interface WaMessage {
  id: string;
  direction?: string;
  isSimulated: boolean;
  status: string;
  language: string;
  templateName: string | null;
  body: string;
  errorMessage?: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; mobileNumber: string };
  campaign: { name: string } | null;
}

interface CustomerOption {
  id: string;
  fullName: string;
  preferredLanguage: string;
  whatsappConsent: boolean;
  status: string;
}

interface GreetingOption {
  id: string;
  recipientName: string;
  fileName: string;
  hasFile: boolean;
}

export default function WhatsAppPage() {
  const [status, setStatus] = useState<WaStatus | null>(null);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [messages, setMessages] = useState<WaMessage[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [cards, setCards] = useState<GreetingOption[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [configForm, setConfigForm] = useState({
    whatsappBusinessId: '',
    whatsappPhoneId: '',
    whatsappDisplayName: '',
    whatsappAccessToken: '',
    whatsappWebhookSecret: '',
    whatsappVerifyToken: '',
    whatsappLiveEnabled: false,
    whatsappAutoDailyBirthday: false,
    whatsappAutoSendHourIst: 10,
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [stopCustomerId, setStopCustomerId] = useState('');

  const [sendOpen, setSendOpen] = useState(false);
  const [sendForm, setSendForm] = useState({
    customerId: '',
    templateName: 'jewelwish_birthday_greeting',
    body: 'Warmest birthday wishes from Royal Heritage Jewellers! Enjoy 25% off making charges this week.',
    mediaAssetId: '',
  });
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sRes, tRes, mRes, cRes, gRes] = await Promise.all([
        apiRequest<WaStatus>('/whatsapp/status'),
        apiRequest<WaTemplate[]>('/whatsapp/templates'),
        apiRequest<WaMessage[]>('/whatsapp/messages'),
        apiRequest<CustomerOption[]>('/customers?limit=100'),
        apiRequest<GreetingOption[]>('/greetings'),
      ]);
      setStatus(sRes.data);
      setTemplates(tRes.data);
      setMessages(mRes.data);
      setCustomers(cRes.data);
      setCards(gRes.data);
      setConfigForm((prev) => ({
        ...prev,
        whatsappBusinessId: sRes.data.businessAccount.businessId ?? '',
        whatsappPhoneId: sRes.data.businessAccount.phoneNumberId ?? '',
        whatsappDisplayName: sRes.data.businessAccount.displayName ?? '',
        whatsappAccessToken: '',
        whatsappWebhookSecret: '',
        whatsappVerifyToken: sRes.data.verifyToken ?? '',
        whatsappLiveEnabled: sRes.data.whatsappLiveEnabled,
        whatsappAutoDailyBirthday: sRes.data.autoDailyBirthday,
        whatsappAutoSendHourIst: sRes.data.autoSendHourIst,
      }));
      const firstConsented = cRes.data.find((c) => c.whatsappConsent && c.status !== 'OPTED_OUT');
      if (firstConsented) {
        setSendForm((prev) => (prev.customerId ? prev : { ...prev, customerId: firstConsented.id }));
        setStopCustomerId((prev) => prev || firstConsented.id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load WhatsApp module.',
      });
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        whatsappBusinessId: configForm.whatsappBusinessId || null,
        whatsappPhoneId: configForm.whatsappPhoneId || null,
        whatsappDisplayName: configForm.whatsappDisplayName || null,
        whatsappVerifyToken: configForm.whatsappVerifyToken || undefined,
        whatsappLiveEnabled: configForm.whatsappLiveEnabled,
        whatsappAutoDailyBirthday: configForm.whatsappAutoDailyBirthday,
        whatsappAutoSendHourIst: Number(configForm.whatsappAutoSendHourIst),
      };
      if (configForm.whatsappAccessToken.trim()) {
        payload.whatsappAccessToken = configForm.whatsappAccessToken.trim();
      }
      if (configForm.whatsappWebhookSecret.trim()) {
        payload.whatsappWebhookSecret = configForm.whatsappWebhookSecret.trim();
      }
      await apiRequest('/whatsapp/config', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setFeedback({
        type: 'success',
        text: configForm.whatsappLiveEnabled
          ? 'Settings saved. LIVE Meta WhatsApp Cloud API mode is enabled for this store.'
          : 'WhatsApp configuration saved securely (tokens encrypted with AES-256-GCM).',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save configuration.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleVerifyConnection = async () => {
    setTestingConn(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        verifiedName?: string;
        displayPhoneNumber?: string;
        qualityRating?: string;
        error?: string;
      }>('/whatsapp/verify-connection', { method: 'POST' });
      if (res.data.ok) {
        setFeedback({
          type: 'success',
          text: `Meta Connection Verified: ${res.data.verifiedName ?? 'Connected'} (${res.data.displayPhoneNumber ?? ''}, Quality: ${res.data.qualityRating ?? 'OK'}).`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.data.error ?? 'Meta connection check failed.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to test Meta connection.',
      });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      const res = await apiRequest<WaMessage>('/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          customerId: sendForm.customerId,
          templateName: sendForm.templateName,
          body: sendForm.body,
          mediaAssetId: sendForm.mediaAssetId || null,
        }),
      });
      setSendOpen(false);
      setFeedback({
        type: res.data.status === 'FAILED' ? 'error' : 'success',
        text:
          res.data.status === 'FAILED'
            ? `WhatsApp send failed: ${res.data.errorMessage ?? 'Check Meta credentials & template approval.'}`
            : res.data.isSimulated
              ? 'Simulated WhatsApp message delivered via Mock Provider.'
              : 'Live WhatsApp message submitted to Meta Cloud API.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send WhatsApp message.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleTestWebhook = async (action: 'DELIVERY_READ' | 'CUSTOMER_STOP') => {
    setTestingWebhook(true);
    setFeedback(null);
    try {
      const res = await apiRequest<any>('/whatsapp/test-webhook', {
        method: 'POST',
        body: JSON.stringify({
          action,
          customerId: action === 'CUSTOMER_STOP' ? stopCustomerId || undefined : undefined,
        }),
      });
      setFeedback({
        type: 'success',
        text:
          action === 'DELIVERY_READ'
            ? 'Webhook test: marked latest outbound message as READ.'
            : `Webhook test: recorded inbound STOP from ${res.data.customerName} and automatically revoked WhatsApp consent.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Webhook test failed.',
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp Commercial Center"
        subtitle="Connect each jewellery store's Meta WhatsApp Cloud API credentials, webhook, quota, and daily birthday automation."
        actions={
          <Button size="sm" onClick={() => setSendOpen(true)}>
            <Send className="h-3.5 w-3.5" />
            {status?.mode === 'LIVE' ? 'Send WhatsApp' : 'Simulate Message'}
          </Button>
        }
      />

      {status?.mode === 'LIVE' ? (
        <InlineAlert variant="warning">
          <strong>LIVE WhatsApp Mode Active:</strong> Outbound messages use Meta Graph API{' '}
          {status.apiVersion} and deliver to real customer WhatsApp numbers.
        </InlineAlert>
      ) : (
        <SimulationBanner
          title="Safe Sandbox Mode"
          message={
            status?.notice ??
            'Add Meta Phone Number ID & Permanent Access Token below and toggle Live Mode when ready for real customer sends.'
          }
        />
      )}

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {/* Monthly WhatsApp Quota Bar */}
      {status?.quota && (
        <Card className="border-gold-500/25">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ivory">
                  Monthly WhatsApp Quota — {status.quota.planName}
                </span>
                <span className="font-mono text-gold-300">
                  {status.quota.whatsappUsedThisMonth.toLocaleString()} /{' '}
                  {status.quota.monthlyWhatsappQuota.toLocaleString()} used
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-charcoal-700">
                <div
                  className="h-full rounded-full bg-gold-500 transition-all"
                  style={{ width: `${status.quota.percentUsed}%` }}
                />
              </div>
              <p className="text-[11px] text-ivory-dim">
                {status.quota.remaining.toLocaleString()} messages remaining this billing cycle
              </p>
            </div>
            <Link href="/dashboard/settings">
              <Button variant="outline" size="sm">
                Manage Plan
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Per-Tenant Meta Cloud API Credentials */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-gold-400" />
                Meta Cloud API Credentials
              </CardTitle>
              <Badge variant={status?.mode === 'LIVE' ? 'success' : 'gold'}>
                {status?.connectionStatus ?? 'MOCK_CONNECTED'}
              </Badge>
            </div>
            <CardDescription>
              Encrypted per store using AES-256-GCM • Never exposed after saving
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveConfig} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="wa-bid">Business Account ID (WABA)</Label>
                  <Input
                    id="wa-bid"
                    value={configForm.whatsappBusinessId}
                    onChange={(e) => setConfigForm({ ...configForm, whatsappBusinessId: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="wa-pid">Phone Number ID</Label>
                  <Input
                    id="wa-pid"
                    value={configForm.whatsappPhoneId}
                    onChange={(e) => setConfigForm({ ...configForm, whatsappPhoneId: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="wa-name">Display Name</Label>
                <Input
                  id="wa-name"
                  value={configForm.whatsappDisplayName}
                  onChange={(e) => setConfigForm({ ...configForm, whatsappDisplayName: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="wa-token">
                  Permanent System User Access Token{' '}
                  {status?.hasAccessToken && (
                    <span className="ml-1 font-mono text-emerald-400">
                      (Saved {status.accessTokenHint})
                    </span>
                  )}
                </Label>
                <Input
                  id="wa-token"
                  type="password"
                  placeholder={status?.hasAccessToken ? 'Leave blank to keep saved token' : 'EAAG...'}
                  value={configForm.whatsappAccessToken}
                  onChange={(e) => setConfigForm({ ...configForm, whatsappAccessToken: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="wa-secret">
                  Meta App Secret (Optional, HMAC webhook signing){' '}
                  {status?.hasWebhookSecret && (
                    <span className="ml-1 text-emerald-400">(Configured)</span>
                  )}
                </Label>
                <Input
                  id="wa-secret"
                  type="password"
                  placeholder="Leave blank to keep existing"
                  value={configForm.whatsappWebhookSecret}
                  onChange={(e) => setConfigForm({ ...configForm, whatsappWebhookSecret: e.target.value })}
                />
              </div>

              <div className="space-y-2 rounded-lg border border-charcoal-700 bg-charcoal-900/70 p-3 text-xs">
                <label className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ivory">Enable Live Meta WhatsApp Sending</span>
                  <input
                    type="checkbox"
                    checked={configForm.whatsappLiveEnabled}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, whatsappLiveEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-gold-500"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 border-t border-charcoal-700 pt-2">
                  <label className="flex items-center gap-2 text-ivory-muted">
                    <input
                      type="checkbox"
                      checked={configForm.whatsappAutoDailyBirthday}
                      onChange={(e) =>
                        setConfigForm({ ...configForm, whatsappAutoDailyBirthday: e.target.checked })
                      }
                      className="accent-gold-500"
                    />
                    Auto-queue daily birthday wishes
                  </label>
                  <Select
                    className="h-8 w-28 text-xs"
                    value={String(configForm.whatsappAutoSendHourIst)}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, whatsappAutoSendHourIst: Number(e.target.value) })
                    }
                  >
                    {[8, 9, 10, 11, 12, 14, 16, 18].map((h) => (
                      <option key={h} value={h}>
                        {h}:00 IST
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="flex-1" disabled={savingConfig}>
                  <Save className="h-3.5 w-3.5" />
                  {savingConfig ? 'Saving...' : 'Save Configuration'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={testingConn}
                  onClick={() => void handleVerifyConnection()}
                >
                  <Wifi className="h-3.5 w-3.5" />
                  {testingConn ? 'Testing...' : 'Test Meta Connection'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Webhook Setup + Test Utility */}
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-gold-400" />
                Meta Webhook &amp; Auto STOP Opt-Out
              </CardTitle>
              <CardDescription>
                Paste these into Meta Developer Console → WhatsApp → Configuration
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <Label>Callback URL</Label>
                <div className="flex gap-2">
                  <Input readOnly value={status?.webhookUrl ?? ''} className="font-mono text-[11px]" />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => void copyValue('url', status?.webhookUrl ?? '')}
                  >
                    {copiedField === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
              <div>
                <Label>Verify Token</Label>
                <div className="flex gap-2">
                  <Input
                    value={configForm.whatsappVerifyToken}
                    onChange={(e) => setConfigForm({ ...configForm, whatsappVerifyToken: e.target.value })}
                    className="font-mono text-[11px]"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => void copyValue('token', configForm.whatsappVerifyToken)}
                  >
                    {copiedField === 'token' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-charcoal-700 bg-charcoal-900/70 p-3.5 space-y-2.5">
                <p className="font-semibold text-ivory">Local Webhook Test Utility</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={testingWebhook}
                    onClick={() => void handleTestWebhook('DELIVERY_READ')}
                  >
                    Simulate READ Receipt
                  </Button>
                </div>
                <div className="flex flex-col gap-2 border-t border-charcoal-700 pt-2.5 sm:flex-row">
                  <Select
                    className="h-8 flex-1 text-xs"
                    value={stopCustomerId}
                    onChange={(e) => setStopCustomerId(e.target.value)}
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.whatsappConsent ? 'WA On' : 'WA Off'})
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={testingWebhook || !stopCustomerId}
                    onClick={() => void handleTestWebhook('CUSTOMER_STOP')}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Test STOP Opt-Out
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Message Templates</CardTitle>
              <CardDescription>Submit these names in Meta WhatsApp Manager</CardDescription>
            </CardHeader>
            <CardContent className="max-h-64 space-y-2.5 overflow-y-auto">
              {templates.map((t) => (
                <div
                  key={t.name}
                  className="rounded-lg border border-charcoal-700 bg-charcoal-900 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ivory">{t.displayTitle}</span>
                    <Badge variant={t.status === 'MOCK_APPROVED' ? 'success' : 'warning'}>
                      {t.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] text-gold-300">{t.name}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delivery & Inbound History */}
      <Card>
        <CardHeader>
          <CardTitle>Message Delivery &amp; Inbound Log</CardTitle>
          <CardDescription>{messages.length} outbound/inbound WhatsApp event(s)</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-charcoal-700 text-ivory-dim">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Dir</th>
                <th className="px-4 py-3 font-medium">Message Preview</th>
                <th className="px-4 py-3 font-medium">Language</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/60">
              {messages.map((m) => (
                <tr key={m.id} className="hover:bg-charcoal-750/40">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-ivory">{m.customer.fullName}</p>
                    <p className="text-[11px] text-ivory-dim">{m.customer.mobileNumber}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={m.direction === 'INBOUND' ? 'info' : 'neutral'}>
                      {m.direction ?? 'OUTBOUND'}
                    </Badge>
                  </td>
                  <td className="max-w-md px-4 py-3">
                    <p className="line-clamp-2 text-ivory-muted">{m.body}</p>
                    {m.errorMessage && (
                      <p className="mt-0.5 text-[10px] text-red-300">{m.errorMessage}</p>
                    )}
                    {m.campaign && (
                      <p className="mt-0.5 text-[10px] text-gold-400">{m.campaign.name}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ivory-muted">{languageLabel(m.language)}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        m.status === 'READ' || m.status === 'DELIVERED'
                          ? 'success'
                          : m.status === 'FAILED'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {m.status} {m.isSimulated ? '(Sim)' : '(Live)'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right text-ivory-dim">
                    {formatDateTime(m.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Send Message Modal */}
      <Modal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        title={status?.mode === 'LIVE' ? 'Send Live WhatsApp Message' : 'Send Simulated WhatsApp Message'}
        description={
          status?.mode === 'LIVE'
            ? 'This sends a real message via Meta WhatsApp Cloud API and counts toward your monthly quota.'
            : 'Safely logs delivery using MockWhatsAppProvider. Respects opt-in consent.'
        }
      >
        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <Label htmlFor="wa-cust">Recipient</Label>
            <Select
              id="wa-cust"
              value={sendForm.customerId}
              onChange={(e) => setSendForm({ ...sendForm, customerId: e.target.value })}
              required
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}{' '}
                  {!c.whatsappConsent || c.status === 'OPTED_OUT' ? '(No WA Consent)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="wa-tpl">Template</Label>
            <Select
              id="wa-tpl"
              value={sendForm.templateName}
              onChange={(e) => setSendForm({ ...sendForm, templateName: e.target.value })}
            >
              {templates.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.displayTitle}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="wa-card">Attach Greeting Card (Optional)</Label>
            <Select
              id="wa-card"
              value={sendForm.mediaAssetId}
              onChange={(e) => setSendForm({ ...sendForm, mediaAssetId: e.target.value })}
            >
              <option value="">No attachment</option>
              {cards.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.recipientName} — {g.fileName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="wa-body">Message Body</Label>
            <Textarea
              id="wa-body"
              value={sendForm.body}
              onChange={(e) => setSendForm({ ...sendForm, body: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSendOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending}>
              <Send className="h-3.5 w-3.5" />
              {sending
                ? 'Sending...'
                : status?.mode === 'LIVE'
                  ? 'Send Live Message'
                  : 'Send Simulated Message'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
