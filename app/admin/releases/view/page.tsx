'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, Upload, Trash2 } from 'lucide-react';
import Loading from '../../../../components/Loading';
import { genres, languages } from '../../../../lib/metadata';

const STATUSES = [
  'IN_REVIEW',
  'CORRECTIONS_REQUIRED',
  'PROCESSING',
  'DELIVERED',
  'LIVE',
  'TAKEDOWN_REQUESTED',
  'COMPLETED',
  'REJECTED',
];

const PIPELINE = ['IN_REVIEW', 'PROCESSING', 'DELIVERED', 'LIVE'];

const CORRECTION_FIELD_OPTIONS: Array<[string, string]> = [
  ['release.title', 'Release title'],
  ['release.genre', 'Genre'],
  ['release.releaseDate', 'Release date'],
  ['release.label', 'Label'],
  ['track.title', 'Track titles'],
  ['track.isrc', 'Track ISRC'],
  ['track.iswc', 'Track ISWC'],
  ['track.workType', 'Track work type'],
  ['track.explicit', 'Explicit flag'],
  ['track.tiktokStartMs', 'TikTok start time'],
  ['track.lyrics', 'Lyrics'],
  ['track.credits', 'Track credits'],
];

const msToClock = (value: number | null | undefined) => {
  if (value == null) return '00:00';
  const totalSec = Math.max(0, Math.floor(Number(value) / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

const clockToMs = (minStr: string, secStr: string) =>
  Math.max(0, Number(minStr || 0) * 60000 + Number(secStr || 0) * 1000);

async function uploadAdminAsset(
  releaseId: string,
  trackId: string | null,
  file: File,
  kind: 'COVER_ART' | 'AUDIO' | 'INSTRUMENTAL'
) {
  if ((kind === 'AUDIO' || kind === 'INSTRUMENTAL') && !file.name.toLowerCase().endsWith('.mp3')) {
    throw new Error('Audio uploads must be MP3 files.');
  }
  const mimeType = kind === 'COVER_ART' ? file.type || 'image/jpeg' : 'audio/mpeg';

  const initRes = await fetch('/api/assets/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      releaseId,
      ...(trackId ? { trackId } : {}),
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
      kind,
    }),
  });
  const initData = await initRes.json();
  if (!initRes.ok) throw new Error(initData.error || 'Could not prepare upload.');

  const putRes = await fetch(initData.uploadUrl, {
    method: 'PUT',
    headers: initData.headers,
    body: file,
  });
  if (!putRes.ok) throw new Error(`Storage upload failed (HTTP ${putRes.status}).`);

  const completeRes = await fetch('/api/assets/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      releaseId,
      ...(trackId ? { trackId } : {}),
      objectKey: initData.objectKey,
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
      kind,
    }),
  });
  const completeData = await completeRes.json();
  if (!completeRes.ok) throw new Error(completeData.error || 'Could not register uploaded file.');
}

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm outline-none focus:border-white/40';

export default function AdminReleaseView() {
  const [id, setId] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [status, setStatus] = useState('IN_REVIEW');
  const [reason, setReason] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [releaseType, setReleaseType] = useState('SINGLE');
  const [genre, setGenre] = useState('');
  const [lyricsLanguage, setLyricsLanguage] = useState('English');
  const [releaseDate, setReleaseDate] = useState('');
  const [label, setLabel] = useState('Mid-Ama Promo');
  const [upc, setUpc] = useState('');
  const [catalogueNumber, setCatalogueNumber] = useState('');
  const [copyrightYear, setCopyrightYear] = useState('');
  const [copyrightHolder, setCopyrightHolder] = useState('');
  const [phonogramYear, setPhonogramYear] = useState('');
  const [phonogramHolder, setPhonogramHolder] = useState('');
  const [versionLine, setVersionLine] = useState('');
  const [licenseType, setLicenseType] = useState('COPYRIGHT');
  const [storeNotes, setStoreNotes] = useState('');
  const [stores, setStores] = useState('');
  const [territories, setTerritories] = useState('WORLDWIDE');
  const [youtubeContentId, setYoutubeContentId] = useState(false);
  const [metaRightsManager, setMetaRightsManager] = useState(false);
  const [soundcloudMonetization, setSoundcloudMonetization] = useState(false);
  const [correctionFields, setCorrectionFields] = useState<string[]>([]);
  const [royaltyCount, setRoyaltyCount] = useState('0');
  const [streamCount, setStreamCount] = useState('0');
  const [presaveUrl, setPresaveUrl] = useState('');
  const [smartlinkUrl, setSmartlinkUrl] = useState('');
  const [editableTracks, setEditableTracks] = useState<any[]>([]);
  const [note, setNote] = useState('');
  const [noteTone, setNoteTone] = useState<'info' | 'success' | 'error'>('info');
  const [loading, setLoading] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get('id'));
  }, []);

  function hydrate(result: any) {
    const rel = result.release;
    setData(result);
    setStatus(rel.status === 'SUBMITTED' || rel.status === 'DRAFT' ? 'IN_REVIEW' : rel.status);
    setTitle(rel.title || '');
    setArtist(rel.primaryArtistName || '');
    setReleaseType(['SINGLE', 'EP', 'ALBUM'].includes(rel.type) ? rel.type : 'SINGLE');
    setGenre(rel.genre || '');
    setLyricsLanguage(rel.lyricsLanguage || 'English');
    setReleaseDate(rel.releaseDate ? String(rel.releaseDate).slice(0, 10) : '');
    setLabel(rel.label || 'Mid-Ama Promo');
    setUpc(rel.upc || '');
    setCatalogueNumber(rel.catalogueNumber || '');
    setCopyrightYear(rel.copyrightYear ? String(rel.copyrightYear) : '');
    setCopyrightHolder(rel.copyrightHolder || '');
    setPhonogramYear(rel.phonogramYear ? String(rel.phonogramYear) : '');
    setPhonogramHolder(rel.phonogramHolder || '');
    setVersionLine(rel.versionLine || '');
    setLicenseType(rel.licenseType || 'COPYRIGHT');
    setStoreNotes(rel.storeNotes || '');
    setYoutubeContentId(Boolean(rel.youtubeContentId));
    setMetaRightsManager(Boolean(rel.metaRightsManager));
    setSoundcloudMonetization(Boolean(rel.soundcloudMonetization));
    setStores(Array.isArray(rel.storeSelection) ? rel.storeSelection.join(', ') : 'ALL_STORES');
    setTerritories(
      Array.isArray(rel.territories)
        ? rel.territories.join(', ')
        : typeof rel.territories === 'object' && rel.territories?.notes
          ? String(rel.territories.notes)
          : 'WORLDWIDE'
    );
    setCorrectionFields(Array.isArray(rel.correctionFields) ? rel.correctionFields : []);
    setRoyaltyCount(String(rel.royaltyCount ?? 0));
    setStreamCount(String(rel.streamCount ?? 0));
    setPresaveUrl(rel.presaveUrl || '');
    setSmartlinkUrl(rel.smartlinkUrl || '');
    setReason(rel.correctionReason || rel.rejectionReason || '');
    setEditableTracks(
      (result.tracks || []).map((track: any) => ({
        ...track,
        tiktokClock: msToClock(track.tiktokStartMs),
        credits: Array.isArray(track.credits) ? track.credits : [],
      }))
    );
  }

  async function loadRelease(releaseId: string) {
    const response = await fetch(`/api/releases/${encodeURIComponent(releaseId)}`, {
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load release.');
    hydrate(result);
  }

  useEffect(() => {
    if (!id) return;
    loadRelease(id).catch((err) => {
      setNoteTone('error');
      setNote(err instanceof Error ? err.message : 'Could not load release.');
    });
  }, [id]);

  function patchTrack(trackId: string, patch: Record<string, any>) {
    setEditableTracks((prev) =>
      prev.map((track) => (track.id === trackId ? { ...track, ...patch } : track))
    );
  }

  async function handleAssetReplace(
    trackId: string | null,
    file: File,
    kind: 'COVER_ART' | 'AUDIO' | 'INSTRUMENTAL'
  ) {
    if (!id || uploadingKey) return;
    const key = `${kind}-${trackId || 'release'}`;
    setUploadingKey(key);
    setNote('');
    try {
      await uploadAdminAsset(id, trackId, file, kind);
      await loadRelease(id);
      setNoteTone('success');
      setNote(`${kind.replaceAll('_', ' ')} uploaded and linked to this release.`);
    } catch (err) {
      setNoteTone('error');
      setNote(err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setUploadingKey(null);
    }
  }

  async function deleteRelease() {
    if (!id || loading || data?.release?.status !== 'SUBMITTED') return;
    if (!window.confirm('Delete this submitted release? This removes its track and asset records and cannot be undone.')) return;
    setLoading(true);
    setNote('');
    try {
      const response = await fetch(`/api/admin/releases/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete release.');
      window.location.assign('/admin/releases');
    } catch (error) {
      setNoteTone('error');
      setNote(error instanceof Error ? error.message : 'Could not delete release.');
      setLoading(false);
    }
  }

  async function saveChanges() {
    if (!id || loading) return;
    if (!title.trim()) {
      setNoteTone('error');
      setNote('Release title is required.');
      return;
    }
    if (['CORRECTIONS_REQUIRED', 'REJECTED'].includes(status) && !reason.trim()) {
      setNoteTone('error');
      setNote('Please provide an explanation for the client.');
      return;
    }

    setLoading(true);
    setNote('');

    try {
      const response = await fetch(`/api/admin/releases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          correctionReason: reason,
          correctionFields,
          royaltyCount: Number(royaltyCount),
          streamCount: Number(streamCount),
          presaveUrl: presaveUrl.trim(),
          smartlinkUrl: smartlinkUrl.trim(),
          tracks: editableTracks.map((track) => {
            const [m = '00', s = '00'] = String(track.tiktokClock || '00:00').split(':');
            return {
              id: track.id,
              title: track.title,
              isrc: track.isrc ?? '',
              iswc: track.iswc ?? '',
              workType: track.workType || 'ORIGINAL',
              explicit: Boolean(track.explicit),
              instrumental: Boolean(track.instrumental),
              tiktokStartMs: clockToMs(m, s),
              lyrics: track.instrumental ? null : (track.lyrics ?? ''),
              credits: track.credits,
            };
          }),
          metadata: {
            title,
            primaryArtistName: artist,
            type: releaseType,
            genre,
            lyricsLanguage,
            releaseDate,
            label,
            upc,
            catalogueNumber,
            copyrightYear,
            copyrightHolder,
            phonogramYear,
            phonogramHolder,
            versionLine,
            licenseType,
            storeNotes,
            youtubeContentId,
            metaRightsManager,
            soundcloudMonetization,
            stores: stores.split(',').map((v) => v.trim()).filter(Boolean),
            territories: territories.split(',').map((v) => v.trim()).filter(Boolean),
          },
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Update failed.');

      setNoteTone('success');
      setNote(result.message || 'Release updated.');
      await loadRelease(id);
    } catch (error) {
      setNoteTone('error');
      setNote(error instanceof Error ? error.message : 'Update failed.');
    } finally {
      setLoading(false);
    }
  }

  if (!data) {
    return <Loading label={note || 'Loading release preview…'} />;
  }

  const release = data.release;
  const coverAsset = (data.assets || []).find((a: any) => a.kind === 'COVER_ART');
  const activeStepIndex = PIPELINE.indexOf(release.status);

  return (
    <main className="relative isolate min-h-screen overflow-hidden px-5 py-8 md:px-10">
      {coverAsset && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden"><img src={`/api/admin/assets/download?assetId=${encodeURIComponent(coverAsset.id)}&inline=1`} alt="" className="h-full w-full scale-110 object-cover opacity-30 blur-3xl" /><div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/90 to-black" /></div>}
      <div className="relative z-10 mx-auto max-w-5xl animate-fade-up">
        <Link
          href="/admin/releases"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Review queue
        </Link>

        {/* Release Preview Header */}
        <section className="fpp-glass-card mt-7 flex flex-col gap-6 rounded-2xl p-6 sm:flex-row sm:items-center">
          <div className="h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-black/30">
            {coverAsset ? (
              <img
                src={`/api/admin/assets/download?assetId=${encodeURIComponent(coverAsset.id)}&inline=1`}
                alt={`${release.title} cover artwork`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-zinc-500">
                No cover artwork
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="fpp-eyebrow">
              ADMIN RELEASE PREVIEW · {release.type}
            </p>
            <h1 className="mt-2 truncate text-3xl font-bold tracking-tight">
              {release.title}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Client: {release.clientName || release.clientEmail || 'Client'} · Primary artists:{' '}
              {(data.primaryArtists || []).map((a: any) => a.name).join(', ') ||
                release.primaryArtistName ||
                'Not supplied'}
            </p>
            <p className="mt-1 font-mono text-xs text-zinc-500">
              Catalogue No: {release.catalogueNumber || 'Not assigned'} · Current status:{' '}
              {String(release.status || '').replaceAll('_', ' ')}
            </p>
            {release.status === 'SUBMITTED' && <button type="button" onClick={deleteRelease} disabled={loading} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-400/10 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-400/20 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Delete submitted release</button>}
            {release.hasTakedown && <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[.07] p-3 text-sm text-amber-100">Takedown lifecycle is managed from Service Requests. Current release status: {String(release.status).replaceAll('_', ' ')}.</p>}
          </div>
        </section>

        {/* Lifecycle Progression Bar */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-5">
          <p className="text-xs font-semibold text-zinc-400">
            Release progression
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PIPELINE.map((stage, idx) => {
              const reached = activeStepIndex >= idx;
              return (
                <div
                  key={stage}
                  className={`fpp-status-step rounded-xl px-3 py-2.5 text-center text-xs font-semibold ${
                    reached ? 'border-emerald-400/35 text-emerald-300' : 'text-zinc-500'
                  }`}
                >
                  {stage.replaceAll('_', ' ')}
                </div>
              );
            })}
          </div>
        </section>

        {/* Editable Release Metadata */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <h2 className="text-xl font-semibold">Release metadata</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Release title
              <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="text-sm">
              Primary artist display line
              <input className={fieldClass} value={artist} onChange={(e) => setArtist(e.target.value)} />
            </label>
            <label className="text-sm">
              Release type
              <select className={fieldClass} value={releaseType} onChange={(e) => setReleaseType(e.target.value)}>
                <option value="SINGLE">Single</option>
                <option value="EP">EP</option>
                <option value="ALBUM">Album</option>
              </select>
            </label>
            <label className="text-sm">
              Genre
              <select className={fieldClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
                <option value="">Not specified</option>
                {genres.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Lyrics language
              <select className={fieldClass} value={lyricsLanguage} onChange={(e) => setLyricsLanguage(e.target.value)}>
                {languages.map((item) => (
                  <option key={item} value={item.trim()}>
                    {item.trim()}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Label
              <input className={fieldClass} value={label} onChange={(e) => setLabel(e.target.value)} />
            </label>
            <label className="text-sm">
              UPC / EAN
              <input className={`${fieldClass} font-mono`} value={upc} onChange={(e) => setUpc(e.target.value)} placeholder="12 or 13 digits" />
            </label>
            <label className="text-sm">
              Catalogue number
              <input className={`${fieldClass} font-mono`} value={catalogueNumber} onChange={(e) => setCatalogueNumber(e.target.value)} />
            </label>
            <label className="text-sm">
              Release date
              <input type="date" className={fieldClass} value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} />
            </label>
            <label className="text-sm">
              Version line
              <input className={fieldClass} value={versionLine} onChange={(e) => setVersionLine(e.target.value)} placeholder="Optional" />
            </label>
            <label className="text-sm">
              © Copyright year
              <input type="number" className={fieldClass} value={copyrightYear} onChange={(e) => setCopyrightYear(e.target.value)} />
            </label>
            <label className="text-sm">
              © Copyright holder
              <input className={fieldClass} value={copyrightHolder} onChange={(e) => setCopyrightHolder(e.target.value)} />
            </label>
            <label className="text-sm">
              ℗ Phonogram year
              <input type="number" className={fieldClass} value={phonogramYear} onChange={(e) => setPhonogramYear(e.target.value)} />
            </label>
            <label className="text-sm">
              ℗ Phonogram holder
              <input className={fieldClass} value={phonogramHolder} onChange={(e) => setPhonogramHolder(e.target.value)} />
            </label>
            <label className="text-sm">
              Licensing type
              <select className={fieldClass} value={licenseType} onChange={(e) => setLicenseType(e.target.value)}>
                <option value="COPYRIGHT">Copyright</option>
                <option value="CREATIVE_COMMONS">Creative Commons</option>
              </select>
            </label>
            <label className="text-sm">
              Stores (comma separated)
              <input className={fieldClass} value={stores} onChange={(e) => setStores(e.target.value)} />
            </label>
            <label className="text-sm sm:col-span-2">
              Territories (comma separated)
              <input className={fieldClass} value={territories} onChange={(e) => setTerritories(e.target.value)} />
            </label>
            <label className="text-sm sm:col-span-2">
              Store notes
              <input className={fieldClass} value={storeNotes} onChange={(e) => setStoreNotes(e.target.value)} />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap gap-5 border-t border-white/10 pt-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={youtubeContentId} onChange={(e) => setYoutubeContentId(e.target.checked)} />
              YouTube Content ID
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={metaRightsManager} onChange={(e) => setMetaRightsManager(e.target.checked)} />
              Meta Rights Manager
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={soundcloudMonetization} onChange={(e) => setSoundcloudMonetization(e.target.checked)} />
              SoundCloud Monetization
            </label>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Rights declaration:{' '}
            {release.rightsConfirmedAt
              ? new Date(release.rightsConfirmedAt).toLocaleString()
              : 'Not recorded'}{' '}
            · YouTube exclusive rights:{' '}
            {release.youtubeExclusiveRightsConfirmedAt ? 'Confirmed' : 'Not confirmed'}
          </p>
        </section>

        {/* Delivery Links & Royalties */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <h2 className="text-xl font-semibold">Delivery links & royalties</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Pre-save URL (required for Delivered)
              <input
                className={fieldClass}
                type="url"
                value={presaveUrl}
                onChange={(e) => setPresaveUrl(e.target.value)}
                placeholder="https://…"
              />
              {presaveUrl && (
                <a
                  href={presaveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-zinc-400 hover:underline"
                >
                  Open link <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </label>
            <label className="text-sm">
              Smartlink URL (required for Live)
              <input
                className={fieldClass}
                type="url"
                value={smartlinkUrl}
                onChange={(e) => setSmartlinkUrl(e.target.value)}
                placeholder="https://…"
              />
              {smartlinkUrl && (
                <a
                  href={smartlinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-zinc-400 hover:underline"
                >
                  Open link <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </label>
            <label className="text-sm">
              Allocated royalty amount (USD)
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="0.0001"
                value={royaltyCount}
                onChange={(e) => setRoyaltyCount(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Total stream count
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="1"
                value={streamCount}
                onChange={(e) => setStreamCount(e.target.value)}
              />
            </label>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Royalties are assigned manually here and totalled across the client’s Live releases. No external automated payout API (e.g. Wise) is connected.
          </p>
        </section>

        {/* Assets & Downloads */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Release assets</h2>
              <p className="mt-1 text-xs text-zinc-500">
                All downloads use short-lived authenticated R2 signed URLs. Existing files are preserved when replacing.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[.06] px-4 py-2 text-xs font-semibold hover:bg-white/10">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadingKey === 'COVER_ART-release' ? 'Uploading…' : coverAsset ? 'Replace cover art' : 'Upload cover art'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={Boolean(uploadingKey)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAssetReplace(null, file, 'COVER_ART');
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {(data.assets || []).length === 0 ? (
              <p className="text-sm text-zinc-500">No files uploaded for this release.</p>
            ) : (
              (data.assets || []).map((asset: any) => {
                const track = editableTracks.find((item) => item.id === asset.trackId);
                const labelText =
                  asset.kind === 'COVER_ART'
                    ? 'Cover Artwork'
                    : asset.kind === 'AUDIO'
                      ? `MP3${track ? ` — ${track.trackNumber}. ${track.title}` : ''}`
                      : asset.kind === 'INSTRUMENTAL'
                        ? `Instrumental MP3${track ? ` — ${track.trackNumber}. ${track.title}` : ''}`
                        : asset.kind;
                return (
                  <a
                    key={asset.id}
                    href={`/api/admin/assets/download?assetId=${encodeURIComponent(asset.id)}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[.05] px-4 py-2.5 text-xs font-medium hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{labelText}</span>
                    <span className="text-zinc-500">({asset.fileName})</span>
                  </a>
                );
              })
            )}
          </div>
        </section>

        {/* Editable Tracks, Credits & Audio Preview */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <h2 className="text-xl font-semibold">Tracks, credits & audio</h2>
          <div className="mt-4 space-y-6">
            {editableTracks.map((track) => {
              const audioAsset = (data.assets || []).find(
                (a: any) => a.id === track.audioAssetId
              );
              const instAsset = (data.assets || []).find(
                (a: any) => a.id === track.instrumentalAssetId
              );
              const [tMin = '00', tSec = '00'] = String(track.tiktokClock || '00:00').split(':');

              return (
                <article
                  key={track.id}
                  className="rounded-2xl border border-white/10 bg-black/20 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">
                      Track {track.trackNumber}: {track.title}
                    </h3>
                    <span className="text-xs text-zinc-500">
                      Artists:{' '}
                      {(track.artists || [])
                        .map((a: any) => `${a.name} (${String(a.role).toLowerCase()})`)
                        .join(', ') || 'Not supplied'}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-zinc-400">
                      Track title
                      <input
                        className={fieldClass}
                        value={track.title || ''}
                        onChange={(e) => patchTrack(track.id, { title: e.target.value })}
                      />
                    </label>
                    <label className="text-xs text-zinc-400">
                      Work type
                      <select
                        className={fieldClass}
                        value={track.workType || 'ORIGINAL'}
                        onChange={(e) => patchTrack(track.id, { workType: e.target.value })}
                      >
                        <option value="ORIGINAL">Original</option>
                        <option value="COVER">Cover</option>
                        <option value="AI_ASSISTED">AI-assisted</option>
                        <option value="FULLY_AI_GENERATED">Fully AI-generated</option>
                      </select>
                    </label>
                    <label className="text-xs text-zinc-400">
                      ISRC
                      <input
                        className={`${fieldClass} font-mono`}
                        value={track.isrc || ''}
                        onChange={(e) => patchTrack(track.id, { isrc: e.target.value })}
                      />
                    </label>
                    <label className="text-xs text-zinc-400">
                      ISWC
                      <input
                        className={`${fieldClass} font-mono`}
                        value={track.iswc || ''}
                        onChange={(e) => patchTrack(track.id, { iswc: e.target.value })}
                      />
                    </label>
                    <div className="text-xs text-zinc-400">
                      TikTok start time (MM:SS)
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <select
                          aria-label={`TikTok minutes for ${track.title}`}
                          className="rounded-xl border border-white/15 bg-black/35 px-3 py-2.5 text-sm"
                          value={tMin}
                          onChange={(e) =>
                            patchTrack(track.id, { tiktokClock: `${e.target.value}:${tSec}` })
                          }
                        >
                          {Array.from({ length: 60 }, (_, n) => String(n).padStart(2, '0')).map((v) => (
                            <option key={v} value={v}>
                              {v} min
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`TikTok seconds for ${track.title}`}
                          className="rounded-xl border border-white/15 bg-black/35 px-3 py-2.5 text-sm"
                          value={tSec}
                          onChange={(e) =>
                            patchTrack(track.id, { tiktokClock: `${tMin}:${e.target.value}` })
                          }
                        >
                          {Array.from({ length: 60 }, (_, n) => String(n).padStart(2, '0')).map((v) => (
                            <option key={v} value={v}>
                              {v} sec
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-5 pb-2 text-sm">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(track.explicit)}
                          onChange={(e) => patchTrack(track.id, { explicit: e.target.checked })}
                        />
                        Explicit
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(track.instrumental)}
                          onChange={(e) =>
                            patchTrack(track.id, {
                              instrumental: e.target.checked,
                              ...(e.target.checked ? { lyrics: '' } : {}),
                            })
                          }
                        />
                        Instrumental
                      </label>
                    </div>
                  </div>

                  {!track.instrumental && (
                    <label className="mt-3 block text-xs text-zinc-400">
                      Lyrics
                      <textarea
                        rows={3}
                        className={fieldClass}
                        value={track.lyrics || ''}
                        onChange={(e) => patchTrack(track.id, { lyrics: e.target.value })}
                      />
                    </label>
                  )}

                  {/* Track Audio Preview & Replace */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">Main MP3</span>
                        <label className="cursor-pointer rounded-lg border border-white/15 px-2.5 py-1 hover:bg-white/10">
                          {uploadingKey === `AUDIO-${track.id}` ? 'Uploading…' : audioAsset ? 'Replace MP3' : 'Upload MP3'}
                          <input
                            type="file"
                            accept=".mp3,audio/mpeg"
                            className="hidden"
                            disabled={Boolean(uploadingKey)}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleAssetReplace(track.id, file, 'AUDIO');
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>
                      </div>
                      {audioAsset ? (
                        <audio
                          controls
                          preload="none"
                          className="mt-2 w-full"
                          src={`/api/admin/assets/download?assetId=${encodeURIComponent(audioAsset.id)}&inline=1`}
                        />
                      ) : (
                        <p className="mt-2 text-xs text-zinc-500">Not uploaded</p>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/10 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">Instrumental MP3 (optional)</span>
                        <label className="cursor-pointer rounded-lg border border-white/15 px-2.5 py-1 hover:bg-white/10">
                          {uploadingKey === `INSTRUMENTAL-${track.id}` ? 'Uploading…' : instAsset ? 'Replace' : 'Upload'}
                          <input
                            type="file"
                            accept=".mp3,audio/mpeg"
                            className="hidden"
                            disabled={Boolean(uploadingKey)}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleAssetReplace(track.id, file, 'INSTRUMENTAL');
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>
                      </div>
                      {instAsset ? (
                        <audio
                          controls
                          preload="none"
                          className="mt-2 w-full"
                          src={`/api/admin/assets/download?assetId=${encodeURIComponent(instAsset.id)}&inline=1`}
                        />
                      ) : (
                        <p className="mt-2 text-xs text-zinc-500">Not supplied</p>
                      )}
                    </div>
                  </div>

                  {/* Credits */}
                  <div className="mt-4">
                    <p className="text-xs font-semibold text-zinc-400">
                      Credits ({(track.credits || []).length})
                    </p>
                    <div className="mt-2 space-y-1 text-xs text-zinc-400">
                      {(track.credits || []).map((credit: any, idx: number) => (
                        <p key={credit.id || idx}>
                          {credit.firstName} {credit.lastName} — {credit.role}
                          {credit.instrument ? ` (${credit.instrument})` : ''}
                        </p>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Client-editable Correction Fields */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <h2 className="text-xl font-semibold">Fields the client may correct</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Applies only when status is set to Corrections Required.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {CORRECTION_FIELD_OPTIONS.map(([key, labelText]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={correctionFields.includes(key)}
                  onChange={(e) =>
                    setCorrectionFields((old) =>
                      e.target.checked
                        ? [...old, key]
                        : old.filter((val) => val !== key)
                    )
                  }
                />
                {labelText}
              </label>
            ))}
          </div>
        </section>

        {/* Review Decision */}
        <section className="fpp-glass-card mt-5 rounded-2xl p-6">
          <h2 className="text-xl font-semibold">Review decision</h2>
          <label className="mt-4 block text-sm">
            Release status
            <select
              className={fieldClass}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={Boolean(release.hasTakedown)}
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-4 block text-sm">
            Correction or rejection explanation
            <textarea
              rows={4}
              className={fieldClass}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain exactly what the client needs to correct, or why this release is rejected."
            />
          </label>

          <button
            type="button"
            onClick={saveChanges}
            disabled={loading || Boolean(release.hasTakedown)}
            className="mt-5 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-black disabled:opacity-50"
          >
            {loading ? 'Saving changes…' : 'Save release & review decision'}
          </button>

          {note && (
            <p
              role="status"
              className={`mt-4 rounded-xl border p-3.5 text-sm ${
                noteTone === 'error'
                  ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                  : noteTone === 'success'
                    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/15 bg-white/[.05] text-zinc-200'
              }`}
            >
              {note}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
