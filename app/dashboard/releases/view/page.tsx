'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Music2,
  Trash2,
  UserPlus,
  X,
  Trash2,
} from 'lucide-react';
import Loading from '../../../../components/Loading';

const input =
  'mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm outline-none focus:border-white/40';

const PIPELINE = ['IN_REVIEW', 'PROCESSING', 'DELIVERED', 'LIVE'];

const nice = (s: string) =>
  s ? s.toLowerCase().replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase()) : '';

const msToClock = (value: number | null | undefined) => {
  if (value == null) return '00:00';
  const totalSec = Math.max(0, Math.floor(Number(value) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const clockToMs = (minStr: string, secStr: string) =>
  Math.max(0, Number(minStr || 0) * 60000 + Number(secStr || 0) * 1000);

const normalizeTracks = (tracks: any[]) =>
  tracks.map((track: any) => ({
    ...track,
    primaryArtistIds: (track.artists || [])
      .filter((a: any) => a.role === 'PRIMARY')
      .map((a: any) => a.id),
    featuredArtistIds: (track.artists || [])
      .filter((a: any) => a.role === 'FEATURED')
      .map((a: any) => a.id),
  }));

const assetUrl = (assetId: string, inline = false) =>
  `/api/assets/download?assetId=${encodeURIComponent(assetId)}${inline ? '&inline=1' : ''}`;

export default function ReleaseView() {
  const [id, setId] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingFile, setUploadingFile] = useState('');
  const [note, setNote] = useState('');
  const [noteTone, setNoteTone] = useState<'info' | 'ok' | 'error'>('info');
  const [rightsAccepted, setRightsAccepted] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [artists, setArtists] = useState<any[]>([]);
  const [showCreateArtist, setShowCreateArtist] = useState(false);
  const [artistName, setArtistName] = useState('');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [appleMusicUrl, setAppleMusicUrl] = useState('');
  const [requestSpotify, setRequestSpotify] = useState(false);
  const [requestApple, setRequestApple] = useState(false);

  const showNote = (text: string, tone: 'info' | 'ok' | 'error' = 'info') => {
    setNote(text);
    setNoteTone(tone);
  };

  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get('id'));
    fetch('/api/artists')
      .then((r) => r.json())
      .then((d) => setArtists(d.artists || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!showCreateArtist) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCreateArtist(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateArtist]);

  async function refreshRelease(targetId: string) {
    const response = await fetch(`/api/releases/${encodeURIComponent(targetId)}`, {
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load release.');
    setRightsAccepted(Boolean(result.release.rightsConfirmedAt));
    setTitle(result.release.title || '');
    setGenre(result.release.genre || '');
    setReleaseDate(
      result.release.releaseDate ? String(result.release.releaseDate).slice(0, 10) : ''
    );
    setLabel(result.release.label || 'Mid-Ama Promo');
    setData({ ...result, tracks: normalizeTracks(result.tracks || []) });
  }

  useEffect(() => {
    if (!id) return;
    refreshRelease(id).catch((error) => showNote(error.message, 'error'));
  }, [id]);

  const release = data?.release;
  const fields = useMemo(
    () => (Array.isArray(release?.correctionFields) ? release.correctionFields : []),
    [release]
  );
  const can = (field: string) =>
    release?.status === 'DRAFT' ||
    (release?.status === 'CORRECTIONS_REQUIRED' && fields.includes(field));

  const coverAsset = useMemo(
    () => (data?.assets || []).find((a: any) => a.kind === 'COVER_ART') || null,
    [data]
  );

  async function copyLink(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showNote('Could not copy link automatically. Please copy it manually.', 'error');
    }
  }

  async function requestTakedown() {
    if (!id || release?.status !== 'LIVE' || busy) return;
    if (!window.confirm('Request a takedown for this Live release? Its status will change to Takedown Requested.')) return;
    const reason = window.prompt('Please explain why you are requesting this takedown (at least 10 characters):');
    if (reason === null) return;
    if (reason.trim().length < 10) { showNote('Please provide a reason of at least 10 characters.', 'error'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/takedowns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ releaseId: id, reason: reason.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not submit takedown request.');
      await refreshRelease(id);
      showNote('Takedown requested. You can follow its progress on this release.', 'ok');
    } catch (error: any) { showNote(error.message || 'Could not submit takedown request.', 'error'); }
    finally { setBusy(false); }
  }

  async function deleteRelease() {
    if (!id || busy || !['DRAFT', 'SUBMITTED'].includes(String(release?.status))) return;
    if (!window.confirm(`Delete this ${String(release.status).toLowerCase()} release? Its tracks and uploaded assets will also be removed. This cannot be undone.`)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/releases/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete release.');
      window.location.assign('/dashboard/releases');
    } catch (error: any) { showNote(error.message || 'Could not delete release.', 'error'); setBusy(false); }
  }

  async function save() {
    if (!id || busy) return;
    setBusy(true);
    setNote('');
    try {
      const payload: any = { rightsConfirmed: rightsAccepted };
      if (can('release.title')) payload.title = title;
      if (can('release.genre')) payload.genre = genre;
      if (can('release.releaseDate')) payload.releaseDate = releaseDate;
      if (can('release.label')) payload.label = label;
      payload.tracks = data.tracks.map((track: any) => ({
        id: track.id,
        primaryArtistIds: track.primaryArtistIds || [],
        featuredArtistIds: track.featuredArtistIds || [],
        ...(can('track.title') ? { title: track.title } : {}),
        ...(can('track.isrc') ? { isrc: track.isrc } : {}),
        ...(can('track.iswc') ? { iswc: track.iswc } : {}),
        ...(can('track.tiktokStartMs') ? { tiktokStartMs: track.tiktokStartMs ?? null } : {}),
        ...(can('track.workType') ? { workType: track.workType } : {}),
        ...(can('track.explicit') ? { explicit: track.explicit } : {}),
        ...(can('track.lyrics') ? { lyrics: track.lyrics } : {}),
        ...(can('track.credits')
          ? {
              credits: (track.credits || []).filter(
                (credit: any) => credit.firstName?.trim() && credit.lastName?.trim()
              ),
            }
          : {}),
      }));
      const response = await fetch(`/api/releases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save changes.');
      await refreshRelease(id);
      showNote('Your changes have been saved.', 'ok');
    } catch (error: any) {
      showNote(error.message || 'Could not save changes.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function createArtist() {
    if (!artistName.trim()) {
      showNote('Enter the artist name first.', 'error');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const services = [
        ...(requestSpotify && !spotifyUrl.trim() ? ['SPOTIFY'] : []),
        ...(requestApple && !appleMusicUrl.trim() ? ['APPLE_MUSIC'] : []),
      ];
      const response = await fetch('/api/artists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: artistName.trim(),
          spotifyUrl: spotifyUrl.trim(),
          appleMusicUrl: appleMusicUrl.trim(),
          profileRequest: services.length > 0,
          profileRequestServices: services,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save artist profile.');
      const refreshed = await fetch('/api/artists');
      const list = await refreshed.json();
      setArtists(list.artists || []);
      setArtistName('');
      setSpotifyUrl('');
      setAppleMusicUrl('');
      setRequestSpotify(false);
      setRequestApple(false);
      setShowCreateArtist(false);
      showNote(
        'Artist profile saved. Select it from any primary or featured artist dropdown.',
        'ok'
      );
    } catch (error: any) {
      showNote(error.message || 'Could not save artist profile.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function uploadAsset(
    trackId: string | null,
    file: File,
    kind: 'COVER_ART' | 'AUDIO' | 'INSTRUMENTAL'
  ) {
    if (!id || busy) return;
    setBusy(true);
    setNote('');
    setUploadingFile(file.name);
    setUploadProgress(0);
    try {
      if (
        (kind === 'AUDIO' || kind === 'INSTRUMENTAL') &&
        !file.name.toLowerCase().endsWith('.mp3')
      ) {
        throw new Error('Audio uploads must be MP3 files.');
      }
      if (kind === 'COVER_ART') {
        const url = URL.createObjectURL(file);
        const dimensions = await new Promise<{ width: number; height: number }>(
          (resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              URL.revokeObjectURL(url);
              resolve({ width: img.width, height: img.height });
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              reject(new Error('Could not read cover artwork.'));
            };
            img.src = url;
          }
        );
        if (dimensions.width < 1500 || dimensions.height < 1500) {
          throw new Error('Cover artwork must be at least 1500 × 1500 pixels.');
        }
      }
      const mimeType = kind === 'COVER_ART' ? file.type || 'image/jpeg' : 'audio/mpeg';
      const initResponse = await fetch('/api/assets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          releaseId: id,
          ...(trackId ? { trackId } : {}),
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
          kind,
        }),
      });
      const init = await initResponse.json();
      if (!initResponse.ok) throw new Error(init.error || 'Could not prepare upload.');
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', init.uploadUrl);
        xhr.timeout = 15 * 60 * 1000;
        Object.entries(init.headers || {}).forEach(([key, value]) => {
          xhr.setRequestHeader(key, String(value));
        });
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setUploadProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Storage rejected the file (HTTP ${xhr.status}). Please retry.`));
        };
        xhr.onerror = () => reject(new Error(
          'The browser could not reach Cloudflare storage. Check your connection and confirm the R2 CORS policy includes https://fpp.midamapromo.co.za with PUT and Content-Type allowed.'
        ));
        xhr.onabort = () => reject(new Error('The upload was cancelled before it finished.'));
        xhr.ontimeout = () => reject(new Error('The upload timed out. Check your connection and retry; your draft and track details are still saved.'));
        xhr.send(file);
      });
      const completeResponse = await fetch('/api/assets/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          releaseId: id,
          ...(trackId ? { trackId } : {}),
          objectKey: init.objectKey,
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
          kind,
        }),
      });
      const complete = await completeResponse.json();
      if (!completeResponse.ok)
        throw new Error(complete.error || 'Could not register uploaded file.');
      await refreshRelease(id);
      showNote('File uploaded successfully.', 'ok');
    } catch (error: any) {
      showNote(error.message || 'File upload failed.', 'error');
    } finally {
      setBusy(false);
      setUploadingFile('');
      setUploadProgress(0);
    }
  }

  async function removeAsset(assetId: string, label: string) {
    if (!id || busy) return;
    if (!window.confirm(`Remove ${label}? This cannot be undone.`)) return;
    setBusy(true);
    setNote('');
    try {
      const response = await fetch(`/api/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not remove this file.');
      await refreshRelease(id);
      showNote(`${label} removed.`, 'ok');
    } catch (error: any) {
      showNote(error.message || 'Could not remove this file.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!id || busy) return;
    if (!rightsAccepted) {
      showNote(
        'Please confirm that you own or have permission to distribute this release.',
        'error'
      );
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const saved = await fetch(`/api/releases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rightsConfirmed: true }),
      });
      const savedData = await saved.json();
      if (!saved.ok) throw new Error(savedData.error || 'Could not save rights confirmation.');
      const response = await fetch('/api/releases/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ releaseId: id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not submit release.');
      await refreshRelease(id);
      showNote('Submitted for review.', 'ok');
    } catch (error: any) {
      showNote(error.message || 'Could not submit release.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <Loading label={noteTone === 'error' && note ? note : 'Loading release details…'} />
    );
  }

  const r = data.release;
  const pipeIndex = PIPELINE.indexOf(r.status);
  const showPipeline = pipeIndex >= 0 || r.status === 'SUBMITTED';
  const activeStepIndex = r.status === 'SUBMITTED' ? 0 : pipeIndex;

  return (
    <main className="relative isolate min-h-screen overflow-hidden p-6 lg:p-10">
      {coverAsset && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden"><img src={assetUrl(coverAsset.id, true)} alt="" className="h-full w-full scale-110 object-cover opacity-35 blur-3xl" /><div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/90 to-black" /></div>}
      <div className="relative z-10 mx-auto max-w-5xl">
        <Link
          href="/dashboard/releases"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          My releases
        </Link>

        {/* Release header with authenticated cover artwork preview */}
        <section className="fpp-glass-card mt-6 rounded-3xl p-6 animate-fade-up">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-black/30">
              {coverAsset ? (
                <img
                  src={assetUrl(coverAsset.id, true)}
                  alt={`${r.title} cover artwork`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-zinc-500">
                  <Music2 className="h-8 w-8" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-mono uppercase tracking-[0.18em]">
                  {r.catalogueNumber || 'CAT PENDING'}
                </span>
                <span>·</span>
                <span>{r.type}</span>
                <span>·</span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {nice(r.status)}
                </span>
              </div>
              <h1 className="mt-2 truncate text-3xl font-bold tracking-tight">{r.title}</h1>
              <p className="mt-1 text-sm text-zinc-400">
                {r.primaryArtistName || 'Artists assigned per track'} · {data.tracks.length}{' '}
                track{data.tracks.length === 1 ? '' : 's'}
              </p>
              {coverAsset && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={assetUrl(coverAsset.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download artwork
                  </a>
                </div>
              )}
            </div>
          </div>

          {String(r.status).startsWith('TAKEDOWN_') && <p className="mt-5 rounded-xl border border-amber-300/25 bg-amber-300/[.07] p-3 text-sm text-amber-100">Takedown progress: {nice(r.status)}. Your release remains in your catalogue and its historical earnings are retained.</p>}
          {r.status === 'TAKEDOWN_REJECTED' && <div className="mt-4 rounded-xl border border-rose-400/25 bg-rose-400/10 p-4 text-sm text-rose-100"><p className="font-semibold">Takedown request rejected</p><p className="mt-1 whitespace-pre-wrap">{data.takedown?.adminNote || 'The takedown request was rejected.'}</p></div>}
          <div className="mt-5 flex flex-wrap gap-2">
            {r.status === 'LIVE' && <button type="button" onClick={requestTakedown} disabled={busy} className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-2 text-xs font-semibold text-amber-100 disabled:opacity-50">Request Takedown</button>}
            {['DRAFT', 'SUBMITTED'].includes(String(r.status)) && <button type="button" onClick={deleteRelease} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-400/10 px-4 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/> Delete Release</button>}
          </div>
          {showPipeline && !String(r.status).startsWith('TAKEDOWN_') && (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PIPELINE.map((stage, i) => {
                const done = i <= activeStepIndex;
                return (
                  <div
                    key={stage}
                    className={`fpp-status-step rounded-xl px-3 py-2.5 text-center text-xs font-semibold transition ${
                      done
                        ? 'border-sky-300/40 bg-sky-400/15 text-white'
                        : 'text-zinc-500'
                    }`}
                  >
                    <span className="mr-1.5 font-mono text-[10px] opacity-70">0{i + 1}</span>
                    {nice(stage)}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {r.status === 'CORRECTIONS_REQUIRED' && r.correctionReason && (
          <section className="mt-5 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-5 text-amber-100 backdrop-blur-xl animate-fade-up">
            <h2 className="font-semibold text-amber-200">Corrections requested</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm">{r.correctionReason}</p>
            <p className="mt-3 text-xs text-amber-200/80">
              Only the fields selected by the review team can be updated below.
            </p>
          </section>
        )}

        {r.status === 'REJECTED' && (
          <section className="mt-5 rounded-2xl border border-rose-400/35 bg-rose-400/10 p-5 text-rose-100 backdrop-blur-xl animate-fade-up">
            <h2 className="font-semibold text-rose-200">Release rejected</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm">
              {r.rejectionReason ||
                'This release was rejected by the review team. Contact Mid-Ama Promo support for more details.'}
            </p>
          </section>
        )}

        {/* Release metadata */}
        <section className="fpp-glass-card mt-6 rounded-2xl p-6">
          <h2 className="text-lg font-semibold">Release information</h2>
          {can('release.title') && (
            <label className="mt-4 block text-sm">
              Release title
              <input
                className={input}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
          )}
          <div className="mt-4 grid gap-3 text-sm text-zinc-300 sm:grid-cols-2">
            {can('release.genre') ? (
              <label>
                Genre
                <input
                  className={input}
                  value={genre}
                  onChange={(event) => setGenre(event.target.value)}
                />
              </label>
            ) : (
              <p>
                <span className="text-zinc-500">Genre:</span> {r.genre || 'Not supplied'}
              </p>
            )}
            <p className="self-center">
              <span className="text-zinc-500">Language:</span>{' '}
              {r.lyricsLanguage || 'Not supplied'}
            </p>
            {can('release.releaseDate') ? (
              <label>
                Release date
                <input
                  type="date"
                  className={input}
                  value={releaseDate}
                  onChange={(event) => setReleaseDate(event.target.value)}
                />
              </label>
            ) : (
              <p>
                <span className="text-zinc-500">Release date:</span>{' '}
                <span className="tabular-nums">
                  {r.releaseDate ? String(r.releaseDate).slice(0, 10) : 'Not supplied'}
                </span>
              </p>
            )}
            {can('release.label') ? (
              <label>
                Label
                <input
                  className={input}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
            ) : (
              <p>
                <span className="text-zinc-500">Label:</span> {r.label || 'Mid-Ama Promo'}
              </p>
            )}
            <p>
              <span className="text-zinc-500">UPC:</span>{' '}
              <span className="font-mono tabular-nums">
                {r.upc || 'To be assigned by distributor'}
              </span>
            </p>
            <p>
              <span className="text-zinc-500">Streams:</span>{' '}
              <span className="tabular-nums">{Number(r.streamCount || 0).toLocaleString()}</span>
            </p>
            <p>
              <span className="text-zinc-500">Recorded royalties:</span>{' '}
              <span className="font-semibold tabular-nums">
                ${Number(r.royaltyCount || 0).toFixed(2)}
              </span>
            </p>
            <p className="text-xs text-zinc-500">
              Earnings reflect the reported performance of this release.
            </p>
          </div>

          {(r.presaveUrl || r.smartlinkUrl) && (
            <div className="mt-5 flex flex-wrap gap-3 border-t border-white/10 pt-5">
              {r.presaveUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={r.presaveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-400/10 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-400/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open pre-save link
                  </a>
                  <button
                    type="button"
                    onClick={() => copyLink('presave', r.presaveUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs hover:bg-white/10"
                  >
                    {copiedKey === 'presave' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy pre-save URL
                      </>
                    )}
                  </button>
                </div>
              )}
              {r.smartlinkUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={r.smartlinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-400/10 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open smartlink
                  </a>
                  <button
                    type="button"
                    onClick={() => copyLink('smartlink', r.smartlinkUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs hover:bg-white/10"
                  >
                    {copiedKey === 'smartlink' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy smartlink URL
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Tracks section with ONE shared Create Artist Profile action */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Tracks ({data.tracks.length})</h2>
          {r.status === 'DRAFT' && (
            <button
              type="button"
              onClick={() => setShowCreateArtist(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold backdrop-blur-xl hover:bg-white/15"
            >
              <UserPlus className="h-4 w-4" />
              Create artist profile
            </button>
          )}
        </div>

        <div className="mt-4 space-y-4">
          {data.tracks.map((track: any) => {
            const [tMin = '00', tSec = '00'] = msToClock(track.tiktokStartMs).split(':');
            return (
              <section key={track.id} className="fpp-glass-card rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Track {track.trackNumber}: {track.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Artists:{' '}
                      {(track.artists || [])
                        .map((artist: any) => `${artist.name} (${artist.role.toLowerCase()})`)
                        .join(', ') ||
                        r.primaryArtistName ||
                        'Not supplied'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {track.audioAssetId && (
                      <a
                        href={assetUrl(track.audioAssetId)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
                      >
                        <Download className="h-3.5 w-3.5" />
                        MP3
                      </a>
                    )}
                    {track.instrumentalAssetId && (
                      <a
                        href={assetUrl(track.instrumentalAssetId)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Instrumental
                      </a>
                    )}
                  </div>
                </div>

                {/* Inline authenticated audio previews */}
                {(track.audioAssetId || track.instrumentalAssetId) && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {track.audioAssetId && (
                      <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                        <p className="mb-2 text-[11px] font-medium text-zinc-400">
                          Track audio preview
                        </p>
                        <audio
                          controls
                          preload="none"
                          className="w-full"
                          src={assetUrl(track.audioAssetId, true)}
                        />
                      </div>
                    )}
                    {track.instrumentalAssetId && (
                      <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                        <p className="mb-2 text-[11px] font-medium text-zinc-400">
                          Instrumental preview
                        </p>
                        <audio
                          controls
                          preload="none"
                          className="w-full"
                          src={assetUrl(track.instrumentalAssetId, true)}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {can('track.workType') ? (
                    <label className="block text-sm">
                      Work type
                      <select
                        className={input}
                        value={track.workType || 'ORIGINAL'}
                        onChange={(event) =>
                          setData({
                            ...data,
                            tracks: data.tracks.map((item: any) =>
                              item.id === track.id
                                ? { ...item, workType: event.target.value }
                                : item
                            ),
                          })
                        }
                      >
                        <option value="ORIGINAL">Original</option>
                        <option value="COVER">Cover</option>
                        <option value="AI_ASSISTED">AI-assisted</option>
                        <option value="FULLY_AI_GENERATED">Fully AI-generated</option>
                      </select>
                    </label>
                  ) : (
                    <p className="text-sm text-zinc-400">Work type: {nice(track.workType)}</p>
                  )}

                  {can('track.explicit') ? (
                    <label className="mt-1 flex items-center gap-2.5 self-end rounded-xl border border-white/10 bg-black/20 px-3.5 py-2.5 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(track.explicit)}
                        onChange={(event) =>
                          setData({
                            ...data,
                            tracks: data.tracks.map((item: any) =>
                              item.id === track.id
                                ? { ...item, explicit: event.target.checked }
                                : item
                            ),
                          })
                        }
                      />
                      Explicit content
                    </label>
                  ) : (
                    <p className="text-sm text-zinc-400">
                      Explicit: {track.explicit ? 'Yes' : 'No'}
                    </p>
                  )}
                </div>

                {can('track.title') && (
                  <label className="mt-4 block text-sm">
                    Track title
                    <input
                      className={input}
                      value={track.title || ''}
                      onChange={(event) =>
                        setData({
                          ...data,
                          tracks: data.tracks.map((item: any) =>
                            item.id === track.id ? { ...item, title: event.target.value } : item
                          ),
                        })
                      }
                    />
                  </label>
                )}

                {r.status === 'DRAFT' && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="text-sm">
                      <span>Primary artists</span>
                      <select
                        className={input}
                        value=""
                        onChange={(e) => {
                          const artistId = e.target.value;
                          if (artistId) {
                            setData({
                              ...data,
                              tracks: data.tracks.map((x: any) =>
                                x.id === track.id
                                  ? {
                                      ...x,
                                      primaryArtistIds: [
                                        ...(x.primaryArtistIds || []),
                                        artistId,
                                      ],
                                    }
                                  : x
                              ),
                            });
                          }
                        }}
                      >
                        <option value="">+ Add primary artist</option>
                        {artists
                          .filter(
                            (a) =>
                              !(track.primaryArtistIds || []).includes(a.id) &&
                              !(track.featuredArtistIds || []).includes(a.id)
                          )
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(track.primaryArtistIds || []).map((artistId: string) => (
                          <button
                            type="button"
                            key={artistId}
                            onClick={() =>
                              setData({
                                ...data,
                                tracks: data.tracks.map((x: any) =>
                                  x.id === track.id
                                    ? {
                                        ...x,
                                        primaryArtistIds: x.primaryArtistIds.filter(
                                          (v: string) => v !== artistId
                                        ),
                                      }
                                    : x
                                ),
                              })
                            }
                            className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs hover:bg-white/10"
                          >
                            {artists.find((a) => a.id === artistId)?.name || 'Artist'} ×
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="text-sm">
                      <span>Featured artists</span>
                      <select
                        className={input}
                        value=""
                        onChange={(e) => {
                          const artistId = e.target.value;
                          if (artistId) {
                            setData({
                              ...data,
                              tracks: data.tracks.map((x: any) =>
                                x.id === track.id
                                  ? {
                                      ...x,
                                      featuredArtistIds: [
                                        ...(x.featuredArtistIds || []),
                                        artistId,
                                      ],
                                    }
                                  : x
                              ),
                            });
                          }
                        }}
                      >
                        <option value="">+ Add featured artist</option>
                        {artists
                          .filter(
                            (a) =>
                              !(track.primaryArtistIds || []).includes(a.id) &&
                              !(track.featuredArtistIds || []).includes(a.id)
                          )
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(track.featuredArtistIds || []).map((artistId: string) => (
                          <button
                            type="button"
                            key={artistId}
                            onClick={() =>
                              setData({
                                ...data,
                                tracks: data.tracks.map((x: any) =>
                                  x.id === track.id
                                    ? {
                                        ...x,
                                        featuredArtistIds: x.featuredArtistIds.filter(
                                          (v: string) => v !== artistId
                                        ),
                                      }
                                    : x
                                ),
                              })
                            }
                            className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs hover:bg-white/10"
                          >
                            {artists.find((a) => a.id === artistId)?.name || 'Artist'} ×
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {(['isrc', 'iswc'] as const).map((key) =>
                    can(`track.${key}`) ? (
                      <label key={key} className="text-sm">
                        {key.toUpperCase()}
                        <input
                          className={`${input} font-mono`}
                          value={track[key] || ''}
                          onChange={(event) =>
                            setData({
                              ...data,
                              tracks: data.tracks.map((item: any) =>
                                item.id === track.id
                                  ? { ...item, [key]: event.target.value }
                                  : item
                              ),
                            })
                          }
                        />
                      </label>
                    ) : (
                      <p key={key} className="text-sm text-zinc-400">
                        {key.toUpperCase()}:{' '}
                        <span className="font-mono">{track[key] || 'Not supplied'}</span>
                      </p>
                    )
                  )}
                </div>

                {can('track.tiktokStartMs') ? (
                  <div className="mt-4 text-sm">
                    <span>TikTok start time (MM:SS)</span>
                    <div className="mt-1 grid max-w-xs grid-cols-2 gap-2">
                      <select
                        aria-label="TikTok start minutes"
                        className={input}
                        value={tMin}
                        onChange={(e) =>
                          setData({
                            ...data,
                            tracks: data.tracks.map((item: any) =>
                              item.id === track.id
                                ? { ...item, tiktokStartMs: clockToMs(e.target.value, tSec) }
                                : item
                            ),
                          })
                        }
                      >
                        {Array.from({ length: 60 }, (_, n) => String(n).padStart(2, '0')).map(
                          (v) => (
                            <option key={v} value={v}>
                              {v} min
                            </option>
                          )
                        )}
                      </select>
                      <select
                        aria-label="TikTok start seconds"
                        className={input}
                        value={tSec}
                        onChange={(e) =>
                          setData({
                            ...data,
                            tracks: data.tracks.map((item: any) =>
                              item.id === track.id
                                ? { ...item, tiktokStartMs: clockToMs(tMin, e.target.value) }
                                : item
                            ),
                          })
                        }
                      >
                        {Array.from({ length: 60 }, (_, n) => String(n).padStart(2, '0')).map(
                          (v) => (
                            <option key={v} value={v}>
                              {v} sec
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-zinc-500 font-mono">
                    TikTok start time:{' '}
                    {track.tiktokStartMs == null ? 'Not set' : msToClock(track.tiktokStartMs)}
                  </p>
                )}

                {track.instrumental ? (
                  <p className="mt-4 text-sm text-zinc-500">
                    Instrumental track — lyrics and lyricist credit are not applicable.
                  </p>
                ) : can('track.lyrics') ? (
                  <label className="mt-4 block text-sm">
                    Lyrics
                    <textarea
                      rows={4}
                      className={input}
                      value={track.lyrics || ''}
                      onChange={(event) =>
                        setData({
                          ...data,
                          tracks: data.tracks.map((item: any) =>
                            item.id === track.id
                              ? { ...item, lyrics: event.target.value }
                              : item
                          ),
                        })
                      }
                    />
                  </label>
                ) : (
                  <p className="mt-4 whitespace-pre-wrap text-sm text-zinc-400">
                    {track.lyrics || 'No lyrics supplied.'}
                  </p>
                )}

                {can('track.credits') ? (
                  <div className="mt-5">
                    <h4 className="mb-3 text-sm font-semibold">
                      Track credits · real legal names
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          'COMPOSER',
                          'PRODUCER',
                          ...(!track.instrumental ? ['LYRICIST'] : []),
                          'PERFORMER',
                        ] as string[]
                      ).map((role) => (
                        <div
                          key={role}
                          className="rounded-xl border border-white/10 bg-black/20 p-3"
                        >
                          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                            <span>{role.charAt(0) + role.slice(1).toLowerCase()}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setData({
                                  ...data,
                                  tracks: data.tracks.map((item: any) =>
                                    item.id === track.id
                                      ? {
                                          ...item,
                                          credits: [
                                            ...(item.credits || []),
                                            {
                                              firstName: '',
                                              lastName: '',
                                              role,
                                              instrument: '',
                                            },
                                          ],
                                        }
                                      : item
                                  ),
                                })
                              }
                              className="rounded-lg border border-white/15 px-2 py-1 hover:bg-white/10"
                            >
                              + Add
                            </button>
                          </div>
                          {(track.credits || []).map((credit: any, ci: number) =>
                            credit.role === role ? (
                              <div
                                key={credit.id || `${role}-${ci}`}
                                className="mb-2 grid grid-cols-2 gap-2"
                              >
                                <input
                                  className={input}
                                  placeholder="Legal first name"
                                  value={credit.firstName || ''}
                                  onChange={(e) =>
                                    setData({
                                      ...data,
                                      tracks: data.tracks.map((item: any) =>
                                        item.id === track.id
                                          ? {
                                              ...item,
                                              credits: item.credits.map(
                                                (c: any, n: number) =>
                                                  n === ci
                                                    ? { ...c, firstName: e.target.value }
                                                    : c
                                              ),
                                            }
                                          : item
                                      ),
                                    })
                                  }
                                />
                                <div className="flex gap-1">
                                  <input
                                    className={input}
                                    placeholder="Surname"
                                    value={credit.lastName || ''}
                                    onChange={(e) =>
                                      setData({
                                        ...data,
                                        tracks: data.tracks.map((item: any) =>
                                          item.id === track.id
                                            ? {
                                                ...item,
                                                credits: item.credits.map(
                                                  (c: any, n: number) =>
                                                    n === ci
                                                      ? { ...c, lastName: e.target.value }
                                                      : c
                                                ),
                                              }
                                            : item
                                        ),
                                      })
                                    }
                                  />
                                  <button
                                    type="button"
                                    aria-label="Remove credit"
                                    onClick={() =>
                                      setData({
                                        ...data,
                                        tracks: data.tracks.map((item: any) =>
                                          item.id === track.id
                                            ? {
                                                ...item,
                                                credits: item.credits.filter(
                                                  (_: any, n: number) => n !== ci
                                                ),
                                              }
                                            : item
                                        ),
                                      })
                                    }
                                    className="px-2 text-rose-300 hover:text-rose-200"
                                  >
                                    ×
                                  </button>
                                </div>
                                {role === 'PERFORMER' && (
                                  <select
                                    className={`${input} col-span-2`}
                                    value={credit.instrument || ''}
                                    onChange={(e) =>
                                      setData({
                                        ...data,
                                        tracks: data.tracks.map((item: any) =>
                                          item.id === track.id
                                            ? {
                                                ...item,
                                                credits: item.credits.map(
                                                  (c: any, n: number) =>
                                                    n === ci
                                                      ? { ...c, instrument: e.target.value }
                                                      : c
                                                ),
                                              }
                                            : item
                                        ),
                                      })
                                    }
                                  >
                                    <option value="">Choose performer role / instrument</option>
                                    {[
                                      'Vocals',
                                      'Backing vocals',
                                      'Drums',
                                      'Percussion',
                                      'Bass guitar',
                                      'Electric guitar',
                                      'Acoustic guitar',
                                      'Lead guitar',
                                      'Piano',
                                      'Keyboard',
                                      'Synthesizer',
                                      'Strings',
                                      'Violin',
                                      'Cello',
                                      'Brass',
                                      'Saxophone',
                                      'Trumpet',
                                      'Flute',
                                      'Other',
                                    ].map((v) => (
                                      <option key={v}>{v}</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            ) : null
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-1 text-sm text-zinc-400">
                    {(track.credits || []).map((credit: any) => (
                      <p key={credit.id}>
                        {credit.firstName} {credit.lastName} — {nice(credit.role)}
                        {credit.instrument ? ` (${credit.instrument})` : ''}
                      </p>
                    ))}
                  </div>
                )}

                <p className="mt-4 text-xs text-zinc-500">
                  Audio: {track.audioAssetId ? 'Uploaded' : 'Missing'} · Instrumental:{' '}
                  {track.instrumentalAssetId ? 'Uploaded' : 'Not supplied'}
                </p>
              </section>
            );
          })}
        </div>

        {/* Save / submit bar */}
        {(r.status === 'DRAFT' || r.status === 'CORRECTIONS_REQUIRED') && (
          <section className="fpp-glass-card mt-6 rounded-2xl p-5">
            <label className="flex items-start gap-2.5 text-sm text-zinc-300">
              <input
                type="checkbox"
                className="mt-1"
                checked={rightsAccepted}
                onChange={(e) => setRightsAccepted(e.target.checked)}
              />
              <span>
                I confirm that I own or have permission to distribute this release and all
                submitted recordings and compositions.
              </span>
            </label>
            <div className="mt-4 flex flex-wrap gap-3">
              {(r.status === 'DRAFT' || fields.length > 0) && (
                <button
                  disabled={busy}
                  onClick={save}
                  className="rounded-xl border border-white/20 px-5 py-2.5 text-sm font-medium hover:bg-white/10 disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Save permitted changes'}
                </button>
              )}
              <button
                disabled={busy}
                onClick={submit}
                className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
              >
                Submit for review
              </button>
            </div>
          </section>
        )}

        {note && (
          <p
            role="status"
            className={`mt-4 rounded-xl border p-4 text-sm ${
              noteTone === 'ok'
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                : noteTone === 'error'
                ? 'border-rose-400/30 bg-rose-400/10 text-rose-200'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
            }`}
          >
            {note}
          </p>
        )}

        {/* Uploaded files & secure downloads */}
        <section className="fpp-glass-card mt-7 rounded-2xl p-6">
          <h2 className="text-lg font-semibold">Uploaded files</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Downloads use short-lived authenticated links scoped to your account.
          </p>
          {(data.assets || []).length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">No files uploaded yet.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.assets.map((asset: any) => (
                <div
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <span className="mr-2 rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      {nice(asset.kind)}
                    </span>
                    <span className="truncate text-zinc-200">{asset.fileName}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={assetUrl(asset.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                    {r.status === 'DRAFT' && asset.kind === 'COVER_ART' && (
                      <button
                        type="button"
                        onClick={() => removeAsset(asset.id, nice(asset.kind).toLowerCase())}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-400/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {r.status === 'DRAFT' && (
            <div className="mt-5 space-y-4 border-t border-white/10 pt-5">
              {uploadingFile && (
                <div className="rounded-2xl border border-sky-300/20 bg-sky-300/[0.06] p-4" role="status" aria-live="polite">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium">Uploading {uploadingFile}</span>
                    <span className="shrink-0 font-mono tabular-nums text-sky-200">{uploadProgress}%</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-300 to-cyan-200 transition-[width] duration-200" style={{ width: `${uploadProgress}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">Keep this page open until the upload is complete.</p>
                </div>
              )}
              <div className="grid gap-4">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">Cover artwork</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        JPG, PNG or WebP · minimum 1500 × 1500 pixels · maximum 20 MB
                      </p>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      coverAsset
                        ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
                        : 'border-amber-300/25 bg-amber-300/10 text-amber-200'
                    }`}>
                      {coverAsset ? 'Uploaded' : 'Required · missing'}
                    </span>
                  </div>
                  <label className="mt-3 block text-xs text-zinc-300">
                    {coverAsset ? 'Replace cover artwork' : 'Choose cover artwork'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="mt-2 block w-full text-xs"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) uploadAsset(null, file, 'COVER_ART');
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
                {data.tracks.map((track: any) => (
                  <div
                    key={track.id}
                    className="rounded-2xl border border-white/10 bg-black/20 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        Track {track.trackNumber}: {track.title}
                      </p>
                      <span className="text-[11px] text-zinc-500">
                        {track.audioAssetId ? 'Main audio uploaded' : 'Main audio required'}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <div className="rounded-xl border border-sky-300/25 bg-sky-300/[.06] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-sky-100">Main audio · MP3</p>
                            <p className="mt-1 text-[11px] text-zinc-400">Required primary track recording</p>
                          </div>
                          <span className="rounded-full border border-sky-300/25 px-2 py-1 text-[10px] font-semibold text-sky-200">MAIN FILE</span>
                        </div>
                        <p className="mt-3 truncate text-xs text-zinc-300">{(data.assets || []).find((a: any) => a.id === track.audioAssetId)?.fileName || 'No main MP3 uploaded'}</p>
                        <label className="mt-3 block text-xs text-zinc-300">{track.audioAssetId ? 'Replace main MP3' : 'Choose main MP3'}
                          <input type="file" accept=".mp3,audio/mpeg" className="mt-2 block w-full" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadAsset(track.id, file, 'AUDIO'); event.currentTarget.value = ''; }} />
                        </label>
                        {track.audioAssetId && <button type="button" onClick={() => removeAsset(track.audioAssetId, 'main audio')} disabled={busy} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-400/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Remove main audio</button>}
                      </div>
                      <div className="rounded-xl border border-violet-300/25 bg-violet-300/[.06] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-violet-100">Instrumental · MP3</p>
                            <p className="mt-1 text-[11px] text-zinc-400">Optional instrumental version</p>
                          </div>
                          <span className="rounded-full border border-violet-300/25 px-2 py-1 text-[10px] font-semibold text-violet-200">OPTIONAL FILE</span>
                        </div>
                        <p className="mt-3 truncate text-xs text-zinc-300">{(data.assets || []).find((a: any) => a.id === track.instrumentalAssetId)?.fileName || 'No instrumental uploaded'}</p>
                        <label className="mt-3 block text-xs text-zinc-300">{track.instrumentalAssetId ? 'Replace instrumental MP3' : 'Choose instrumental MP3'}
                          <input type="file" accept=".mp3,audio/mpeg" className="mt-2 block w-full" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadAsset(track.id, file, 'INSTRUMENTAL'); event.currentTarget.value = ''; }} />
                        </label>
                        {track.instrumentalAssetId && <button type="button" onClick={() => removeAsset(track.instrumentalAssetId, 'instrumental')} disabled={busy} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-400/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Remove instrumental</button>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Shared Create Artist Profile modal */}
        {showCreateArtist && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-artist-heading"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="fpp-glass-card w-full max-w-lg rounded-3xl p-6 animate-fade-up">
              <div className="mb-4 flex items-center justify-between">
                <h3 id="create-artist-heading" className="text-lg font-semibold">
                  Create artist profile
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateArtist(false)}
                  aria-label="Close"
                  className="rounded-xl border border-white/15 p-2 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3">
                <label className="block text-sm">
                  Artist / group name
                  <input
                    className={input}
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="Artist or group name"
                  />
                </label>
                <label className="block text-sm">
                  Spotify artist URL (optional)
                  <input
                    className={input}
                    value={spotifyUrl}
                    onChange={(e) => setSpotifyUrl(e.target.value)}
                    placeholder="https://open.spotify.com/artist/..."
                  />
                </label>
                <label className="block text-sm">
                  Apple Music artist URL (optional)
                  <input
                    className={input}
                    value={appleMusicUrl}
                    onChange={(e) => setAppleMusicUrl(e.target.value)}
                    placeholder="https://music.apple.com/artist/..."
                  />
                </label>
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <p className="text-xs text-zinc-400">
                  If a profile link is missing, request a new profile separately:
                </p>
                {!spotifyUrl.trim() && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={requestSpotify}
                      onChange={(e) => setRequestSpotify(e.target.checked)}
                    />
                    Request a new Spotify artist profile
                  </label>
                )}
                {!appleMusicUrl.trim() && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={requestApple}
                      onChange={(e) => setRequestApple(e.target.checked)}
                    />
                    Request a new Apple Music artist profile
                  </label>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={createArtist}
                className="mt-5 w-full rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save artist profile'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
