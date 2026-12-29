'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Tag, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatINR, formatShortDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, InlineAlert, PageHeader } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

interface Offer {
  id: string;
  name: string;
  description: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'MAKING_CHARGE_PERCENT';
  discountValue: number;
  makingChargeDiscount: number | null;
  promoCode: string | null;
  startDate: string;
  expiryDate: string;
  status: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'PAUSED';
}

const EMPTY_FORM = {
  name: '',
  description: '',
  discountType: 'MAKING_CHARGE_PERCENT',
  discountValue: '20',
  makingChargeDiscount: '20',
  promoCode: '',
  startDate: new Date().toISOString().slice(0, 10),
  expiryDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  status: 'ACTIVE',
};

export default function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [statusTab, setStatusTab] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Offer | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusTab ? `?status=${statusTab}` : '';
      const res = await apiRequest<Offer[]>(`/offers${qs}`);
      setOffers(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load offers.',
      });
    } finally {
      setLoading(false);
    }
  }, [statusTab]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setModalOpen(true);
  };

  const openEdit = (offer: Offer) => {
    setEditing(offer);
    setForm({
      name: offer.name,
      description: offer.description,
      discountType: offer.discountType,
      discountValue: String(offer.discountValue),
      makingChargeDiscount: offer.makingChargeDiscount !== null ? String(offer.makingChargeDiscount) : '',
      promoCode: offer.promoCode ?? '',
      startDate: offer.startDate,
      expiryDate: offer.expiryDate,
      status: offer.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        makingChargeDiscount: form.makingChargeDiscount ? Number(form.makingChargeDiscount) : null,
        promoCode: form.promoCode || null,
        startDate: form.startDate,
        expiryDate: form.expiryDate,
        status: form.status,
      };
      if (editing) {
        await apiRequest(`/offers/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setFeedback({ type: 'success', text: `Updated offer "${form.name}".` });
      } else {
        await apiRequest('/offers', { method: 'POST', body: JSON.stringify(payload) });
        setFeedback({ type: 'success', text: `Created offer "${form.name}".` });
      }
      setModalOpen(false);
      await loadOffers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save offer.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/offers/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: `Deleted offer "${deleteTarget.name}".` });
      setDeleteTarget(null);
      await loadOffers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete offer.',
      });
    }
  };

  const discountLabel = (o: Offer) => {
    if (o.discountType === 'MAKING_CHARGE_PERCENT') return `${o.discountValue}% off making charges`;
    if (o.discountType === 'PERCENTAGE') return `${o.discountValue}% off`;
    return `${formatINR(o.discountValue)} flat off`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offers & Making Charges"
        subtitle="Configure active, scheduled, and expired jewellery promotions for greetings and campaigns."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Create Offer
          </Button>
        }
      />

      {feedback && (
        <InlineAlert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </InlineAlert>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: 'All Offers', value: '' },
          { label: 'Active', value: 'ACTIVE' },
          { label: 'Scheduled', value: 'SCHEDULED' },
          { label: 'Expired', value: 'EXPIRED' },
          { label: 'Paused', value: 'PAUSED' },
        ].map((tab) => (
          <Button
            key={tab.value || 'all'}
            size="sm"
            variant={statusTab === tab.value ? 'primary' : 'secondary'}
            onClick={() => setStatusTab(tab.value)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-ivory-muted">Loading offers...</div>
      ) : offers.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No offers found"
          description="Create a making charge waiver or festive privilege to embed in greeting cards."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Create Offer
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => (
            <Card key={offer.id} className="flex flex-col justify-between">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge
                      variant={
                        offer.status === 'ACTIVE'
                          ? 'success'
                          : offer.status === 'SCHEDULED'
                            ? 'info'
                            : offer.status === 'PAUSED'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {offer.status}
                    </Badge>
                    <h3 className="mt-2 font-serif text-xl font-semibold text-ivory">{offer.name}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(offer)}>
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-red-300 hover:bg-red-500/15"
                      onClick={() => setDeleteTarget(offer)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-ivory-muted">{offer.description}</p>

                <div className="rounded-lg border border-gold-500/25 bg-gold-500/[0.06] px-3 py-2">
                  <p className="text-xs font-semibold text-gold-300">{discountLabel(offer)}</p>
                  {offer.makingChargeDiscount !== null &&
                    offer.discountType !== 'MAKING_CHARGE_PERCENT' && (
                      <p className="text-[11px] text-ivory-muted">
                        + {offer.makingChargeDiscount}% making charge discount
                      </p>
                    )}
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px] text-ivory-dim">
                  <span>
                    {formatShortDate(offer.startDate)} – {formatShortDate(offer.expiryDate)}
                  </span>
                  {offer.promoCode && (
                    <span className="rounded border border-charcoal-600 bg-charcoal-900 px-2 py-0.5 font-mono text-gold-300">
                      {offer.promoCode}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Offer' : 'Create Jewellery Offer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="offer-name">Offer Name *</Label>
            <Input
              id="offer-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="offer-desc">Description *</Label>
            <Textarea
              id="offer-desc"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="offer-type">Discount Type</Label>
              <Select
                id="offer-type"
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
              >
                <option value="MAKING_CHARGE_PERCENT">Making Charge % Off</option>
                <option value="PERCENTAGE">Percentage Discount</option>
                <option value="FIXED_AMOUNT">Fixed Amount (₹)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="offer-val">Discount Value *</Label>
              <Input
                id="offer-val"
                type="number"
                step="0.01"
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="offer-mc">Making Charge Discount % (Optional)</Label>
              <Input
                id="offer-mc"
                type="number"
                step="0.01"
                value={form.makingChargeDiscount}
                onChange={(e) => setForm({ ...form, makingChargeDiscount: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="offer-code">Promo Code (Optional)</Label>
              <Input
                id="offer-code"
                placeholder="e.g., BDAY25MC"
                value={form.promoCode}
                onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="offer-start">Start Date</Label>
              <Input
                id="offer-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="offer-end">Expiry Date</Label>
              <Input
                id="offer-end"
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="offer-status">Status</Label>
              <Select
                id="offer-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="ACTIVE">Active</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="PAUSED">Paused</option>
                <option value="EXPIRED">Expired</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Offer'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Offer"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-ivory-muted">
          Delete offer <span className="font-semibold text-ivory">{deleteTarget?.name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleDelete()}>
            Delete Offer
          </Button>
        </div>
      </Modal>
    </div>
  );
}
