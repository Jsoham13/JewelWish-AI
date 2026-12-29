'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Cake,
  Coins,
  Heart,
  Image as ImageIcon,
  Megaphone,
  MessageCircle,
  PhoneCall,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '@/lib/api';
import { formatDateTime, formatINR, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader, SimulationBanner } from '@/components/ui/feedback';

interface OverviewResponse {
  kpis: {
    totalCustomers: number;
    upcomingBirthdays: number;
    upcomingAnniversaries: number;
    campaignsExecuted: number;
    successfulCalls: number;
    whatsappDelivered: number;
    greetingCardsGenerated: number;
    activeOffers: number;
  };
  latestRate: {
    gold24kPerGram: number;
    gold22kPerGram: number;
    gold18kPerGram: number;
    silverPerGram: number;
    effectiveDate: string;
    isSampleRate: boolean;
    updatedAt: string;
  } | null;
  upcomingCelebrations: Array<{
    id: string;
    fullName: string;
    mobileNumber: string;
    preferredLanguage: string;
    date: string;
    daysUntil: number | null;
    occasion: 'BIRTHDAY' | 'ANNIVERSARY';
  }>;
  campaignPerformance: Array<{
    name: string;
    type: string;
    recipients: number;
    calls: number;
    messages: number;
    isSimulated: boolean;
  }>;
  engagementTrend: Array<{
    period: string;
    calls: number;
    whatsapp: number;
    total: number;
  }>;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<OverviewResponse>('/analytics/overview')
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" subtitle="Loading store engagement summary..." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-charcoal-800" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <InlineAlert variant="error">{error ?? 'Failed to load dashboard overview.'}</InlineAlert>;
  }

  const kpiCards = [
    {
      label: 'Total Customers',
      value: data.kpis.totalCustomers,
      icon: Users,
      sub: 'Across all statuses',
    },
    {
      label: 'Upcoming Birthdays',
      value: data.kpis.upcomingBirthdays,
      icon: Cake,
      sub: 'Next 30 days',
    },
    {
      label: 'Upcoming Anniversaries',
      value: data.kpis.upcomingAnniversaries,
      icon: Heart,
      sub: 'Next 30 days',
    },
    {
      label: 'Campaigns Executed',
      value: data.kpis.campaignsExecuted,
      icon: Megaphone,
      sub: 'Simulated mode',
    },
    {
      label: 'Successful Calls',
      value: data.kpis.successfulCalls,
      icon: PhoneCall,
      sub: 'Simulated Voice AI',
    },
    {
      label: 'WhatsApp Delivered',
      value: data.kpis.whatsappDelivered,
      icon: MessageCircle,
      sub: 'Simulated Mock Provider',
    },
    {
      label: 'Greeting Cards',
      value: data.kpis.greetingCardsGenerated,
      icon: ImageIcon,
      sub: 'Generated PNG assets',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Overview"
        subtitle="Customer celebrations, outreach performance, and daily store metal rates at a glance."
        actions={
          <>
            <Link href="/dashboard/greeting-studio">
              <Button variant="outline" size="sm">
                <ImageIcon className="h-3.5 w-3.5" />
                Greeting Studio
              </Button>
            </Link>
            <Link href="/dashboard/campaigns">
              <Button size="sm">
                <Megaphone className="h-3.5 w-3.5" />
                New Campaign
              </Button>
            </Link>
          </>
        }
      />

      <SimulationBanner />

      {/* 7 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="transition-colors hover:border-gold-500/35">
              <CardContent className="flex items-start justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-ivory-muted">{item.label}</p>
                  <p className="mt-2 font-serif text-3xl font-semibold text-ivory">{item.value}</p>
                  <p className="mt-1 text-[11px] text-ivory-dim">{item.sub}</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold-500/25 bg-gold-500/10 text-gold-400">
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}

        {/* Sample Rates Quick Card filling slot #8 cleanly */}
        <Card className="border-gold-500/30 bg-gradient-to-br from-charcoal-800 to-charcoal-850">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-gold-300">
                <Coins className="h-3.5 w-3.5" />
                Metal Rates
              </span>
              <Badge variant="gold">
                {data.latestRate?.isSampleRate !== false ? 'Sample' : 'Store'}
              </Badge>
            </div>
            {data.latestRate ? (
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-ivory-muted">22K Gold / g</span>
                  <span className="font-semibold text-ivory">
                    {formatINR(data.latestRate.gold22kPerGram)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ivory-muted">24K Gold / g</span>
                  <span className="font-semibold text-ivory">
                    {formatINR(data.latestRate.gold24kPerGram)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ivory-muted">Silver / g</span>
                  <span className="font-semibold text-ivory">
                    {formatINR(data.latestRate.silverPerGram, 2)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-ivory-dim">No rates recorded yet.</p>
            )}
            <Link
              href="/dashboard/rates"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-gold-400 hover:text-gold-300"
            >
              Manage rates <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Engagement Trend (Simulated)</CardTitle>
            <CardDescription>Weekly Voice AI calls and WhatsApp deliveries</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.engagementTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A45C" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#C9A45C" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="emeraldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5BB88F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#5BB88F" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="period" stroke="#857F75" fontSize={11} />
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
                <Area
                  type="monotone"
                  dataKey="whatsapp"
                  name="WhatsApp (Sim)"
                  stroke="#5BB88F"
                  fill="url(#emeraldFill)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="calls"
                  name="Voice AI (Sim)"
                  stroke="#C9A45C"
                  fill="url(#goldFill)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Campaign Performance</CardTitle>
            <CardDescription>Recipients reached per simulated campaign</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.campaignPerformance} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--jw-grid-stroke)" />
                <XAxis dataKey="name" stroke="#857F75" fontSize={10} />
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
                <Bar dataKey="recipients" name="Targeted" fill="#82642D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="messages" name="WhatsApp (Sim)" fill="#C9A45C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="calls" name="Voice Calls (Sim)" fill="#E5C98B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Celebrations Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Upcoming Birthdays &amp; Anniversaries</CardTitle>
            <CardDescription>Patrons celebrating within the next 30 days</CardDescription>
          </div>
          <Link href="/dashboard/customers?occasion=upcoming_birthday">
            <Button variant="ghost" size="sm">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {data.upcomingCelebrations.length === 0 ? (
            <p className="py-6 text-center text-xs text-ivory-dim">
              No upcoming birthdays or anniversaries in the next 30 days.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-charcoal-700 text-ivory-dim">
                    <th className="pb-3 font-medium">Customer</th>
                    <th className="pb-3 font-medium">Occasion</th>
                    <th className="pb-3 font-medium">Preferred Language</th>
                    <th className="pb-3 font-medium">Countdown</th>
                    <th className="pb-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-700/60">
                  {data.upcomingCelebrations.map((c) => (
                    <tr key={`${c.id}-${c.occasion}`} className="hover:bg-charcoal-750/40">
                      <td className="py-3">
                        <Link
                          href={`/dashboard/customers/${c.id}`}
                          className="font-medium text-ivory hover:text-gold-300"
                        >
                          {c.fullName}
                        </Link>
                        <p className="text-[11px] text-ivory-dim">{c.mobileNumber}</p>
                      </td>
                      <td className="py-3">
                        <Badge variant={c.occasion === 'BIRTHDAY' ? 'gold' : 'info'}>
                          {c.occasion === 'BIRTHDAY' ? 'Birthday' : 'Anniversary'}
                        </Badge>
                      </td>
                      <td className="py-3 text-ivory-muted">{languageLabel(c.preferredLanguage)}</td>
                      <td className="py-3 text-ivory-muted">
                        {c.daysUntil === 0 ? (
                          <span className="font-semibold text-gold-300">Today</span>
                        ) : (
                          `In ${c.daysUntil} day${c.daysUntil === 1 ? '' : 's'}`
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <Link href={`/dashboard/greeting-studio?customerId=${c.id}&occasion=${c.occasion}`}>
                          <Button variant="outline" size="sm">
                            Create Card
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.latestRate && (
            <p className="mt-4 border-t border-charcoal-700/60 pt-3 text-[11px] text-ivory-dim">
              Sample metal rates last updated: {formatDateTime(data.latestRate.updatedAt)} (Demo data
              only — not live market prices).
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
