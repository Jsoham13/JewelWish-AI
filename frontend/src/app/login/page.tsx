'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Gem, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { InlineAlert } from '@/components/ui/feedback';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setEmail('admin@royalheritage.demo');
    setPassword('JewelWish@2026');
    setError(null);
  };

  return (
    <div className="flex min-h-screen bg-charcoal-950">
      {/* Left luxury editorial panel */}
      <div className="relative hidden w-1/2 flex-col justify-between border-r border-charcoal-700/80 bg-charcoal-900 p-12 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold-500/45 bg-gold-500/12 text-gold-400">
            <Gem className="h-5 w-5" />
          </div>
          <div>
            <p className="font-serif text-xl font-semibold tracking-wide text-ivory">JewelWish AI</p>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold-400">
              Client Concierge SaaS
            </p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-gold-400">
            Built for Fine Jewellery Retailers
          </p>
          <h1 className="font-serif text-5xl font-semibold leading-[1.1] text-ivory">
            Every celebration deserves a golden touch.
          </h1>
          <p className="text-sm leading-relaxed text-ivory-muted">
            Automate birthday &amp; anniversary wishes, personalize luxury greeting cards, share
            verified daily gold &amp; silver rates, and manage consent-first WhatsApp &amp; Voice AI
            outreach — all inside a multi-tenant platform.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-charcoal-700 bg-charcoal-850/90 p-4">
              <Sparkles className="h-4 w-4 text-gold-400" />
              <p className="mt-2 text-xs font-semibold text-ivory">Greeting Studio</p>
              <p className="mt-1 text-[11px] text-ivory-dim">
                Deterministic luxury PNG cards in 7 Indian languages.
              </p>
            </div>
            <div className="rounded-xl border border-charcoal-700 bg-charcoal-850/90 p-4">
              <ShieldCheck className="h-4 w-4 text-gold-400" />
              <p className="mt-2 text-xs font-semibold text-ivory">Consent &amp; Isolation</p>
              <p className="mt-1 text-[11px] text-ivory-dim">
                Tenant-isolated PostgreSQL architecture with safe simulation mode.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-ivory-dim">
          Demo sandbox uses fictional store records &amp; simulated outreach channels.
        </p>
      </div>

      {/* Right login form */}
      <div className="relative flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="absolute right-5 top-5">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold-500/45 bg-gold-500/12 text-gold-400">
              <Gem className="h-5 w-5" />
            </div>
            <span className="font-serif text-2xl font-semibold text-ivory">JewelWish AI</span>
          </div>

          <div>
            <h2 className="font-serif text-3xl font-semibold text-ivory">Welcome back</h2>
            <p className="mt-1 text-sm text-ivory-muted">
              Sign in to manage your jewellery store’s client engagement workspace.
            </p>
          </div>

          <div className="rounded-2xl border border-charcoal-700 bg-charcoal-850 p-6 shadow-luxury">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <InlineAlert variant="error">{error}</InlineAlert>}

              <div>
                <Label htmlFor="email">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="admin@royalheritage.demo"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
              </Button>
            </form>

            <div className="mt-5 border-t border-charcoal-700 pt-4">
              <div className="flex items-center justify-between rounded-lg border border-gold-500/25 bg-gold-500/[0.06] px-3.5 py-2.5">
                <div className="text-[11px] leading-snug text-ivory-muted">
                  <p className="font-semibold text-gold-300">Royal Heritage Jewellers (Demo)</p>
                  <p className="font-mono text-[11px]">admin@royalheritage.demo</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={fillDemo}>
                  Use Demo
                </Button>
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-ivory-muted">
            Setting up a new jewellery business?{' '}
            <Link href="/register" className="font-medium text-gold-400 hover:text-gold-300">
              Create a store workspace
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
