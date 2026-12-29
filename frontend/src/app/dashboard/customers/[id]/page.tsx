'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Cake,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatDateTime, formatDuration, formatShortDate, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader } from '@/components/ui/feedback';

interface CustomerDetail {
  id: string;
  fullName: string;
  mobileNumber: string;
  email: string | null;
  birthday: string;
  anniversaryDate: string | null;
  daysUntilBirthday: number | null;
  daysUntilAnniversary: number | null;
  preferredLanguage: string;
  whatsappConsent: boolean;
  voiceConsent: boolean;
  status: string;
  notes: string | null;
  consentRecords: Array<{
    id: string;
    channel: string;
    action: string;
    source: string;
    recordedAt: string;
  }>;
  calls: Array<{
    id: string;
    status: string;
    durationSeconds: number;
    language: string;
    isSimulated: boolean;
    createdAt: string;
  }>;
  messages: Array<{
    id: string;
    status: string;
    body: string;
    isSimulated: boolean;
    createdAt: string;
  }>;
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCustomer = useCallback(async () => {
    try {
      const res = await apiRequest<CustomerDetail>(`/customers/${params.id}`);
      setCustomer(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load customer profile.',
      });
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadCustomer();
  }, [loadCustomer]);

  const toggleConsent = async (channel: 'WHATSAPP' | 'VOICE' | 'ALL', action: 'OPT_IN' | 'OPT_OUT') => {
    if (!customer) return;
    setFeedback(null);
    try {
      await apiRequest(`/customers/${customer.id}/opt-out`, {
        method: 'POST',
        body: JSON.stringify({ channel, action, notes: 'Updated from customer profile view' }),
      });
      setFeedback({
        type: 'success',
        text: `Updated ${channel} consent to ${action === 'OPT_IN' ? 'Opted In' : 'Opted Out'}.`,
      });
      await loadCustomer();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update consent.',
      });
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-ivory-muted">Loading profile...</div>;
  }

  if (!customer) {
    return (
      <div className="space-y-4">
        <Link href="/dashboard/customers">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
          </Button>
        </Link>
        <InlineAlert variant="error">Customer profile not found.</InlineAlert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/dashboard/customers">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Customers
          </Button>
        </Link>
      </div>

      <PageHeader
        title={customer.fullName}
        subtitle={`${customer.mobileNumber}${customer.email ? ` • ${customer.email}` : ''}`}
        actions={
          <Link href={`/dashboard/greeting-studio?customerId=${customer.id}&occasion=BIRTHDAY`}>
            <Button size="sm">
              <ImageIcon className="h-3.5 w-3.5" />
              Create Greeting Card
            </Button>
          </Link>
        }
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Profile Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Profile Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-ivory-dim">Status</span>
              <Badge variant={customer.status === 'VIP' ? 'gold' : customer.status === 'OPTED_OUT' ? 'danger' : 'success'}>
                {customer.status}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-ivory-dim">Preferred Language</span>
              <span className="text-ivory">{languageLabel(customer.preferredLanguage)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-ivory-dim">
                <Cake className="h-3.5 w-3.5 text-gold-400" /> Birthday
              </span>
              <span className="text-ivory">
                {formatShortDate(customer.birthday)} ({customer.daysUntilBirthday}d)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-ivory-dim">
                <Heart className="h-3.5 w-3.5 text-rose-300" /> Anniversary
              </span>
              <span className="text-ivory">
                {customer.anniversaryDate
                  ? `${formatShortDate(customer.anniversaryDate)} (${customer.daysUntilAnniversary}d)`
                  : '—'}
              </span>
            </div>
            {customer.notes && (
              <div className="border-t border-charcoal-700 pt-3">
                <p className="text-ivory-dim">Notes</p>
                <p className="mt-1 leading-relaxed text-ivory-muted">{customer.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Consent Management */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Communication Consent &amp; Opt-Out</CardTitle>
            <CardDescription>
              All campaigns respect explicit WhatsApp and Voice AI opt-in preferences.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-charcoal-700 bg-charcoal-900/70 p-4">
                <div>
                  <p className="text-xs font-semibold text-ivory">WhatsApp Messages</p>
                  <p className="text-[11px] text-ivory-dim">
                    {customer.whatsappConsent ? 'Opted in for greetings & offers' : 'Opted out'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={customer.whatsappConsent ? 'danger' : 'outline'}
                  onClick={() =>
                    void toggleConsent('WHATSAPP', customer.whatsappConsent ? 'OPT_OUT' : 'OPT_IN')
                  }
                >
                  {customer.whatsappConsent ? 'Opt Out' : 'Opt In'}
                </Button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-charcoal-700 bg-charcoal-900/70 p-4">
                <div>
                  <p className="text-xs font-semibold text-ivory">Voice AI Calls</p>
                  <p className="text-[11px] text-ivory-dim">
                    {customer.voiceConsent ? 'Opted in for outbound wishes' : 'Opted out'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={customer.voiceConsent ? 'danger' : 'outline'}
                  onClick={() =>
                    void toggleConsent('VOICE', customer.voiceConsent ? 'OPT_OUT' : 'OPT_IN')
                  }
                >
                  {customer.voiceConsent ? 'Opt Out' : 'Opt In'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void toggleConsent('ALL', 'OPT_IN')}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Opt In All Channels
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => void toggleConsent('ALL', 'OPT_OUT')}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Global Opt-Out
              </Button>
            </div>

            <div className="border-t border-charcoal-700 pt-3">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-ivory-dim">
                Recent Consent Audit Trail
              </p>
              <div className="space-y-1.5 text-xs">
                {customer.consentRecords.slice(0, 6).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-ivory-muted">
                    <span>
                      {r.channel} —{' '}
                      <span className={r.action === 'OPT_IN' ? 'text-emerald-300' : 'text-red-300'}>
                        {r.action}
                      </span>{' '}
                      <span className="text-ivory-dim">({r.source})</span>
                    </span>
                    <span className="text-[11px] text-ivory-dim">
                      {formatDateTime(r.recordedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Calls & Messages History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PhoneCall className="h-4 w-4 text-gold-400" />
              Simulated Voice Calls
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {customer.calls.length === 0 ? (
              <p className="py-4 text-center text-ivory-dim">No simulated calls logged.</p>
            ) : (
              customer.calls.map((call) => (
                <div
                  key={call.id}
                  className="flex items-center justify-between rounded-lg border border-charcoal-700/80 bg-charcoal-900/60 p-3"
                >
                  <div>
                    <p className="font-medium text-ivory">
                      {languageLabel(call.language)} Call • {formatDuration(call.durationSeconds)}
                    </p>
                    <p className="text-[11px] text-ivory-dim">{formatDateTime(call.createdAt)}</p>
                  </div>
                  <Badge variant={call.status === 'COMPLETED' ? 'success' : 'warning'}>
                    {call.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-gold-400" />
              Simulated WhatsApp Messages
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {customer.messages.length === 0 ? (
              <p className="py-4 text-center text-ivory-dim">No simulated WhatsApp messages logged.</p>
            ) : (
              customer.messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-charcoal-700/80 bg-charcoal-900/60 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-ivory-dim">{formatDateTime(m.createdAt)}</span>
                    <Badge variant="success">{m.status}</Badge>
                  </div>
                  <p className="mt-1.5 text-ivory-muted">{m.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
