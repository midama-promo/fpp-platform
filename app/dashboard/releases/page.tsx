'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Plus, Search } from 'lucide-react';
import Loading from '../../../components/Loading';

const nice = (s: string) =>
  s ? s.toLowerCase().replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase()) : '';

const PIPELINE = ['IN_REVIEW', 'PROCESSING', 'DELIVERED', 'LIVE'];

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'IN_REVIEW', label: 'In review' },
  { value: 'CORRECTIONS_REQUIRED', label: 'Corrections' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'LIVE', label: 'Live' },
  { value: 'TAKEDOWN_REQUESTED', label: 'Takedown requested' },
  { value: 'TAKEDOWN_PROCESSING', label: 'Takedown processing' },
  { value: 'TAKEDOWN_COMPLETED', label: 'Takedown completed' },
  { value: 'TAKEDOWN_REJECTED', label: 'Takedown rejected' },
  { value: 'REJECTED', label: 'Rejected' },
];

const badgeClass = (status: string) => {
  switch (status) {
    case 'LIVE':
      return 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200';
    case 'DELIVERED':
      return 'border-sky-400/35 bg-sky-400/10 text-sky-200';
    case 'PROCESSING':
      return 'border-indigo-400/35 bg-indigo-400/10 text-indigo-200';
    case 'IN_REVIEW':
    case 'SUBMITTED':
      return 'border-white/20 bg-white/10 text-zinc-200';
    case 'CORRECTIONS_REQUIRED':
      return 'border-amber-400/35 bg-amber-400/10 text-amber-200';
    case 'REJECTED':
      return 'border-rose-400/35 bg-rose-400/10 text-rose-200';
    default:
      return 'border-white/15 bg-white/5 text-zinc-300';
  }
};

export default function ReleasesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('submitted') === '1') {
      setNotice('Your release was submitted successfully and is now in the review queue.');
    }
    fetch('/api/releases', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || 'Could not load releases.');
        setItems(d.releases || []);
      })
      .catch((e) => setError(e.message || 'Could not load releases.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.title, r.primaryArtistName, r.catalogueNumber, r.type]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [items, query, statusFilter]);

  return (
    <main className="min-h-screen p-6 lg:p-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-500">
              Audio catalogue
            </p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight">My releases</h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Open any release to inspect track metadata, preview or download uploaded audio
              and artwork, view review updates, or access delivery links.
            </p>
          </div>
          <Link
            href="/dashboard/releases/new"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black shadow-lg hover:-translate-y-0.5"
          >
            <Plus className="h-4 w-4" />
            New release
          </Link>
        </div>

        {notice && (
          <div
            role="status"
            className="mt-5 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm text-emerald-200 backdrop-blur-xl animate-fade-up"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-200 backdrop-blur-xl"
          >
            {error}
          </div>
        )}

        {!loading && items.length > 0 && (
          <div className="fpp-glass-card mt-6 rounded-2xl p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-sm">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title, artist, or catalogue no…"
                  aria-label="Search releases"
                  className="w-full rounded-xl border border-white/15 bg-black/30 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-white/35"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setStatusFilter(f.value)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                      statusFilter === f.value
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <Loading label="Loading your release catalogue…" />
        ) : items.length === 0 ? (
          <div className="fpp-glass-card mt-8 rounded-2xl p-10 text-center">
            <h2 className="text-lg font-semibold">No releases yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              Start your first audio-only Single, EP, or Album submission to deliver to
              partner stores.
            </p>
            <Link
              href="/dashboard/releases/new"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black"
            >
              <Plus className="h-4 w-4" />
              Create your first release
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="fpp-glass-card mt-8 rounded-2xl p-8 text-center text-sm text-zinc-400">
            No releases match your current search or filter.
          </div>
        ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((r) => {
              const pipeIdx = PIPELINE.indexOf(r.status);
              const showPipeline = pipeIdx >= 0;
              return (
                <Link
                  key={r.id}
                  href={`/dashboard/releases/view?id=${encodeURIComponent(r.id)}`}
                  className="fpp-glass-card group flex min-h-52 flex-col rounded-2xl p-5 animate-fade-up"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
                        {r.type} · {r.trackCount} track{r.trackCount === 1 ? '' : 's'}
                      </div>
                      <h2 className="mt-2 truncate text-lg font-semibold">{r.title}</h2>
                      <p className="mt-1 truncate text-sm text-zinc-400">
                        {r.primaryArtistName || 'Artist on tracks'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${badgeClass(
                        r.status
                      )}`}
                    >
                      {nice(r.status)}
                    </span>
                  </div>

                  {String(r.status).startsWith('TAKEDOWN_') && <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[.06] px-3 py-2 text-xs text-amber-100">Takedown progress: {nice(r.status)}.</p>}
                  {showPipeline && !r.hasTakedown && (
                    <div className="mt-5">
                      <div className="mb-1.5 flex justify-between text-[10px] text-zinc-500">
                        <span>Delivery stage</span>
                        <span className="tabular-nums">
                          {pipeIdx + 1}/{PIPELINE.length}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-300 transition-all duration-700"
                          style={{ width: `${((pipeIdx + 1) / PIPELINE.length) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 space-y-1 text-[11px] text-zinc-500">
                    <p className="font-mono tabular-nums">
                      Catalogue No: {r.catalogueNumber || 'Pending'}
                    </p>
                    {(r.presaveUrl || r.smartlinkUrl) && (
                      <p className="inline-flex items-center gap-1.5 text-sky-300">
                        <ExternalLink className="h-3 w-3" />
                        {r.smartlinkUrl ? 'Smartlink available' : 'Pre-save link available'}
                      </p>
                    )}
                  </div>

                  {r.status === 'CORRECTIONS_REQUIRED' && r.correctionReason && (
                    <p className="mt-3 line-clamp-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                      Correction requested: {r.correctionReason}
                    </p>
                  )}

                  {r.status === 'REJECTED' && r.rejectionReason && (
                    <p className="mt-3 line-clamp-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
                      Rejection reason: {r.rejectionReason}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between pt-5 text-xs text-zinc-500">
                    <span className="tabular-nums">
                      {r.releaseDate
                        ? new Date(r.releaseDate).toLocaleDateString()
                        : 'Release date not set'}
                    </span>
                    <span className="font-medium transition group-hover:text-white">
                      Open release →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
