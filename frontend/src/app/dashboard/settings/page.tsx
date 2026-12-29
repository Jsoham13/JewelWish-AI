'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Monitor, Moon, Plus, Save, Shield, Store, Sun, Upload, Users } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SaaSPlanDefinition } from '@jewelwish/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import { useTheme, type ThemeMode } from '@/context/theme-context';
import { formatDateTime, formatINR, formatShortDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineAlert, PageHeader } from '@/components/ui/feedback';
import { Input, Label, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface IntegrationStatus {
  key: string;
  label: string;
  activeProvider: string;
  mode: string;
  description: string;
}

interface SubscriptionUsage {
  planCode: string;
  planName: string;
  status: string;
  monthlyPrice: number;
  maxCustomers: number;
  maxCampaigns: number;
  monthlyWhatsappQuota: number;
  whatsappUsedThisMonth: number;
  remaining: number;
  percentUsed: number;
  renewsAt: string | null;
}

interface TenantData {
  id: string;
  name: string;
  tagline: string | null;
  primaryColor: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  defaultLanguage: string;
  exotelCallerId: string | null;
  hasLogo: boolean;
  logoDataUrl: string | null;
  subscription: SubscriptionUsage;
  integrations: IntegrationStatus[];
}

interface TeamUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  user: { fullName: string } | null;
}

export default function SettingsPage() {
  const { user: currentUser, refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const [tenant, setTenant] = useState<TenantData | null>(null);
  const [plans, setPlans] = useState<SaaSPlanDefinition[]>([]);
  const [billingNote, setBillingNote] = useState('');
  const [team, setTeam] = useState<TeamUser[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'STAFF',
  });
  const [creatingStaff, setCreatingStaff] = useState(false);

  const [form, setForm] = useState({
    name: '',
    tagline: '',
    primaryColor: '#C9A45C',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    defaultLanguage: 'en',
    exotelCallerId: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [tRes, uRes, lRes, bRes] = await Promise.all([
        apiRequest<TenantData>('/tenant'),
        apiRequest<TeamUser[]>('/tenant/users'),
        apiRequest<AuditLogEntry[]>('/tenant/audit-logs?limit=20'),
        apiRequest<{
          plans: SaaSPlanDefinition[];
          billingAdapter: { note: string };
        }>('/billing/plans'),
      ]);
      setTenant(tRes.data);
      setTeam(uRes.data);
      setLogs(lRes.data);
      setPlans(bRes.data.plans);
      setBillingNote(bRes.data.billingAdapter.note);
      setForm({
        name: tRes.data.name,
        tagline: tRes.data.tagline ?? '',
        primaryColor: tRes.data.primaryColor,
        phone: tRes.data.phone ?? '',
        email: tRes.data.email ?? '',
        address: tRes.data.address ?? '',
        city: tRes.data.city ?? '',
        state: tRes.data.state ?? '',
        defaultLanguage: tRes.data.defaultLanguage,
        exotelCallerId: tRes.data.exotelCallerId ?? '',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load settings.',
      });
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/tenant', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      await refreshSession();
      await loadAll();
      setFeedback({ type: 'success', text: 'Store profile & settings saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update store settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_048_576) {
      setFeedback({ type: 'error', text: 'Logo must be smaller than 1 MB.' });
      return;
    }
    setUploadingLogo(true);
    setFeedback(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiRequest('/tenant/logo', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: String(reader.result) }),
        });
        setFeedback({
          type: 'success',
          text: 'Store logo uploaded. It will now appear on newly generated Greeting Studio PNG cards.',
        });
        await loadAll();
      } catch (err) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Logo upload failed.',
        });
      } finally {
        setUploadingLogo(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingStaff(true);
    setFeedback(null);
    try {
      await apiRequest('/tenant/users', {
        method: 'POST',
        body: JSON.stringify(staffForm),
      });
      setStaffModalOpen(false);
      setStaffForm({ fullName: '', email: '', password: '', role: 'STAFF' });
      setFeedback({ type: 'success', text: 'New staff member added to your store workspace.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add staff member.',
      });
    } finally {
      setCreatingStaff(false);
    }
  };

  const toggleStaffActive = async (member: TeamUser) => {
    setFeedback(null);
    try {
      await apiRequest(`/tenant/users/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update team member.',
      });
    }
  };

  const handleChangePlan = async (planCode: string) => {
    setSwitchingPlan(planCode);
    setFeedback(null);
    try {
      await apiRequest('/billing/change-plan', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      });
      setFeedback({ type: 'success', text: `Workspace subscription switched to ${planCode}.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to switch plan.',
      });
    } finally {
      setSwitchingPlan(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Commercial Billing"
        subtitle="Manage appearance, store branding, logo, staff accounts, SaaS plan quotas, AI adapters, and audit logs."
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {/* Appearance / Theme Mode */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance &amp; Theme Mode</CardTitle>
          <CardDescription>
            Choose between Obsidian Dark, Champagne Light, or your operating system preference.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {(
            [
              {
                mode: 'dark' as ThemeMode,
                title: 'Obsidian Dark',
                desc: 'Charcoal velvet canvas with champagne-gold accents',
                icon: Moon,
                swatchBg: '#0D0D0F',
                swatchCard: '#16161B',
                swatchGold: '#C9A45C',
              },
              {
                mode: 'light' as ThemeMode,
                title: 'Champagne Light',
                desc: 'Warm alabaster ivory with burnished gold accents',
                icon: Sun,
                swatchBg: '#FAF8F3',
                swatchCard: '#FFFFFF',
                swatchGold: '#B88D32',
              },
              {
                mode: 'system' as ThemeMode,
                title: 'System Default',
                desc: 'Automatically matches your Windows appearance setting',
                icon: Monitor,
                swatchBg: 'linear-gradient(135deg, #0D0D0F 50%, #FAF8F3 50%)',
                swatchCard: '#24242C',
                swatchGold: '#C9A45C',
              },
            ]
          ).map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setTheme(opt.mode)}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-gold-400 bg-gold-500/10'
                    : 'border-charcoal-700 bg-charcoal-900 hover:border-charcoal-600'
                }`}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
                  style={{
                    background: opt.swatchBg,
                    borderColor: opt.swatchGold,
                  }}
                >
                  <Icon className="h-4 w-4 text-gold-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-ivory">{opt.title}</span>
                    {active && <Badge variant="gold">Active</Badge>}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-ivory-dim">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Store Profile */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="h-4 w-4 text-gold-400" />
              Store Branding &amp; Profile
            </CardTitle>
            <CardDescription>Displayed on greeting cards and customer communications</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Store Logo Upload */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-charcoal-700 bg-charcoal-900 p-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-gold-500/45 bg-gold-500/10">
                {tenant?.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={tenant.logoDataUrl}
                    alt="Store logo"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Store className="h-6 w-6 text-gold-400" />
                )}
              </div>
              <div className="flex-1">
                <p className="text-xs font-semibold text-ivory">Store Logo (Greeting Cards)</p>
                <p className="text-[11px] text-ivory-dim">
                  Upload PNG, JPG, or WebP (max 1 MB). Automatically embedded in Greeting Studio PNGs.
                </p>
              </div>
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleLogoFile(e)}
                />
                <span className="inline-flex h-8 items-center gap-2 rounded-lg border border-gold-500/40 px-3 text-xs font-medium text-gold-300 hover:bg-gold-500/10">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                </span>
              </label>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="st-name">Store Name</Label>
                  <Input
                    id="st-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="st-lang">Default Language</Label>
                  <Select
                    id="st-lang"
                    value={form.defaultLanguage}
                    onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="st-tag">Tagline</Label>
                <Input
                  id="st-tag"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="st-phone">Store Phone</Label>
                  <Input
                    id="st-phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="st-email">Store Email</Label>
                  <Input
                    id="st-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="st-addr">Address</Label>
                <Input
                  id="st-addr"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="st-city">City</Label>
                  <Input
                    id="st-city"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="st-state">State</Label>
                  <Input
                    id="st-state"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="st-color">Brand Accent</Label>
                  <Input
                    id="st-color"
                    type="color"
                    className="h-10 cursor-pointer p-1"
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  />
                </div>
              </div>

              <Button type="submit" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Store Profile'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Team & Staff Management */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gold-400" />
                Team &amp; Staff
              </CardTitle>
              <CardDescription>RBAC accounts scoped to this store</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => setStaffModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Staff
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {team.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-charcoal-700 bg-charcoal-900 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ivory">{member.fullName}</p>
                  <p className="truncate text-[11px] text-ivory-dim">{member.email}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={member.isActive ? 'gold' : 'danger'}>{member.role}</Badge>
                  {member.id !== currentUser?.id && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void toggleStaffActive(member)}
                    >
                      {member.isActive ? 'Disable' : 'Enable'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Commercial SaaS Plans & Billing */}
      <Card className="border-gold-500/25">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-gold-400" />
                Commercial Plans &amp; WhatsApp Quota
              </CardTitle>
              <CardDescription>{billingNote}</CardDescription>
            </div>
            {tenant?.subscription && (
              <Badge variant="gold">
                {tenant.subscription.whatsappUsedThisMonth.toLocaleString()} /{' '}
                {tenant.subscription.monthlyWhatsappQuota.toLocaleString()} WA msgs used
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {tenant?.subscription && (
            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-charcoal-700">
                <div
                  className="h-full rounded-full bg-gold-500 transition-all"
                  style={{ width: `${tenant.subscription.percentUsed}%` }}
                />
              </div>
              <p className="text-[11px] text-ivory-dim">
                Current plan: <span className="text-ivory">{tenant.subscription.planName}</span> •
                Renews {tenant.subscription.renewsAt ? formatShortDate(tenant.subscription.renewsAt) : '—'}
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = tenant?.subscription?.planCode === plan.code;
              return (
                <div
                  key={plan.code}
                  className={`flex flex-col justify-between rounded-xl border p-5 ${
                    isCurrent
                      ? 'border-gold-400 bg-gold-500/[0.08]'
                      : 'border-charcoal-700 bg-charcoal-900'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-xl font-semibold text-ivory">{plan.name}</span>
                      {plan.recommended && <Badge variant="gold">Popular</Badge>}
                    </div>
                    <p className="font-serif text-2xl font-semibold text-gold-300">
                      {formatINR(plan.monthlyPriceInr)}
                      <span className="font-sans text-xs font-normal text-ivory-dim"> / month</span>
                    </p>
                    <p className="text-[11px] text-ivory-dim">{plan.tagline}</p>
                    <ul className="space-y-1 pt-2 text-[11px] text-ivory-muted">
                      {plan.features.map((f) => (
                        <li key={f}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                  <Button
                    className="mt-4 w-full"
                    size="sm"
                    variant={isCurrent ? 'secondary' : 'primary'}
                    disabled={isCurrent || switchingPlan === plan.code}
                    onClick={() => void handleChangePlan(plan.code)}
                  >
                    {isCurrent
                      ? 'Current Plan'
                      : switchingPlan === plan.code
                        ? 'Switching...'
                        : `Select ${plan.name}`}
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Modular AI Integration Registry */}
      <Card>
        <CardHeader>
          <CardTitle>AI &amp; Channel Integration Adapters</CardTitle>
          <CardDescription>
            WhatsApp Cloud API is ready for live per-store keys; Voice AI stays simulated until Stage 2B.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {tenant?.integrations.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-charcoal-700 bg-charcoal-900 p-4 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-ivory">{item.label}</p>
                <Badge
                  variant={item.mode === 'ACTIVE_LOCAL' || item.mode === 'LIVE' ? 'success' : 'gold'}
                >
                  {item.mode}
                </Badge>
              </div>
              <p className="mt-1 font-mono text-[11px] text-gold-300">{item.activeProvider}</p>
              <p className="mt-2 leading-relaxed text-ivory-dim">{item.description}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Audit Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-gold-400" />
            Recent Audit Logs
          </CardTitle>
          <CardDescription>Tenant-scoped security and operational event history</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-charcoal-700 text-ivory-dim">
                <th className="px-5 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-5 py-3 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/60">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-charcoal-750/40">
                  <td className="px-5 py-3 font-mono text-gold-300">{log.action}</td>
                  <td className="px-4 py-3 text-ivory-muted">{log.entityType}</td>
                  <td className="px-4 py-3 text-ivory-muted">{log.user?.fullName ?? 'System'}</td>
                  <td className="px-5 py-3 text-right text-ivory-dim">
                    {formatDateTime(log.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Add Staff Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title="Add Team Member"
        description="Create a staff, manager, or admin account for this jewellery store."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateStaff} className="space-y-3.5">
          <div>
            <Label htmlFor="sf-name">Full Name</Label>
            <Input
              id="sf-name"
              value={staffForm.fullName}
              onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="sf-email">Email</Label>
            <Input
              id="sf-email"
              type="email"
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="sf-pass">Temporary Password (min 8 chars)</Label>
            <Input
              id="sf-pass"
              type="password"
              minLength={8}
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="sf-role">Role</Label>
            <Select
              id="sf-role"
              value={staffForm.role}
              onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
            >
              <option value="STAFF">Staff (Customers, Cards, Campaigns)</option>
              <option value="MANAGER">Manager (+ Rates, Offers, WhatsApp)</option>
              <option value="ADMIN">Admin (+ Billing, Branding, Team)</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setStaffModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creatingStaff}>
              {creatingStaff ? 'Creating...' : 'Create Staff Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
