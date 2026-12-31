'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, BarChart3 } from 'lucide-react';
import Loading from '../../../components/Loading';

function lastCompletedWeekStart() {
  const date = new Date();
  const day = date.getUTCDay() || 7;
  const offset = day === 7 ? 6 : day + 6;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

export default function AdminAnalytics() {
  const [data, setData] = useState<any>({ releases: [], recent: [] });
  const [releaseId, setReleaseId] = useState('');
  const [weekStart, setWeekStart] = useState(lastCompletedWeekStart());
  const [spotify, setSpotify] = useState('');
  const [youtube, setYoutube] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error'>('success');

  async function load() {
    const response = await fetch('/api/admin/analytics', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load analytics reporting.');
    setData(result);
    if (!releaseId && result.releases?.length) setReleaseId(result.releases[0].id);
  }
  useEffect(() => { load().catch((error) => { setTone('error'); setMessage(error.message); }).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    const existing = (data.recent || []).find((item: any) => item.releaseId === releaseId && String(item.weekStart).slice(0, 10) === weekStart);
    setSpotify(existing ? String(existing.spotifyStreams) : '');
    setYoutube(existing ? String(existing.youtubeStreams) : '');
  }, [data.recent, releaseId, weekStart]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ releaseId, weekStart, spotifyStreams: Number(spotify), youtubeStreams: Number(youtube) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save weekly report.');
      setTone('success'); setMessage(`Weekly figures ${result.updated ? 'updated' : 'saved'} for ${result.weekStart} – ${result.weekEnd}.`);
      setSpotify(''); setYoutube(''); await load();
    } catch (error) { setTone('error'); setMessage(error instanceof Error ? error.message : 'Could not save report.'); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen px-5 py-8 md:px-10"><div className="mx-auto max-w-5xl">
    <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Admin dashboard</Link>
    <div className="mt-8"><p className="fpp-eyebrow">WEEKLY REPORTING</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Streams Analytics</h1><p className="mt-2 text-sm text-zinc-400">Add weekly Spotify and YouTube figures for live releases. Each release has one report per Monday-starting week. You can correct an existing week without creating a duplicate.</p></div>
    {loading ? <Loading label="Loading live releases…" /> : <>
      <form onSubmit={submit} className="fpp-glass-card mt-7 rounded-2xl p-5 md:p-6"><div className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-sky-300" /><h2 className="font-semibold">Add or correct weekly stream report</h2></div>
        {data.releases.length === 0 ? <p className="mt-4 text-sm text-zinc-500">There are no Live releases available for reporting.</p> : <>
          <label className="mt-5 block text-xs text-zinc-400">Live release<select required value={releaseId} onChange={(e) => setReleaseId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-3 text-sm text-white">{data.releases.map((release: any) => <option key={release.id} value={release.id}>{release.title} · {release.clientName || release.clientEmail}</option>)}</select></label>
          <div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="block text-xs text-zinc-400">Week starting (Monday)<input required type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-3 text-sm text-white" /></label><label className="block text-xs text-zinc-400">Spotify streams<input required type="number" min="0" step="1" value={spotify} onChange={(e) => setSpotify(e.target.value)} placeholder="0" className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-3 text-sm text-white" /></label><label className="block text-xs text-zinc-400">YouTube streams<input required type="number" min="0" step="1" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="0" className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-3 text-sm text-white" /></label></div>
          <p className="mt-3 text-[11px] text-zinc-500">The reporting period covers Monday through Sunday. Only completed weeks can be submitted. Selecting a week that already exists updates that report while preserving its original record.</p>
          <button type="submit" disabled={busy || !releaseId || !spotify.trim() || !youtube.trim()} className="mt-5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black disabled:opacity-50">{busy ? 'Saving report…' : 'Save / update weekly figures'}</button>
        </>}
        {message && <p role="status" className={`mt-4 rounded-xl border p-3 text-sm ${tone === 'success' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' : 'border-rose-400/25 bg-rose-400/10 text-rose-200'}`}>{message}</p>}
      </form>
      <section className="mt-8"><h2 className="text-lg font-semibold">Live release overview</h2><div className="mt-3 space-y-2">{data.releases.map((release: any) => <div key={release.id} className="fpp-glass-card grid gap-2 rounded-xl p-4 sm:grid-cols-[minmax(0,1fr)_repeat(3,auto)] sm:items-center"><div><p className="text-sm font-semibold">{release.title}</p><p className="mt-1 text-xs text-zinc-500">{release.clientName || release.clientEmail}</p></div><p className="text-xs tabular-nums text-zinc-300">Latest Spotify: {release.latestSpotifyStreams == null ? '-' : release.latestSpotifyStreams.toLocaleString()}</p><p className="text-xs tabular-nums text-zinc-300">Latest YouTube: {release.latestYoutubeStreams == null ? '-' : release.latestYoutubeStreams.toLocaleString()}</p><p className="text-xs tabular-nums text-zinc-300">Latest combined: {release.latestTotalStreams == null ? '-' : release.latestTotalStreams.toLocaleString()}</p><p className="text-[11px] text-zinc-500 sm:col-span-4">Reporting period: {release.latestWeekStart ? `${release.latestWeekStart} – ${release.latestWeekEnd}` : '-'} · Last updated: {release.latestUpdatedAt ? new Date(release.latestUpdatedAt).toLocaleString() : '-'}</p></div>)}</div></section>
      <section className="mt-8"><h2 className="text-lg font-semibold">Existing weekly reports</h2>{!data.recent?.length ? <p className="fpp-glass-card mt-3 rounded-xl p-5 text-sm text-zinc-500">No weekly reports have been submitted.</p> : <div className="mt-3 space-y-2">{data.recent.map((item: any) => <div key={item.id} className="fpp-glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"><div><p className="text-sm font-semibold">{item.releaseTitle}</p><p className="mt-1 text-xs text-zinc-500">{item.clientEmail} · {String(item.weekStart).slice(0, 10)} – {String(item.weekEnd).slice(0, 10)}</p></div><div className="text-right text-xs tabular-nums text-zinc-300"><p>Spotify {item.spotifyStreams.toLocaleString()}</p><p className="mt-1">YouTube {item.youtubeStreams.toLocaleString()}</p></div></div>)}</div>}</section>
    </>}
  </div></main>;
}
