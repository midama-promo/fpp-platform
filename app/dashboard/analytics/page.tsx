'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, CalendarDays, Music2, TrendingUp } from 'lucide-react';
import Loading from '../../../components/Loading';

const assetUrl = (id: string) => `/api/assets/download?assetId=${encodeURIComponent(id)}&inline=1`;
const dateLabel = (value: string | null | undefined) => value ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

function GrowthChart({ history }: { history: any[] }) {
  if (!history.length) return <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">Weekly history will appear when reports are available.</div>;
  let cumulative = 0;
  const values = history.map((item) => { cumulative += item.totalStreams; return cumulative; });
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => `${history.length === 1 ? 350 : 24 + index * (652 / (history.length - 1))},${130 - (value / max) * 108}`).join(' ');
  return <div className="rounded-xl border border-white/10 bg-black/20 p-3">
    <svg viewBox="0 0 700 150" role="img" aria-label="Cumulative reported weekly streams growth" className="h-36 w-full overflow-visible">
      {[22, 76, 130].map((y) => <line key={y} x1="20" x2="680" y1={y} y2={y} stroke="currentColor" opacity=".12" strokeDasharray="4 5" />)}
      <polyline points={points} fill="none" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((value, index) => <circle key={history[index].id} cx={history.length === 1 ? 350 : 24 + index * (652 / (history.length - 1))} cy={130 - (value / max) * 108} r="4" fill="#7dd3fc" />)}
    </svg>
    <div className="mt-1 flex justify-between gap-2 text-[10px] text-zinc-500"><span>{dateLabel(history[0].weekStart)}</span><span>{dateLabel(history[history.length - 1].weekStart)}</span></div>
  </div>;
}

export default function StreamsAnalytics() {
  const [releases, setReleases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/analytics', { cache: 'no-store' }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load streams analytics.');
      setReleases(result.releases || []);
    }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load analytics.')).finally(() => setLoading(false));
  }, []);

  return <main className="min-h-screen px-5 py-8 md:px-10"><div className="mx-auto max-w-6xl">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
    <div className="mt-8"><p className="fpp-eyebrow">PERFORMANCE OVERVIEW</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Streams Analytics</h1><p className="mt-2 max-w-2xl text-sm text-zinc-400">Review reported Spotify and YouTube performance for your live releases, including weekly history and growth.</p></div>
    {error && <p className="mt-6 rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-200">{error}</p>}
    {loading ? <Loading label="Loading streams analytics…" /> : releases.length === 0 ? <div className="fpp-glass-card mt-7 rounded-2xl p-8 text-center"><BarChart3 className="mx-auto h-8 w-8 text-zinc-500" /><h2 className="mt-3 font-semibold">No live releases yet</h2><p className="mt-1 text-sm text-zinc-500">Your live releases and their reported streaming figures will appear here.</p></div> : <div className="mt-7 space-y-5">{releases.map((release) => <article key={release.id} className="fpp-glass-card rounded-2xl p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-4"><div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/30">{release.coverAssetId ? <img src={assetUrl(release.coverAssetId)} alt={`${release.title} cover artwork`} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Music2 className="h-7 w-7 text-zinc-600" /></div>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider text-zinc-500"><span>{release.type}</span><span>·</span><span className="text-emerald-300">Live</span></div><h2 className="mt-1 truncate text-xl font-semibold">{release.title}</h2><p className="mt-1 text-sm text-zinc-400">{release.artistName || 'Artist not supplied'}</p></div></div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/10 bg-black/20 p-4"><p className="text-xs text-zinc-500">Spotify streams</p><p className="mt-1 text-2xl font-bold tabular-nums">{release.spotifyStreams == null ? '-' : Number(release.spotifyStreams).toLocaleString()}</p><p className="mt-1 text-[10px] text-zinc-500">Total across reported weeks</p></div><div className="rounded-xl border border-white/10 bg-black/20 p-4"><p className="text-xs text-zinc-500">YouTube streams</p><p className="mt-1 text-2xl font-bold tabular-nums">{release.youtubeStreams == null ? '-' : Number(release.youtubeStreams).toLocaleString()}</p><p className="mt-1 text-[10px] text-zinc-500">Total across reported weeks</p></div><div className="rounded-xl border border-sky-300/20 bg-sky-300/[.06] p-4"><p className="text-xs text-sky-100/70">Combined reported streams</p><p className="mt-1 text-2xl font-bold tabular-nums">{release.totalStreams == null ? '-' : Number(release.totalStreams).toLocaleString()}</p><p className="mt-1 text-[10px] text-sky-100/50">Spotify + YouTube</p></div></div>
      <div className="mt-5 grid gap-2 text-xs text-zinc-400 sm:grid-cols-2"><p className="inline-flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5" /> Latest reporting period: {release.reportingPeriod ? `${dateLabel(release.reportingPeriod.start)} – ${dateLabel(release.reportingPeriod.end)}` : '-'}</p><p className="inline-flex items-center gap-2"><TrendingUp className="h-3.5 w-3.5" /> Last updated: {release.lastUpdated ? new Date(release.lastUpdated).toLocaleString() : '-'}</p></div>
      <div className="mt-5"><h3 className="mb-2 text-sm font-semibold">Streaming growth</h3><GrowthChart history={release.history} /></div>
      {release.history.length > 0 && <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead className="text-zinc-500"><tr><th className="pb-2 font-medium">Reporting week</th><th className="pb-2 text-right font-medium">Spotify</th><th className="pb-2 text-right font-medium">YouTube</th><th className="pb-2 text-right font-medium">Combined</th></tr></thead><tbody>{[...release.history].reverse().map((week: any) => <tr key={week.id} className="border-t border-white/10"><td className="py-2.5 text-zinc-300">{dateLabel(week.weekStart)} – {dateLabel(week.weekEnd)}</td><td className="py-2.5 text-right tabular-nums">{week.spotifyStreams.toLocaleString()}</td><td className="py-2.5 text-right tabular-nums">{week.youtubeStreams.toLocaleString()}</td><td className="py-2.5 text-right font-semibold tabular-nums">{week.totalStreams.toLocaleString()}</td></tr>)}</tbody></table></div>}
    </article>)}</div>}
  </div></main>;
}
