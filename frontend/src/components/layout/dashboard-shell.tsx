'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Cake,
  ChevronDown,
  Coins,
  Gem,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  PhoneCall,
  Settings,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { apiRequest } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/ui/theme-toggle';

const NAV_ITEMS = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Customers', href: '/dashboard/customers', icon: Users },
  { label: 'Campaigns', href: '/dashboard/campaigns', icon: Megaphone },
  { label: 'Voice AI', href: '/dashboard/voice-ai', icon: PhoneCall },
  { label: 'Greeting Studio', href: '/dashboard/greeting-studio', icon: ImageIcon },
  { label: 'Gold & Silver Rates', href: '/dashboard/rates', icon: Coins },
  { label: 'Offers', href: '/dashboard/offers', icon: Tag },
  { label: 'WhatsApp', href: '/dashboard/whatsapp', icon: MessageCircle },
  { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
];

interface UpcomingNotice {
  id: string;
  fullName: string;
  occasion: 'BIRTHDAY' | 'ANNIVERSARY';
  daysUntil: number | null;
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, tenant, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notices, setNotices] = useState<UpcomingNotice[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ upcomingCelebrations: UpcomingNotice[] }>('/analytics/overview')
      .then((res) => setNotices(res.data.upcomingCelebrations ?? []))
      .catch(() => undefined);
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-charcoal-900">
        <div className="text-center">
          <Gem className="mx-auto h-7 w-7 text-gold-400" />
          <p className="mt-3 text-sm text-ivory-muted">Loading workspace...</p>
        </div>
      </div>
    );
  }

  const initials = user.fullName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isNavActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex min-h-screen bg-charcoal-900 text-ivory">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-charcoal-700/80 bg-charcoal-950 transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-charcoal-800 px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold-500/45 bg-gold-500/12 text-gold-400">
              <Gem className="h-4 w-4" />
            </div>
            <div>
              <span className="block font-serif text-lg font-semibold leading-none text-ivory">
                JewelWish AI
              </span>
              <span className="block text-[9px] uppercase tracking-[0.2em] text-gold-400/90">
                Retail Suite
              </span>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1 text-ivory-muted hover:text-ivory lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  active
                    ? 'border border-gold-500/30 bg-gold-500/12 font-medium text-gold-300'
                    : 'border border-transparent text-ivory-muted hover:bg-charcoal-800 hover:text-ivory',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-gold-400' : 'text-ivory-dim')} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-charcoal-800 p-4">
          <div className="rounded-xl border border-gold-500/20 bg-gold-500/[0.05] p-3">
            <p className="text-[11px] font-semibold text-gold-300">Simulation Sandbox</p>
            <p className="mt-1 text-[10px] leading-relaxed text-ivory-dim">
              Voice AI, WhatsApp &amp; sample rates run safely offline without live API charges.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-charcoal-700/80 bg-charcoal-950/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-charcoal-700 p-2 text-ivory-muted hover:text-ivory lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="font-serif text-lg font-semibold leading-tight text-ivory">
                {tenant?.name ?? 'Jewellery Store'}
              </p>
              <p className="hidden text-[11px] text-ivory-dim sm:block">
                {tenant?.tagline ?? 'Personalized Client Concierge Workspace'}
              </p>
            </div>
            {tenant?.simulationMode && (
              <Badge variant="gold" className="hidden md:inline-flex">
                Simulation Mode
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-charcoal-700 bg-charcoal-850 p-2 text-ivory-muted transition-colors hover:border-gold-500/40 hover:text-ivory"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notices.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gold-400" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-charcoal-700 bg-charcoal-850 p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <p className="text-xs font-semibold text-ivory">Upcoming Celebrations</p>
                    <Badge variant="gold">{notices.length}</Badge>
                  </div>
                  {notices.length === 0 ? (
                    <p className="px-1 py-4 text-center text-xs text-ivory-dim">
                      No celebrations in the next 30 days.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                      {notices.slice(0, 6).map((n) => (
                        <Link
                          key={`${n.id}-${n.occasion}`}
                          href={`/dashboard/customers/${n.id}`}
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg p-2 text-xs transition-colors hover:bg-charcoal-750"
                        >
                          <Cake className="h-3.5 w-3.5 shrink-0 text-gold-400" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-ivory">{n.fullName}</p>
                            <p className="text-[11px] text-ivory-dim">
                              {n.occasion === 'BIRTHDAY' ? 'Birthday' : 'Anniversary'} •{' '}
                              {n.daysUntil === 0 ? 'Today!' : `in ${n.daysUntil} day(s)`}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg border border-charcoal-700 bg-charcoal-850 px-2.5 py-1.5 text-left transition-colors hover:border-gold-500/40"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-500/20 text-xs font-semibold text-gold-300">
                  {initials}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-medium leading-tight text-ivory">{user.fullName}</p>
                  <p className="text-[10px] uppercase tracking-wider text-ivory-dim">{user.role}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-ivory-dim" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-charcoal-700 bg-charcoal-850 p-1.5 shadow-2xl">
                  <div className="border-b border-charcoal-700 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-ivory">{user.fullName}</p>
                    <p className="truncate text-[11px] text-ivory-dim">{user.email}</p>
                  </div>
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-ivory-muted hover:bg-charcoal-750 hover:text-ivory"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Account Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
