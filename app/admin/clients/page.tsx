'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Eye, Search, UserPlus } from 'lucide-react';
import Loading from '../../../components/Loading';

const inputClass =
  'rounded-xl border border-white/15 bg-black/35 px-4 py-2.5 text-sm outline-none focus:border-white/40';

export default function Clients() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'ok' | 'error'>('ok');
  const [busy, setBusy] = useState(false);

  const showMsg = (text: string, nextTone: 'ok' | 'error') => {
    setMessage(text);
    setTone(nextTone);
  };

  async function load() {
    const r = await fetch('/api/admin/clients', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Could not load clients.');
    setItems(j.clients || []);
  }

  useEffect(() => {
    load()
      .catch((e) => showMsg(e.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  async function impersonate(clientId: string) {
    setBusy(true);
    setMessage('');
    try {
      const r = await fetch('/api/admin/clients/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId }),
      });
      const j = await r.json();
      if (!r.ok) throw Error(j.error || 'Could not open client view.');
      window.location.href = j.redirect || '/dashboard';
    } catch (e: any) {
      showMsg(e.message || 'Could not open client view.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBan(c: any) {
    setBusy(true);
    setMessage('');
    try {
      const r = await fetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: c.id, isActive: !c.isActive }),
      });
      const j = await r.json();
      if (!r.ok) throw Error(j.error || 'Could not update client status.');
      await load();
      showMsg(
        c.isActive ? 'Client access suspended.' : 'Client access restored.',
        'ok'
      );
    } catch (e: any) {
      showMsg(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const r = await fetch('/api/admin/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim() }),
      });
      const j = await r.json();
      if (!r.ok) throw Error(j.error || 'Could not register client.');
      showMsg(
        j.emailSent
          ? 'Client registered and invitation email sent.'
          : 'Client registered, but email was not sent. Check Resend configuration.',
        j.emailSent ? 'ok' : 'error'
      );
      setName('');
      setEmail('');
      await load();
    } catch (e: any) {
      showMsg(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Admin dashboard
        </Link>

        <div className="mt-7">
          <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-500">
            Access management
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Client management</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Register clients, send invitations, suspend access, or securely impersonate
            a client workspace.
          </p>
        </div>

        <form onSubmit={add} className="fpp-glass-card mt-7 grid gap-3 rounded-2xl p-6 md:grid-cols-3">
          <input
            className={inputClass}
            placeholder="Client full name (optional)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            required
            type="email"
            className={inputClass}
            placeholder="Client email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {busy ? 'Registering…' : 'Register & invite'}
          </button>
          {message && (
            <p
              role="status"
              className={`rounded-xl border p-3 text-sm md:col-span-3 ${
                tone === 'ok'
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
              }`}
            >
              {message}
            </p>
          )}
        </form>

        {loading ? (
          <Loading label="Loading registered clients…" />
        ) : (
          <section className="fpp-glass-card mt-7 overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
              <h2 className="font-semibold tabular-nums">
                Registered clients ({filtered.length})
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name or email…"
                  aria-label="Search clients"
                  className={`${inputClass} w-full pl-9`}
                />
              </div>
            </div>
            {filtered.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">
                {items.length === 0
                  ? 'No clients registered yet.'
                  : 'No clients match your search.'}
              </p>
            ) : (
              filtered.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0"
                >
                  <div className="min-w-0">
                    <div className="font-medium">{c.name || 'Unnamed client'}</div>
                    <div className="text-sm text-zinc-400 tabular-nums">
                      {c.email} · {c.releaseCount} release{c.releaseCount === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        c.isActive
                          ? 'border border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
                          : 'border border-rose-400/25 bg-rose-400/10 text-rose-300'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      type="button"
                      disabled={busy || !c.isActive}
                      onClick={() => impersonate(c.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium hover:bg-white/10 disabled:opacity-40"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View as client
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleBan(c)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        c.isActive
                          ? 'border-rose-400/30 text-rose-300 hover:bg-rose-400/10'
                          : 'border-emerald-400/30 text-emerald-300 hover:bg-emerald-400/10'
                      }`}
                    >
                      {c.isActive ? 'Ban user' : 'Unban user'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </div>
    </main>
  );
}
