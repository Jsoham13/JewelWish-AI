'use client';

import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '@/lib/api';
import { formatDuration } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';

const GOLD_PALETTE = ['#E5C98B', '#C9A45C', '#9E7E42', '#7A6132', '#5BB88F', '#6B93C4'];

interface DetailedAnalytics {
  languageDistribution: Array<{ language: string; count: number }>;
  customerStatusBreakdown: Array<{ status: string; count: number }>;
  consentSummary: {
    totalCustomers: number;
    whatsappOptIns: number;
    voiceOptIns: number;
    whatsappOptInRate: number;
    voiceOptInRate: number;
  };
  callOutcomes: Array<{ status: string; count: number }>;
  averageCallDurationSec: number;
  messageStatuses: Array<{ status: string; count: number }>;
  channelComparison: Array<{ channel: string; total: number; successful: number }>;
  campaignsByType: Array<{ type: string; count: number }>;
  offerSummary: { total: number; active: number; scheduled: number; expired: number };
}

export default function AnalyticsPage() {
  const [data, setData] = useState<DetailedAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<DetailedAnalytics>('/analytics/detailed')
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'));
  }, []);

  if (error) return <InlineAlert variant="error">{error}</InlineAlert>;
  if (!data) return <div className="py-12 text-center text-xs text-ivory-muted">Loading analytics...</div>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Customer language diversity, consent coverage, and simulated campaign channel insights."
      />

      <SimulationBanner
        title="Simulated Engagement Metrics"
        message="Voice AI and WhatsApp charts reflect mock provider executions within the demo sandbox."
      />

      {/* Consent & Call Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-ivory-muted">WhatsApp Opt-In Rate</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-gold-300">
              {data.consentSummary.whatsappOptInRate}%
            </p>
            <p className="mt-1 text-[11px] text-ivory-dim">
              {data.consentSummary.whatsappOptIns} / {data.consentSummary.totalCustomers} patrons
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-ivory-muted">Voice AI Opt-In Rate</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-gold-300">
              {data.consentSummary.voiceOptInRate}%
            </p>
            <p className="mt-1 text-[11px] text-ivory-dim">
              {data.consentSummary.voiceOptIns} / {data.consentSummary.totalCustomers} patrons
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-ivory-muted">Avg. Call Duration (Sim)</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-ivory">
              {formatDuration(data.averageCallDurationSec)}
            </p>
            <p className="mt-1 text-[11px] text-ivory-dim">Completed simulated calls</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-ivory-muted">Active / Total Offers</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-ivory">
              {data.offerSummary.active} / {data.offerSummary.total}
            </p>
            <p className="mt-1 text-[11px] text-ivory-dim">
              {data.offerSummary.scheduled} scheduled • {data.offerSummary.expired} expired
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Channel Performance Comparison</CardTitle>
            <CardDescription>Total attempts vs successful deliveries/completions (simulated)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.channelComparison} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="channel" stroke="#857F75" fontSize={11} />
                <YAxis stroke="#857F75" fontSize={11} allowDecimals={false} />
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
                <Bar dataKey="total" name="Attempted" fill="#82642D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="successful" name="Successful" fill="#C9A45C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preferred Language Distribution</CardTitle>
            <CardDescription>Languages configured across customer profiles</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.languageDistribution}
                  dataKey="count"
                  nameKey="language"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  innerRadius={48}
                  paddingAngle={3}
                  label={({ language, count }) => `${language} (${count})`}
                >
                  {data.languageDistribution.map((_, idx) => (
                    <Cell key={idx} fill={GOLD_PALETTE[idx % GOLD_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgb(var(--jw-charcoal-850))',
                    borderColor: 'rgb(var(--jw-charcoal-600))',
                    color: 'rgb(var(--jw-ivory))',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Call Outcomes (Simulated)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.callOutcomes} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="status" stroke="#857F75" fontSize={11} />
                <YAxis stroke="#857F75" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgb(var(--jw-charcoal-850))',
                    borderColor: 'rgb(var(--jw-charcoal-600))',
                    color: 'rgb(var(--jw-ivory))',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Calls" fill="#E5C98B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.customerStatusBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="status" stroke="#857F75" fontSize={11} />
                <YAxis stroke="#857F75" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgb(var(--jw-charcoal-850))',
                    borderColor: 'rgb(var(--jw-charcoal-600))',
                    color: 'rgb(var(--jw-ivory))',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Customers" fill="#5BB88F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
