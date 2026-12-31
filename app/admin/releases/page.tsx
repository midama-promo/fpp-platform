'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search, X } from 'lucide-react';
import Loading from '../../../components/Loading';

const STATUS_FILTERS = [
  'ALL',
  'SUBMITTED',
  'IN_REVIEW',
  'CORRECTIONS_REQUIRED',
  'PROCESSING',
  'DELIVERED',
  'LIVE',
  'TAKEDOWN_REQUESTED',
  'COMPLETED',
  'REJECTED',
  'DRAFT',
];

const nice = (value: string) =>
  value
    ?.toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^\w/, (char) => char.toUpperCase());

export default function AdminQueue() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetch('/api/admin/releases', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load review queue.');
        setItems(data.releases || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load review queue.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.primaryArtistName || '').toLowerCase().includes(q) ||
        String(item.clientName || '').toLowerCase().includes(q) ||
        String(item.clientEmail || '').toLowerCase().includes(q) ||
        String(item.catalogueNumber || '').toLowerCase().includes(q) ||
        String(item.upc || '').toLowerCase().includes(q)
      );
    });
  }, [items, query, statusFilter]);

  return (
    <main className="min-h-screen px-5 py-8 md:px-10">
      <div className="mx-auto max-w-6xl animate-fade-up">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Admin dashboard
        </Link>

        <div className="mt-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="fpp-eyebrow">DISTRIBUTION QUEUE</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Release review queue
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Inspect previews, edit metadata or assets, and advance releases from In Review to Live.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, artist, client, UPC…"
              aria-label="Search releases"
              className="w-full rounded-xl border border-white/15 bg-black/30 py-2.5 pl-10 pr-9 text-sm outline-none focus:border-white/40"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-white/40 bg-white text-black'
                    : 'border-white/10 bg-white/[.04] text-zinc-400 hover:border-white/25 hover:text-white'
                }`}
              >
                {status === 'ALL' ? `All (${items.length})` : nice(status)}
              </button>
            );
          })}
        </div>

        {error && (
          <p className="mt-6 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-300">
            {error}
          </p>
        )}

        {loading ? (
          <Loading label="Loading review queue…" />
        ) : filtered.length === 0 ? (
          <div className="fpp-glass-card mt-8 rounded-2xl p-8 text-center text-sm text-zinc-400">
            No releases match the current search or status filter.
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {filtered.map((release) => (
              <Link
                key={release.id}
                href={`/admin/releases/view?id=${encodeURIComponent(release.id)}`}
                className="fpp-glass-card group block rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/30">
                      {release.coverAssetId ? <img src={`/api/assets/download?assetId=${encodeURIComponent(release.coverAssetId)}&inline=1`} alt={`${release.title} cover artwork`} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[10px] text-zinc-600">NO ART</div>}
                    </div>
                    <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span>{release.type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{release.trackCount} track(s)</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{release.catalogueNumber || 'No catalogue #'}</span>
                    </div>
                    <h2 className="mt-1.5 flex items-center gap-2 text-lg font-semibold">
                      <span className="truncate">{release.title}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition group-hover:text-white" />
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400">
                      {release.clientName || release.clientEmail} ·{' '}
                      {release.primaryArtistName || 'Track artists'}
                      {release.releaseDate
                        ? ` · ${String(release.releaseDate).slice(0, 10)}`
                        : ''}
                    </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                      release.status === 'REJECTED'
                        ? 'border-rose-400/35 text-rose-300'
                        : release.status === 'CORRECTIONS_REQUIRED'
                          ? 'border-amber-400/35 text-amber-300'
                          : release.status === 'LIVE'
                            ? 'border-emerald-400/35 text-emerald-300'
                            : 'border-white/15 text-zinc-300'
                    }`}
                  >
                    {release.hasTakedown ? `Takedown ${nice(release.status)}` : nice(release.status)}
                  </span>
                </div>

                {release.correctionReason && (
                  <p className="mt-3 text-xs text-amber-300">
                    Correction note: {release.correctionReason}
                  </p>
                )}
                {release.rejectionReason && (
                  <p className="mt-3 text-xs text-rose-300">
                    Rejection reason: {release.rejectionReason}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
