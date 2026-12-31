'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, AudioLines, Disc3, Wallet, LogOut, Users, TrendingUp } from 'lucide-react';
import Loading from '../../components/Loading';

type User = { email: string; name: string | null; role: 'ADMIN' | 'CLIENT' };

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [impersonating, setImpersonating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) {
          router.replace('/login');
          return null;
        }
        const result = await r.json();
        setImpersonating(Boolean(result.impersonating));
        return result.user as User;
      })
      .then((u) => {
        if (u) setUser(u);
      })
      .catch(() => router.replace('/login'))
      .finally(() => setLoading(false));
  }, [router]);

  async function logout() {
    setError('');
    if (impersonating) {
      const response = await fetch('/api/admin/clients/impersonate/exit', {
        method: 'POST',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.redirect) {
          router.replace(result.redirect);
          return;
        }
        setError(result.error || 'Could not restore admin session.');
        return;
      }
      router.replace(result.redirect || '/admin');
      return;
    }
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  if (loading || !user) return <Loading label="Loading your FPP workspace…" />;

  const cards = [
    {
      icon: AudioLines,
      title: 'Submit a release',
      desc: 'Submit singles, EPs and albums with your audio files.',
      href: '/dashboard/releases/new',
    },
    {
      icon: Disc3,
      title: 'My releases',
      desc: 'Track reviews, corrections, pre-save links and delivery.',
      href: '/dashboard/releases',
    },
    {
      icon: TrendingUp,
      title: 'Streams Analytics',
      desc: 'Review Spotify and YouTube performance across live releases.',
      href: '/dashboard/analytics',
    },
    {
      icon: Wallet,
      title: 'Royalties & withdrawals',
      desc: 'Review your balance and bank transfer request history.',
      href: '/dashboard/royalties',
    },
    {
      icon: Users,
      title: 'Account profile',
      desc: 'Edit your name, surname and verified email address.',
      href: '/dashboard/profile',
    },
    {
      icon: Disc3,
      title: 'Artist profiles',
      desc: 'Save artists and reuse them across future releases.',
      href: '/dashboard/artists',
    },
    {
      icon: AudioLines,
      title: 'YouTube OAC',
      desc: 'Request an Official Artist Channel.',
      href: '/dashboard/oac',
    },
    {
      icon: Disc3,
      title: 'Takedown requests',
      desc: 'Request removal of a distributed release.',
      href: '/dashboard/takedowns',
    },
  ];

  return (
    <main className="p-6 lg:p-10">
      <div className="fpp-workspace-inner mx-auto max-w-6xl animate-fade-up">
        <header className="fpp-workspace-header flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/fpp-logo.webp"
              alt="FPP logo"
              className="h-11 w-11 rounded-xl object-contain"
            />
            <span className="font-bold tracking-[.18em]">
              FPP <span className="text-zinc-500">/ CLIENT</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-sm text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {impersonating ? 'Exit client view' : 'Sign out'}
          </button>
        </header>

        <div className="fpp-page-heading mt-12">
          <p className="fpp-eyebrow">CLIENT WORKSPACE</p>
          <h1 className="mt-3 text-4xl font-bold">Your workspace</h1>
        </div>
        <p className="mt-3 text-zinc-400">
          Welcome, {user.name || user.email}. Manage your releases, catalogue and artist services.
        </p>

        {error && (
          <p className="mt-5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-sm text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ icon: Icon, title, desc, href }) => (
            <Link
              key={title}
              href={href}
              className="fpp-glass-card group rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-6 w-6" aria-hidden="true" />
                <ArrowUpRight className="h-4 w-4 text-zinc-500 transition group-hover:text-white" />
              </div>
              <h2 className="mt-6 font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-zinc-500">{desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
