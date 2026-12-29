'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Gem } from 'lucide-react';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace('/dashboard');
    } else {
      router.replace('/login');
    }
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-charcoal-900">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-gold-500/40 bg-gold-500/10 text-gold-400">
        <Gem className="h-6 w-6" />
      </div>
      <p className="mt-4 font-serif text-xl text-ivory">JewelWish AI</p>
      <p className="mt-1 text-xs text-ivory-dim">Preparing your workspace...</p>
    </div>
  );
}
