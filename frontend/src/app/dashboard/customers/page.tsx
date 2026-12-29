'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Cake,
  Download,
  Edit3,
  Heart,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@jewelwish/shared';
import { apiRequest } from '@/lib/api';
import { formatShortDate, languageLabel } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, InlineAlert, PageHeader } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface Customer {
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
  status: 'ACTIVE' | 'VIP' | 'INACTIVE' | 'OPTED_OUT';
  notes: string | null;
}

const SAMPLE_CSV = `full_name,mobile_number,email,birthday,anniversary_date,preferred_language,whatsapp_consent,voice_consent,notes
Asha Nair,+919000009001,asha.nair@example.demo,1990-01-12,2016-05-20,en,true,true,Prefers diamond earrings
Deepak Shah,+919000009002,deepak.shah@example.demo,1985-01-25,,gu,true,false,WhatsApp updates only`;

const EMPTY_FORM = {
  fullName: '',
  mobileNumber: '',
  email: '',
  birthday: '',
  anniversaryDate: '',
  preferredLanguage: 'en',
  whatsappConsent: true,
  voiceConsent: true,
  status: 'ACTIVE',
  notes: '',
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [occasionFilter, setOccasionFilter] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '100');
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (languageFilter) params.set('language', languageFilter);
      if (occasionFilter) params.set('occasion', occasionFilter);
      const res = await apiRequest<Customer[]>(`/customers?${params.toString()}`);
      setCustomers(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load customers.',
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, languageFilter, occasionFilter]);

  useEffect(() => {
    const t = setTimeout(() => void fetchCustomers(), 200);
    return () => clearTimeout(t);
  }, [fetchCustomers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      mobileNumber: c.mobileNumber,
      email: c.email ?? '',
      birthday: c.birthday,
      anniversaryDate: c.anniversaryDate ?? '',
      preferredLanguage: c.preferredLanguage,
      whatsappConsent: c.whatsappConsent,
      voiceConsent: c.voiceConsent,
      status: c.status,
      notes: c.notes ?? '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        fullName: form.fullName,
        mobileNumber: form.mobileNumber,
        email: form.email || null,
        birthday: form.birthday,
        anniversaryDate: form.anniversaryDate || null,
        preferredLanguage: form.preferredLanguage,
        whatsappConsent: form.whatsappConsent,
        voiceConsent: form.voiceConsent,
        status: form.status,
        notes: form.notes || null,
      };
      if (editing) {
        await apiRequest(`/customers/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: `Updated customer "${form.fullName}".` });
      } else {
        await apiRequest('/customers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: `Added customer "${form.fullName}".` });
      }
      setFormOpen(false);
      await fetchCustomers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save customer.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/customers/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: `Deleted customer "${deleteTarget.fullName}".` });
      setDeleteTarget(null);
      await fetchCustomers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete customer.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCsvImport = async () => {
    setImporting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ imported: number; skipped: number; errors: string[] }>(
        '/customers/import-csv',
        {
          method: 'POST',
          body: JSON.stringify({ csvText }),
        },
      );
      setCsvOpen(false);
      setFeedback({
        type: 'success',
        text: `CSV import complete: ${res.data.imported} imported/updated, ${res.data.skipped} skipped.`,
      });
      await fetchCustomers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'CSV import failed.',
      });
    } finally {
      setImporting(false);
    }
  };

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jewelwish-sample-customers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusBadge = (status: Customer['status']) => {
    switch (status) {
      case 'VIP':
        return <Badge variant="gold">VIP</Badge>;
      case 'ACTIVE':
        return <Badge variant="success">Active</Badge>;
      case 'INACTIVE':
        return <Badge variant="warning">Inactive</Badge>;
      default:
        return <Badge variant="danger">Opted Out</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        subtitle={`Manage patron profiles, occasions, language preferences, and communication consents (${total} records).`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCsvOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Add Customer
            </Button>
          </>
        }
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ivory-dim" />
            <Input
              className="pl-9"
              placeholder="Search name, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="VIP">VIP</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="OPTED_OUT">Opted Out</option>
          </Select>
          <Select value={languageFilter} onChange={(e) => setLanguageFilter(e.target.value)}>
            <option value="">All Languages</option>
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.nativeName})
              </option>
            ))}
          </Select>
          <Select value={occasionFilter} onChange={(e) => setOccasionFilter(e.target.value)}>
            <option value="">All Occasions</option>
            <option value="upcoming_birthday">Upcoming Birthdays (30d)</option>
            <option value="upcoming_anniversary">Upcoming Anniversaries (30d)</option>
            <option value="has_anniversary">Has Anniversary Date</option>
          </Select>
        </CardContent>
      </Card>

      {/* Customer Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-xs text-ivory-muted">Loading customers...</div>
          ) : customers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No customers match your filters"
                description="Add a new jewellery patron or import a CSV file to get started."
                action={
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" /> Add Customer
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-charcoal-700 text-ivory-dim">
                    <th className="px-5 py-3.5 font-medium">Customer</th>
                    <th className="px-4 py-3.5 font-medium">Occasions</th>
                    <th className="px-4 py-3.5 font-medium">Language</th>
                    <th className="px-4 py-3.5 font-medium">Consent</th>
                    <th className="px-4 py-3.5 font-medium">Status</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-700/60">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-charcoal-750/40">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/dashboard/customers/${c.id}`}
                          className="font-semibold text-ivory hover:text-gold-300"
                        >
                          {c.fullName}
                        </Link>
                        <p className="text-[11px] text-ivory-dim">{c.mobileNumber}</p>
                      </td>
                      <td className="px-4 py-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-ivory-muted">
                          <Cake className="h-3 w-3 text-gold-400" />
                          <span>{formatShortDate(c.birthday)}</span>
                          {c.daysUntilBirthday !== null && c.daysUntilBirthday <= 30 && (
                            <Badge variant="gold" className="px-1.5 py-0 text-[10px]">
                              {c.daysUntilBirthday === 0 ? 'Today' : `${c.daysUntilBirthday}d`}
                            </Badge>
                          )}
                        </div>
                        {c.anniversaryDate && (
                          <div className="flex items-center gap-1.5 text-ivory-dim">
                            <Heart className="h-3 w-3 text-rose-300" />
                            <span>{formatShortDate(c.anniversaryDate)}</span>
                            {c.daysUntilAnniversary !== null && c.daysUntilAnniversary <= 30 && (
                              <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                                {c.daysUntilAnniversary === 0
                                  ? 'Today'
                                  : `${c.daysUntilAnniversary}d`}
                              </Badge>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-ivory-muted">
                        {languageLabel(c.preferredLanguage)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={c.whatsappConsent ? 'success' : 'neutral'}>
                            WA {c.whatsappConsent ? 'On' : 'Off'}
                          </Badge>
                          <Badge variant={c.voiceConsent ? 'success' : 'neutral'}>
                            Voice {c.voiceConsent ? 'On' : 'Off'}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">{statusBadge(c.status)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(c)}
                            aria-label={`Edit ${c.fullName}`}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-300 hover:bg-red-500/15 hover:text-red-200"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.fullName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Customer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
        description="Maintain accurate celebration dates and explicit channel consent."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-name">Full Name *</Label>
              <Input
                id="cust-name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="cust-mobile">Mobile Number *</Label>
              <Input
                id="cust-mobile"
                placeholder="+919000000099"
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-email">Email (Optional)</Label>
              <Input
                id="cust-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="cust-lang">Preferred Language</Label>
              <Select
                id="cust-lang"
                value={form.preferredLanguage}
                onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-bday">Birthday *</Label>
              <Input
                id="cust-bday"
                type="date"
                value={form.birthday}
                onChange={(e) => setForm({ ...form, birthday: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="cust-anniv">Anniversary Date (Optional)</Label>
              <Input
                id="cust-anniv"
                type="date"
                value={form.anniversaryDate}
                onChange={(e) => setForm({ ...form, anniversaryDate: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-status">Customer Status</Label>
              <Select
                id="cust-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="ACTIVE">Active</option>
                <option value="VIP">VIP</option>
                <option value="INACTIVE">Inactive</option>
                <option value="OPTED_OUT">Opted Out</option>
              </Select>
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex items-center gap-2 text-xs text-ivory-muted">
                <input
                  type="checkbox"
                  checked={form.whatsappConsent}
                  onChange={(e) => setForm({ ...form, whatsappConsent: e.target.checked })}
                  className="accent-gold-500"
                />
                WhatsApp communication consent
              </label>
              <label className="flex items-center gap-2 text-xs text-ivory-muted">
                <input
                  type="checkbox"
                  checked={form.voiceConsent}
                  onChange={(e) => setForm({ ...form, voiceConsent: e.target.checked })}
                  className="accent-gold-500"
                />
                Voice AI outbound call consent
              </label>
            </div>
          </div>

          <div>
            <Label htmlFor="cust-notes">Notes</Label>
            <Textarea
              id="cust-notes"
              placeholder="Jewellery preferences, gifting occasions, family notes..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Customer"
        description="This permanently removes the patron profile and associated outreach history."
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-ivory-muted">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-ivory">{deleteTarget?.fullName}</span> (
          {deleteTarget?.mobileNumber})?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleDelete()} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </Button>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import Customers via CSV"
        description="Paste CSV text or upload a .csv file. Existing mobile numbers are safely updated."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="file"
              accept=".csv,text/csv"
              className="text-xs text-ivory-muted file:mr-3 file:rounded-lg file:border-0 file:bg-charcoal-700 file:px-3 file:py-1.5 file:text-xs file:text-ivory hover:file:bg-charcoal-600"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setCsvText(String(reader.result ?? ''));
                reader.readAsText(file);
              }}
            />
            <Button variant="outline" size="sm" onClick={downloadSampleCsv}>
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </Button>
          </div>
          <Textarea
            className="min-h-[180px] font-mono text-xs"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCsvOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleCsvImport()} disabled={importing}>
              {importing ? 'Importing...' : 'Import Customers'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
