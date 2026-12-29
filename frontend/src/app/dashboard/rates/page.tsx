'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Coins, Save } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '@/lib/api';
import { formatDateTime, formatINR, formatShortDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';
import { Input, Label, Textarea } from '@/components/ui/input';

interface StoreRate {
  id: string;
  gold24kPerGram: number;
  gold22kPerGram: number;
  gold18kPerGram: number;
  silverPerGram: number;
  currency: string;
  effectiveDate: string;
  isSampleRate: boolean;
  notes: string | null;
  updatedBy: { fullName: string; email: string } | null;
  createdAt: string;
}

export default function RatesPage() {
  const [latest, setLatest] = useState<StoreRate | null>(null);
  const [history, setHistory] = useState<StoreRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [form, setForm] = useState({
    gold24kPerGram: '',
    gold22kPerGram: '',
    gold18kPerGram: '',
    silverPerGram: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    isSampleRate: true,
    notes: 'Sample fictional store rate for demo purposes only.',
  });

  const loadRates = useCallback(async () => {
    try {
      const res = await apiRequest<{ latest: StoreRate | null; history: StoreRate[] }>('/rates');
      setLatest(res.data.latest);
      setHistory(res.data.history);
      if (res.data.latest) {
        setForm((prev) => ({
          ...prev,
          gold24kPerGram: String(res.data.latest!.gold24kPerGram),
          gold22kPerGram: String(res.data.latest!.gold22kPerGram),
          gold18kPerGram: String(res.data.latest!.gold18kPerGram),
          silverPerGram: String(res.data.latest!.silverPerGram),
        }));
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load store rates.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRates();
  }, [loadRates]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/rates', {
        method: 'POST',
        body: JSON.stringify({
          gold24kPerGram: Number(form.gold24kPerGram),
          gold22kPerGram: Number(form.gold22kPerGram),
          gold18kPerGram: Number(form.gold18kPerGram),
          silverPerGram: Number(form.silverPerGram),
          effectiveDate: form.effectiveDate,
          isSampleRate: form.isSampleRate,
          notes: form.notes,
        }),
      });
      setFeedback({ type: 'success', text: 'Store rates updated and recorded in audit log.' });
      await loadRates();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update rates.',
      });
    } finally {
      setSaving(false);
    }
  };

  const chartData = [...history]
    .reverse()
    .map((r) => ({
      date: formatShortDate(r.effectiveDate),
      gold24k: r.gold24kPerGram,
      gold22k: r.gold22kPerGram,
      gold18k: r.gold18kPerGram,
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gold & Silver Rates"
        subtitle="Manage daily per-gram store rates referenced inside greetings and campaigns."
      />

      <SimulationBanner
        title="Sample Rates Notice"
        message="Prices displayed in this demo store are manually entered fictional sample rates and NOT live bullion market feeds. Always verify and update rates manually before customer communication."
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {/* Current Rate Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: '24K Gold (999)', value: latest?.gold24kPerGram, digits: 0 },
          { label: '22K Gold (916)', value: latest?.gold22kPerGram, digits: 0 },
          { label: '18K Gold (750)', value: latest?.gold18kPerGram, digits: 0 },
          { label: 'Silver (999)', value: latest?.silverPerGram, digits: 2 },
        ].map((item) => (
          <Card key={item.label} className="border-gold-500/25">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ivory-muted">{item.label}</span>
                <Badge variant={latest?.isSampleRate !== false ? 'gold' : 'success'}>
                  {latest?.isSampleRate !== false ? 'Sample Rate' : 'Verified'}
                </Badge>
              </div>
              <p className="mt-3 font-serif text-3xl font-semibold text-gold-300">
                {loading ? '—' : formatINR(item.value, item.digits)}
              </p>
              <p className="mt-1 text-[11px] text-ivory-dim">
                per gram • Effective {latest ? formatShortDate(latest.effectiveDate) : '—'}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Manual Update Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-gold-400" />
              Update Store Rates
            </CardTitle>
            <CardDescription>Authorized admins can log updated daily per-gram prices.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="r-24k">24K Gold / g (₹)</Label>
                  <Input
                    id="r-24k"
                    type="number"
                    step="0.01"
                    value={form.gold24kPerGram}
                    onChange={(e) => setForm({ ...form, gold24kPerGram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="r-22k">22K Gold / g (₹)</Label>
                  <Input
                    id="r-22k"
                    type="number"
                    step="0.01"
                    value={form.gold22kPerGram}
                    onChange={(e) => setForm({ ...form, gold22kPerGram: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="r-18k">18K Gold / g (₹)</Label>
                  <Input
                    id="r-18k"
                    type="number"
                    step="0.01"
                    value={form.gold18kPerGram}
                    onChange={(e) => setForm({ ...form, gold18kPerGram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="r-silver">Silver / g (₹)</Label>
                  <Input
                    id="r-silver"
                    type="number"
                    step="0.01"
                    value={form.silverPerGram}
                    onChange={(e) => setForm({ ...form, silverPerGram: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="r-date">Effective Date</Label>
                <Input
                  id="r-date"
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-ivory-muted">
                <input
                  type="checkbox"
                  checked={form.isSampleRate}
                  onChange={(e) => setForm({ ...form, isSampleRate: e.target.checked })}
                  className="accent-gold-500"
                />
                Mark as sample / demo rate (not live bullion feed)
              </label>

              <div>
                <Label htmlFor="r-notes">Notes</Label>
                <Textarea
                  id="r-notes"
                  className="min-h-[68px]"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              <Button type="submit" className="w-full" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Updating...' : 'Publish Store Rates'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Historical Chart */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Recorded Rate Trend (Sample)</CardTitle>
            <CardDescription>Per-gram gold prices logged in this store</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="date" stroke="#857F75" fontSize={11} />
                <YAxis stroke="#857F75" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgb(var(--jw-charcoal-850))',
                    borderColor: 'rgb(var(--jw-charcoal-600))',
                    color: 'rgb(var(--jw-ivory))',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="gold24k" name="24K Gold" stroke="#E5C98B" strokeWidth={2} />
                <Line type="monotone" dataKey="gold22k" name="22K Gold" stroke="#C9A45C" strokeWidth={2} />
                <Line type="monotone" dataKey="gold18k" name="18K Gold" stroke="#82642D" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Rate Update History</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-charcoal-700 text-ivory-dim">
                <th className="px-5 py-3 font-medium">Effective Date</th>
                <th className="px-4 py-3 font-medium">24K / g</th>
                <th className="px-4 py-3 font-medium">22K / g</th>
                <th className="px-4 py-3 font-medium">18K / g</th>
                <th className="px-4 py-3 font-medium">Silver / g</th>
                <th className="px-4 py-3 font-medium">Label</th>
                <th className="px-4 py-3 font-medium">Updated By</th>
                <th className="px-5 py-3 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/60">
              {history.map((r) => (
                <tr key={r.id} className="hover:bg-charcoal-750/40">
                  <td className="px-5 py-3 font-medium text-ivory">
                    {formatShortDate(r.effectiveDate)}
                  </td>
                  <td className="px-4 py-3 text-ivory-muted">{formatINR(r.gold24kPerGram)}</td>
                  <td className="px-4 py-3 text-gold-300">{formatINR(r.gold22kPerGram)}</td>
                  <td className="px-4 py-3 text-ivory-muted">{formatINR(r.gold18kPerGram)}</td>
                  <td className="px-4 py-3 text-ivory-muted">{formatINR(r.silverPerGram, 2)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={r.isSampleRate ? 'gold' : 'success'}>
                      {r.isSampleRate ? 'Sample' : 'Store'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-ivory-muted">
                    {r.updatedBy?.fullName ?? 'Admin'}
                  </td>
                  <td className="px-5 py-3 text-right text-ivory-dim">
                    {formatDateTime(r.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
