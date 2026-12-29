'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Gem } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { InlineAlert } from '@/components/ui/feedback';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    storeName: '',
    fullName: '',
    email: '',
    password: '',
    phone: '',
    city: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        storeName: form.storeName,
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        phone: form.phone || undefined,
        city: form.city || undefined,
      });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-charcoal-950 p-6">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold-500/45 bg-gold-500/12 text-gold-400">
            <Gem className="h-5 w-5" />
          </div>
          <span className="font-serif text-2xl font-semibold text-ivory">JewelWish AI</span>
        </div>

        <div className="rounded-2xl border border-charcoal-700 bg-charcoal-850 p-7 shadow-luxury">
          <h1 className="font-serif text-2xl font-semibold text-ivory">Create Your Store Workspace</h1>
          <p className="mt-1 text-xs text-ivory-muted">
            Provision an isolated multi-tenant sandbox for your jewellery showroom.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && <InlineAlert variant="error">{error}</InlineAlert>}

            <div>
              <Label htmlFor="storeName">Jewellery Store Name</Label>
              <Input
                id="storeName"
                placeholder="e.g., Aurelia Fine Jewellers"
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="fullName">Your Full Name</Label>
                <Input
                  id="fullName"
                  placeholder="Owner / Manager Name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  placeholder="Mumbai"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="email">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="owner@yourstore.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="phone">Store Phone (Optional)</Label>
                <Input
                  id="phone"
                  placeholder="+91 90000 00000"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="password">Password (min 8 characters)</Label>
              <Input
                id="password"
                type="password"
                placeholder="Create a strong password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                minLength={8}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating workspace...' : 'Launch Isolated Workspace'}
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-ivory-muted">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-gold-400 hover:text-gold-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
