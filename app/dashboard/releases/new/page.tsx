'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { genres, languages } from '../../../../lib/metadata';

type Artist = {
  id: string;
  name: string;
  spotifyUrl?: string | null;
  appleMusicUrl?: string | null;
  profileRequest?: boolean;
};

type Credit = {
  role: string;
  firstName: string;
  lastName: string;
  instrument?: string;
};

type Track = {
  title: string;
  explicit: boolean;
  workType: string;
  isrc: string;
  iswc: string;
  instrumental: boolean;
  lyrics: string;
  tiktok: string;
  audio: File | null;
  instrumentalFile: File | null;
  primaryArtistIds: string[];
  featuredArtistIds: string[];
  credits: Credit[];
};

const blankTrack = (): Track => ({
  title: '',
  explicit: false,
  workType: 'ORIGINAL',
  isrc: '',
  iswc: '',
  instrumental: false,
  lyrics: '',
  tiktok: '00:00',
  audio: null,
  instrumentalFile: null,
  primaryArtistIds: [],
  featuredArtistIds: [],
  credits: [
    { role: 'COMPOSER', firstName: '', lastName: '' },
    { role: 'PRODUCER', firstName: '', lastName: '' },
    { role: 'LYRICIST', firstName: '', lastName: '' },
    { role: 'PERFORMER', firstName: '', lastName: '', instrument: '' },
  ],
});

const tiktokToMs = (value: string) => {
  if (!value) return null;
  const parts = value.split(':').map(Number);
  if (parts.length === 3) {
    return Math.max(0, parts[0] * 3600000 + parts[1] * 60000 + parts[2] * 1000);
  }
  if (parts.length === 2) {
    return Math.max(0, parts[0] * 60000 + parts[1] * 1000);
  }
  return null;
};

const field =
  'mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm outline-none focus:border-white/40';
const panel = 'fpp-glass-card rounded-2xl p-5 md:p-6';

/** Prevents object-URL leaks across re-renders when previewing selected MP3 files. */
function AudioFilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  if (!url) return null;
  return <audio controls preload="metadata" className="mt-3 w-full" src={url} />;
}

async function upload(
  releaseId: string,
  trackId: string | null,
  file: File,
  kind: string
) {
  let init: Response;
  try {
    init = await fetch('/api/assets/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        releaseId,
        ...(trackId ? { trackId } : {}),
        fileName: file.name,
        mimeType: kind === 'COVER_ART' ? file.type || 'image/jpeg' : 'audio/mpeg',
        sizeBytes: file.size,
        kind,
      }),
    });
  } catch {
    throw Error(
      'Could not reach the FPP upload service. Check your connection and retry; your release details will stay on this page.'
    );
  }
  const d = await init.json();
  if (!init.ok) throw Error(d.error || 'Could not prepare upload');

  try {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', d.uploadUrl);
      Object.entries(d.headers || {}).forEach(([key, value]) => {
        xhr.setRequestHeader(key, String(value));
      });
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Storage rejected ${file.name} (HTTP ${xhr.status}). Please retry.`));
      };
      xhr.onerror = () => reject(new Error(
        `The browser could not reach Cloudflare storage while uploading ${file.name}. Check your connection and confirm R2 CORS allows https://fpp.midamapromo.co.za with PUT and Content-Type.`
      ));
      xhr.onabort = () => reject(new Error(`The upload of ${file.name} was cancelled.`));
      xhr.send(file);
    });
  } catch (error) {
    throw error instanceof Error ? error : new Error(`Could not upload ${file.name}. Please retry.`);
  }

  let done: Response;
  try {
    done = await fetch('/api/assets/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        releaseId,
        objectKey: d.objectKey,
        fileName: file.name,
        mimeType: kind === 'COVER_ART' ? file.type || 'image/jpeg' : 'audio/mpeg',
        sizeBytes: file.size,
        kind,
        ...(trackId ? { trackId } : {}),
      }),
    });
  } catch {
    throw Error(
      `The file ${file.name} reached storage, but FPP could not confirm it. Press Submit for review again to retry verification.`
    );
  }
  const result = await done.json();
  if (!done.ok) throw Error(result.error || 'Could not verify upload');
}

function Switch({
  checked,
  onChange,
  label,
  detail,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  detail?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-semibold">{label}</div>
        {detail && <div className="mt-1 text-xs text-zinc-500">{detail}</div>}
      </div>
      <button
        type="button"
        aria-pressed={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked ? 'bg-white' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full transition ${
            checked ? 'left-6 bg-black' : 'left-1 bg-white'
          }`}
        />
      </button>
    </div>
  );
}

export default function NewRelease() {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [releaseTitle, setReleaseTitle] = useState('');
  const [type, setType] = useState('SINGLE');
  const [upc, setUpc] = useState('');
  const [date, setDate] = useState('');
  const [genre, setGenre] = useState('');
  const [language, setLanguage] = useState('English');
  const [label, setLabel] = useState('Mid-Ama Promo');
  const [copyrightYear, setCopyrightYear] = useState(String(new Date().getFullYear()));
  const [copyrightHolder, setCopyrightHolder] = useState('');
  const [phonogramYear, setPhonogramYear] = useState(String(new Date().getFullYear()));
  const [phonogramHolder, setPhonogramHolder] = useState('');
  const [art, setArt] = useState<File | null>(null);
  const [artPreview, setArtPreview] = useState('');
  const [allStores, setAllStores] = useState(true);
  const [storeNotes, setStoreNotes] = useState('');
  const [worldwide, setWorldwide] = useState(true);
  const [territoryNotes, setTerritoryNotes] = useState('');
  const [youtube, setYoutube] = useState(false);
  const [youtubeExclusive, setYoutubeExclusive] = useState(false);
  const [meta, setMeta] = useState(false);
  const [soundcloud, setSoundcloud] = useState(false);
  const [version, setVersion] = useState('');
  const [license, setLicense] = useState('COPYRIGHT');
  const [albumPrice, setAlbumPrice] = useState('Digital 45 ($1.99)');
  const [trackPrice, setTrackPrice] = useState('Front ($1.29)');
  const [tracks, setTracks] = useState<Track[]>([blankTrack()]);
  const [busy, setBusy] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [message, setMessage] = useState('');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [createdTrackIds, setCreatedTrackIds] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const [rightsAccepted, setRightsAccepted] = useState(false);

  // Shared Create Artist Profile modal state
  const [artistName, setArtistName] = useState('');
  const [spotify, setSpotify] = useState('');
  const [apple, setApple] = useState('');
  const [requestSpotifyProfile, setRequestSpotifyProfile] = useState(false);
  const [requestAppleProfile, setRequestAppleProfile] = useState(false);
  const [showArtist, setShowArtist] = useState(false);
  const [artistMessage, setArtistMessage] = useState('');
  const [artistSaving, setArtistSaving] = useState(false);

  useEffect(() => {
    fetch('/api/artists')
      .then((r) => r.json())
      .then((d) => setArtists(d.artists || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!showArtist) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowArtist(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showArtist]);

  useEffect(() => {
    return () => {
      if (artPreview) URL.revokeObjectURL(artPreview);
    };
  }, [artPreview]);

  useEffect(() => {
    if (version.trim()) {
      setYoutube(false);
      setYoutubeExclusive(false);
    }
  }, [version]);

  const today = new Date();
  const minDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2)
    .toISOString()
    .slice(0, 10);
  const daysUntilRelease = date
    ? Math.ceil(
        (new Date(`${date}T00:00:00`).getTime() -
          new Date(
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
              2,
              '0'
            )}-${String(today.getDate()).padStart(2, '0')}T00:00:00`
          ).getTime()) /
          86400000
      )
    : Infinity;

  function updateTrack(i: number, patch: Partial<Track>) {
    setTracks((old) => old.map((t, n) => (n === i ? { ...t, ...patch } : t)));
  }

  function toggleId(list: string[], id: string) {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function saveArtist() {
    if (!artistName.trim()) {
      setArtistMessage('Enter the artist name first.');
      return;
    }
    setArtistSaving(true);
    setArtistMessage('Saving artist profile…');
    try {
      const profileRequestServices = [
        ...(requestSpotifyProfile && !spotify.trim() ? ['SPOTIFY'] : []),
        ...(requestAppleProfile && !apple.trim() ? ['APPLE_MUSIC'] : []),
      ];
      const r = await fetch('/api/artists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: artistName.trim(),
          spotifyUrl: spotify.trim(),
          appleMusicUrl: apple.trim(),
          profileRequest: profileRequestServices.length > 0,
          profileRequestServices,
        }),
      });
      const d = await r
        .json()
        .catch(() => ({ error: 'The server returned an invalid response.' }));
      if (!r.ok) throw new Error(d.error || `Could not save artist (HTTP ${r.status}).`);
      const listResponse = await fetch('/api/artists');
      const list = await listResponse.json();
      if (!listResponse.ok || !Array.isArray(list.artists)) {
        throw new Error(
          'Artist was saved, but the artist list could not be refreshed. Close and reopen the form.'
        );
      }
      setArtists(list.artists);
      setArtistName('');
      setSpotify('');
      setApple('');
      setRequestSpotifyProfile(false);
      setRequestAppleProfile(false);
      setShowArtist(false);
      setArtistMessage('');
      setMessage(
        'Artist profile saved. It is now available in both primary and featured artist dropdowns.'
      );
    } catch (error: any) {
      setArtistMessage(error?.message || 'Could not save artist profile. Please try again.');
    } finally {
      setArtistSaving(false);
    }
  }

  async function validateStep(target: number) {
    setMessage('');
    if (target === 1) {
      if (!releaseTitle.trim() || !art || !genre || !date) {
        setMessage(
          'Complete the release title, add cover artwork, select a genre and choose a release date.'
        );
        return false;
      }
      if (date < minDate) {
        setMessage('Choose a release date at least two days from today.');
        return false;
      }
    }
    if (target === 2) {
      if (!allStores && !storeNotes.trim()) {
        setMessage('List the stores you want, or switch All Stores back on.');
        return false;
      }
      if (!worldwide && !territoryNotes.trim()) {
        setMessage('List the countries or territories you want, or switch Worldwide back on.');
        return false;
      }
      if (youtube && !youtubeExclusive) {
        setMessage(
          'YouTube Content ID requires confirmation that you have 100% exclusive rights to the audio.'
        );
        return false;
      }
      if (type === 'SINGLE' && tracks.length !== 1) {
        setMessage('A Single must contain exactly one track.');
        return false;
      }
      if (tracks.some((t) => !t.title.trim() || !t.audio)) {
        setMessage('Add a title and an MP3 audio file for every track.');
        return false;
      }
      if (tracks.some((t) => t.primaryArtistIds.length === 0)) {
        setMessage('Choose at least one primary artist for every track.');
        return false;
      }
      if (
        tracks.some(
          (t) =>
            (t.audio && !t.audio.name.toLowerCase().endsWith('.mp3')) ||
            (t.instrumentalFile &&
              !t.instrumentalFile.name.toLowerCase().endsWith('.mp3'))
        )
      ) {
        setMessage('Audio uploads must be MP3 files only.');
        return false;
      }
      if (
        tracks.some(
          (t) =>
            ['COMPOSER', 'PRODUCER', 'PERFORMER'].some(
              (role) =>
                !t.credits.some(
                  (c) => c.role === role && c.firstName.trim() && c.lastName.trim()
                )
            ) ||
            (!t.instrumental &&
              !t.credits.some(
                (c) => c.role === 'LYRICIST' && c.firstName.trim() && c.lastName.trim()
              ))
        )
      ) {
        setMessage(
          'Enter real first and last names for composer, producer and performer credits, plus lyricist when the track has lyrics.'
        );
        return false;
      }
    }
    return true;
  }

  async function goNext() {
    if (await validateStep(step + 1)) setStep((v) => Math.min(2, v + 1));
  }

  function makePayload(saveAsDraft = false) {
    return {
      saveAsDraft,
      rightsConfirmed: saveAsDraft ? rightsAccepted : true,
      title: releaseTitle,
      primaryArtistName: '',
      primaryArtistIds: [],
      type,
      upc: upc || null,
      releaseDate: date || null,
      genre,
      lyricsLanguage: tracks.every((t) => t.instrumental) ? 'Instrumental' : language,
      instrumental: tracks.every((t) => t.instrumental),
      label,
      copyrightYear: Number(copyrightYear) || null,
      copyrightHolder: copyrightHolder || label,
      phonogramYear: Number(phonogramYear) || null,
      phonogramHolder: phonogramHolder || label,
      stores: allStores ? ['ALL_STORES'] : [],
      storeNotes: allStores ? '' : storeNotes,
      territories: worldwide ? ['WORLDWIDE'] : { mode: 'CUSTOM', notes: territoryNotes },
      youtubeContentId: youtube,
      youtubeExclusiveRights: youtubeExclusive,
      metaRightsManager: meta,
      soundcloudMonetization: soundcloud,
      versionLine: version,
      licenseType: license,
      itunesAlbumPricing: albumPrice,
      itunesTrackPricing: trackPrice,
      tracks: tracks.map((t, i) => ({
        ...t,
        title: t.title.trim() || (type === 'SINGLE' ? releaseTitle : `Untitled track ${i + 1}`),
        audio: undefined,
        instrumentalFile: undefined,
        credits: t.credits.filter((c) => c.firstName.trim() && c.lastName.trim()),
        primaryArtistIds: t.primaryArtistIds,
        featuredArtistIds: t.featuredArtistIds,
        lyrics: t.instrumental ? '' : t.lyrics,
        tiktokStartMs: tiktokToMs(t.tiktok),
      })),
    };
  }

  async function saveDraft() {
    setMessage('');
    if (!releaseTitle.trim() || !['SINGLE', 'EP', 'ALBUM'].includes(type)) {
      setMessage('Enter a release title and choose a release type before saving.');
      return;
    }
    if (type === 'SINGLE' && tracks.length !== 1) {
      setMessage('A Single must contain exactly one track.');
      return;
    }
    setBusy(true);
    setUploadStage('Saving your draft…');
    try {
      const response = await fetch('/api/releases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(makePayload(true)),
      });
      const d = await response.json();
      if (!response.ok) throw Error(d.error || 'Could not save draft.');
      window.location.href = `/dashboard/releases/view?id=${encodeURIComponent(
        d.releaseId
      )}&draftSaved=1`;
    } catch (e: any) {
      setMessage(e.message || 'Could not save draft.');
      setBusy(false);
      setUploadStage('');
    }
  }

  async function submit() {
    setMessage('');
    if (!rightsAccepted) {
      setMessage('Please confirm that you own or have permission to distribute this release.');
      return;
    }
    if (!(await validateStep(1)) || !(await validateStep(2))) return;
    setBusy(true);
    setUploadStage('Preparing your release…');
    try {
      let releaseId = draftId;
      let trackIds = createdTrackIds;
      if (!releaseId) {
        const payload = makePayload(false);
        const response = await fetch('/api/releases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const d = await response.json();
        if (!response.ok) throw Error(d.error || 'Could not prepare your release.');
        releaseId = d.releaseId;
        trackIds = (d.tracks || []).map((t: any) => t.id);
        setDraftId(releaseId);
        setCreatedTrackIds(trackIds);
      }
      if (!releaseId || trackIds.length !== tracks.length) {
        throw Error(
          'Your release was prepared, but its track list could not be confirmed. Please contact support before retrying.'
        );
      }
      const detailResponse = await fetch(`/api/releases/${encodeURIComponent(releaseId)}`, {
        cache: 'no-store',
      });
      const detail = await detailResponse.json();
      if (!detailResponse.ok) {
        throw Error(detail.error || 'Could not verify the release before upload.');
      }
      const assets = detail.assets || [];
      const coverExists = assets.some((a: any) => a.kind === 'COVER_ART');
      if (!coverExists) {
        setUploadStage('Uploading cover artwork…');
        await upload(releaseId, null, art!, 'COVER_ART');
      }
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        const serverTrack = (detail.tracks || []).find((x: any) => x.id === trackIds[i]);
        if (!serverTrack?.audioAssetId) {
          setUploadStage(`Uploading track ${i + 1} of ${tracks.length}: ${t.title}…`);
          await upload(releaseId, trackIds[i], t.audio!, 'AUDIO');
        }
        if (t.instrumentalFile && !serverTrack?.instrumentalAssetId) {
          setUploadStage(`Uploading instrumental for ${t.title}…`);
          await upload(releaseId, trackIds[i], t.instrumentalFile, 'INSTRUMENTAL');
        }
      }
      setUploadStage('Verifying files and submitting for review…');
      const submitResponse = await fetch('/api/releases/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ releaseId }),
      });
      const submitted = await submitResponse.json();
      if (!submitResponse.ok) {
        throw Error(
          submitted.error || 'Files are uploaded, but the release could not be submitted. Please retry.'
        );
      }
      window.location.href = '/dashboard/releases?submitted=1';
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Something went wrong.';
      const text =
        raw === 'Failed to fetch'
          ? 'A network connection interrupted the upload. Your entered details are saved on this page; check your connection and press Submit for review to retry. If this repeats, contact support so we can check the storage connection.'
          : raw;
      setMessage(text);
      setUploadStage('');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen p-5 md:p-9">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard/releases"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          My releases
        </Link>

        <div className="mt-7">
          <div className="text-xs uppercase tracking-[0.25em] text-zinc-500">
            FPP · Audio distribution
          </div>
          <h1 className="mt-2 text-3xl font-bold md:text-4xl">Create a release</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Audio-only releases (Single, EP, or Album). Set up release details first, then
            complete each track separately.
          </p>
        </div>

        {/* Stepper */}
        <div className="mt-7 grid grid-cols-3 gap-2">
          {['Release details', 'Tracks & delivery', 'Confirm & submit'].map((lbl, i) => (
            <button
              key={lbl}
              type="button"
              onClick={() => {
                if (i < step) setStep(i);
                else if (i === step + 1) goNext();
              }}
              className={`rounded-2xl border p-3.5 text-left backdrop-blur-xl transition-all duration-300 ${
                step === i
                  ? 'border-white/45 bg-white/12 text-white shadow-lg'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25'
              } ${i < step ? 'text-zinc-200' : ''}`}
            >
              <span className="font-mono text-[10px] uppercase tracking-widest">
                Step 0{i + 1}
              </span>
              <span className="mt-1 block text-xs font-semibold sm:text-sm">{lbl}</span>
            </button>
          ))}
        </div>

        <p className="mt-3 text-sm text-zinc-400">
          {step === 0
            ? 'Start with the release title, date, genre and cover artwork. Artists are selected per track.'
            : step === 1
            ? 'Add track-by-track information, MP3 audio files, credits and delivery preferences.'
            : 'Review your rights confirmation and submit once. Files upload securely before entering review.'}
        </p>

        {/* Step 1: Release info & cover art */}
        <section className={`${panel} mt-6 ${step === 0 ? 'animate-fade-up' : 'hidden'}`}>
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-xl bg-white/10 px-3 py-2 font-mono text-xs font-semibold">
              01
            </span>
            <div>
              <h2 className="font-semibold">Release information</h2>
              <p className="text-xs text-zinc-500">Details shared by the full release.</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm">
              Release title
              <input
                className={field}
                value={releaseTitle}
                onChange={(e) => {
                  setReleaseTitle(e.target.value);
                  if (type === 'SINGLE') updateTrack(0, { title: e.target.value });
                }}
                placeholder="Enter release title"
              />
            </label>
            <label className="text-sm">
              Release type
              <select
                className={field}
                value={type}
                onChange={(e) => {
                  const v = e.target.value;
                  setType(v);
                  setTracks(v === 'SINGLE' ? [{ ...tracks[0], title: releaseTitle }] : tracks);
                }}
              >
                <option value="SINGLE">Single</option>
                <option value="EP">EP</option>
                <option value="ALBUM">Album</option>
              </select>
            </label>
            <label className="text-sm">
              UPC / EAN (optional)
              <input
                className={`${field} font-mono`}
                value={upc}
                onChange={(e) => setUpc(e.target.value)}
                placeholder="Leave blank for distributor assignment"
              />
            </label>
            <label className="text-sm">
              Release date
              <input
                type="date"
                min={minDate}
                className={field}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              {date && daysUntilRelease < 7 && (
                <span className="mt-1 block text-xs text-amber-300">
                  Our delivery partners recommend scheduling releases at least 2 weeks in
                  advance. This is not required, but highly recommended.
                </span>
              )}
            </label>
            <label className="text-sm">
              Genre
              <select
                className={field}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
              >
                <option value="">Choose a genre</option>
                {genres.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Lyrics language
              <select
                className={field}
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {languages.map((l) => (
                  <option key={l}>{l.trim()}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Label
              <input
                className={field}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <div className="grid gap-3 rounded-2xl border border-white/10 bg-black/20 p-4 sm:grid-cols-2 md:col-span-2">
              <label className="text-sm">
                © Copyright year
                <input
                  type="number"
                  className={field}
                  value={copyrightYear}
                  onChange={(e) => setCopyrightYear(e.target.value)}
                />
              </label>
              <label className="text-sm">
                © Copyright holder
                <input
                  className={field}
                  value={copyrightHolder}
                  onChange={(e) => setCopyrightHolder(e.target.value)}
                  placeholder="Defaults to Mid-Ama Promo"
                />
              </label>
              <label className="text-sm">
                ℗ Phonogram year
                <input
                  type="number"
                  className={field}
                  value={phonogramYear}
                  onChange={(e) => setPhonogramYear(e.target.value)}
                />
              </label>
              <label className="text-sm">
                ℗ Phonogram holder
                <input
                  className={field}
                  value={phonogramHolder}
                  onChange={(e) => setPhonogramHolder(e.target.value)}
                  placeholder="Defaults to Mid-Ama Promo"
                />
              </label>
            </div>
          </div>
        </section>

        <section className={`${panel} mt-5 ${step === 0 ? 'animate-fade-up' : 'hidden'}`}>
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-xl bg-white/10 px-3 py-2 font-mono text-xs font-semibold">
              02
            </span>
            <div>
              <h2 className="font-semibold">Cover artwork</h2>
              <p className="text-xs text-zinc-500">
                JPG, PNG or WebP · minimum 1500 × 1500 pixels.
              </p>
            </div>
          </div>
          <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-black/20 p-6 text-center transition hover:border-white/45 hover:bg-black/30">
            {artPreview ? (
              <img
                src={artPreview}
                alt="Cover artwork preview"
                className="mb-3 h-36 w-36 rounded-2xl object-cover shadow-xl"
              />
            ) : (
              <div className="mb-3 rounded-2xl border border-white/15 bg-white/5 p-4 text-zinc-400">
                <Upload className="h-6 w-6" />
              </div>
            )}
            <span className="text-sm font-semibold">{art?.name || 'Choose cover artwork'}</span>
            <span className="mt-1 text-xs text-zinc-500">Click to select your square image</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setArt(f);
                if (f) {
                  const u = URL.createObjectURL(f);
                  const im = new Image();
                  im.onload = () => {
                    if (im.width < 1500 || im.height < 1500) {
                      URL.revokeObjectURL(u);
                      setMessage('Cover artwork must be at least 1500 × 1500 pixels.');
                      setArt(null);
                      setArtPreview('');
                    } else {
                      setArtPreview((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return u;
                      });
                      setMessage('');
                    }
                  };
                  im.onerror = () => {
                    URL.revokeObjectURL(u);
                    setMessage('Could not read the selected image.');
                    setArt(null);
                    setArtPreview('');
                  };
                  im.src = u;
                }
              }}
            />
          </label>
        </section>

        {/* Step 2: Distribution & tracks */}
        <section className={`${panel} mt-5 ${step === 1 ? 'animate-fade-up' : 'hidden'}`}>
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-xl bg-white/10 px-3 py-2 font-mono text-xs font-semibold">
              03
            </span>
            <div>
              <h2 className="font-semibold">Distribution & rights</h2>
              <p className="text-xs text-zinc-500">
                Your delivery preferences and optional monetization.
              </p>
            </div>
          </div>
          <div className="space-y-5">
            <div>
              <Switch
                checked={allStores}
                onChange={setAllStores}
                label="All Stores (400+)"
                detail="On by default. Deliver to all available partner stores."
              />
              {!allStores && (
                <textarea
                  className={`${field} mt-3`}
                  rows={3}
                  value={storeNotes}
                  onChange={(e) => setStoreNotes(e.target.value)}
                  placeholder="List the specific stores you want (e.g. Spotify, Apple Music, YouTube Music)…"
                />
              )}
            </div>
            <div className="border-t border-white/10 pt-5">
              <Switch
                checked={worldwide}
                onChange={setWorldwide}
                label="Worldwide territories"
                detail="On by default. Release available worldwide."
              />
              {!worldwide && (
                <textarea
                  className={`${field} mt-3`}
                  rows={3}
                  value={territoryNotes}
                  onChange={(e) => setTerritoryNotes(e.target.value)}
                  placeholder="List countries or territories where this release should be available…"
                />
              )}
            </div>
            <div className="grid gap-4 border-t border-white/10 pt-5">
              <Switch
                checked={youtube}
                onChange={(v) => {
                  if (v && version.trim()) {
                    setMessage('Clear the version field before enabling YouTube Content ID.');
                    return;
                  }
                  setYoutube(v);
                  if (!v) setYoutubeExclusive(false);
                }}
                label="YouTube Content ID"
                detail="Monetize and protect your music on YouTube. Requires 100% exclusive rights."
              />
              {youtube && (
                <label className="flex items-start gap-2 text-xs text-amber-200">
                  <input
                    type="checkbox"
                    checked={youtubeExclusive}
                    onChange={(e) => setYoutubeExclusive(e.target.checked)}
                  />
                  I confirm I have 100% exclusive rights to the submitted audio for YouTube
                  Content ID.
                </label>
              )}
              <Switch
                checked={meta}
                onChange={setMeta}
                label="Meta Rights Manager"
                detail="Fingerprint-based content protection on Facebook and Instagram."
              />
              <Switch
                checked={soundcloud}
                onChange={setSoundcloud}
                label="SoundCloud Monetization"
                detail="Monetized streaming and copyright protection on SoundCloud."
              />
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 md:grid-cols-2">
            <label className="text-sm">
              Version line
              <input
                className={field}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="Leave blank if there is no version"
              />
              <span className="mt-1 block text-xs text-amber-300">
                Only enter a version when applicable (e.g. Remix or Live Version). YouTube
                Content ID switches off when a version is entered.
              </span>
            </label>
            <label className="text-sm">
              Licensing type
              <select
                className={field}
                value={license}
                onChange={(e) => setLicense(e.target.value)}
              >
                <option value="COPYRIGHT">Copyright</option>
                <option value="CREATIVE_COMMONS">Creative Commons</option>
              </select>
            </label>
            <label className="text-sm">
              iTunes album pricing
              <select
                className={field}
                value={albumPrice}
                onChange={(e) => setAlbumPrice(e.target.value)}
              >
                <option>Digital 45 ($1.99)</option>
                <option>Digital 69 ($2.99)</option>
                <option>Digital 99 ($3.99)</option>
                <option>Digital 129 ($4.99)</option>
              </select>
            </label>
            <label className="text-sm">
              iTunes track pricing
              <select
                className={field}
                value={trackPrice}
                onChange={(e) => setTrackPrice(e.target.value)}
              >
                <option>Front ($1.29)</option>
                <option>Mid ($0.99)</option>
                <option>Back ($0.69)</option>
              </select>
            </label>
          </div>
        </section>

        {/* Tracks with ONE shared Create Artist Profile action */}
        <section className={`mt-6 ${step === 1 ? 'animate-fade-up' : 'hidden'}`}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                04 · Track details
              </div>
              <h2 className="mt-1 text-xl font-bold">Tracks ({tracks.length})</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Use one shared artist profile creator for both primary and featured artists.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setArtistMessage('');
                  setShowArtist(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold backdrop-blur-xl hover:bg-white/15"
              >
                <UserPlus className="h-4 w-4" />
                Create artist profile
              </button>
              {type !== 'SINGLE' && (
                <button
                  type="button"
                  onClick={() => setTracks((t) => [...t, blankTrack()])}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-medium hover:bg-white/10"
                >
                  <Plus className="h-4 w-4" />
                  Add track
                </button>
              )}
            </div>
          </div>

          {tracks.map((t, i) => (
            <div key={i} className={`${panel} mb-4`}>
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-zinc-500">
                    TRACK {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3 className="mt-1 font-semibold">
                    {t.title || `Untitled track ${i + 1}`}
                  </h3>
                </div>
                {type !== 'SINGLE' && tracks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTracks((x) => x.filter((_, n) => n !== i))}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-400/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove track
                  </button>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm">
                  Track title
                  <input
                    className={`${field} ${
                      type === 'SINGLE' ? 'cursor-not-allowed opacity-70' : ''
                    }`}
                    value={type === 'SINGLE' ? releaseTitle : t.title}
                    disabled={type === 'SINGLE'}
                    onChange={(e) => updateTrack(i, { title: e.target.value })}
                    placeholder="Track title"
                  />
                  {type === 'SINGLE' && (
                    <span className="mt-1 block text-xs text-zinc-500">
                      For a Single, the track title follows the release title.
                    </span>
                  )}
                </label>
                <label className="text-sm">
                  Work type
                  <select
                    className={field}
                    value={t.workType}
                    onChange={(e) => updateTrack(i, { workType: e.target.value })}
                  >
                    <option value="ORIGINAL">Original work</option>
                    <option value="COVER">Cover song</option>
                    <option value="AI_ASSISTED">AI-assisted content</option>
                    <option value="FULLY_AI_GENERATED">Fully AI-generated</option>
                  </select>
                </label>
                <label className="text-sm">
                  ISRC (optional)
                  <input
                    className={`${field} font-mono`}
                    value={t.isrc}
                    onChange={(e) => updateTrack(i, { isrc: e.target.value })}
                  />
                </label>
                <label className="text-sm">
                  ISWC (optional)
                  <input
                    className={`${field} font-mono`}
                    value={t.iswc}
                    onChange={(e) => updateTrack(i, { iswc: e.target.value })}
                  />
                </label>
                <div className="text-sm">
                  <span>TikTok start time (MM:SS)</span>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <select
                      aria-label="TikTok start minutes"
                      className={field}
                      value={(t.tiktok || '00:00').split(':')[0]}
                      onChange={(e) =>
                        updateTrack(i, {
                          tiktok: `${e.target.value}:${(
                            (t.tiktok || '00:00').split(':')[1] || '00'
                          ).padStart(2, '0')}`,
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
                      className={field}
                      value={(t.tiktok || '00:00').split(':')[1] || '00'}
                      onChange={(e) =>
                        updateTrack(i, {
                          tiktok: `${((t.tiktok || '00:00').split(':')[0] || '00').padStart(
                            2,
                            '0'
                          )}:${e.target.value}`,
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
                <label className="flex items-center gap-3 self-end rounded-xl border border-white/10 bg-black/20 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={t.explicit}
                    onChange={(e) => updateTrack(i, { explicit: e.target.checked })}
                  />
                  Contains explicit content
                </label>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-sm font-semibold">Primary artists</div>
                  <select
                    className={field}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        updateTrack(i, {
                          primaryArtistIds: toggleId(t.primaryArtistIds, e.target.value),
                        });
                      }
                    }}
                  >
                    <option value="">Add a saved primary artist…</option>
                    {artists
                      .filter(
                        (a) =>
                          !t.primaryArtistIds.includes(a.id) &&
                          !t.featuredArtistIds.includes(a.id)
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {t.primaryArtistIds.map((id) => {
                      const a = artists.find((x) => x.id === id);
                      return a ? (
                        <span
                          key={id}
                          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs"
                        >
                          {a.name}
                          <button
                            type="button"
                            aria-label={`Remove ${a.name}`}
                            onClick={() =>
                              updateTrack(i, {
                                primaryArtistIds: t.primaryArtistIds.filter((x) => x !== id),
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-sm font-semibold">Featured artists</div>
                  <select
                    className={field}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        updateTrack(i, {
                          featuredArtistIds: toggleId(t.featuredArtistIds, e.target.value),
                        });
                      }
                    }}
                  >
                    <option value="">Choose a saved featured artist…</option>
                    {artists
                      .filter(
                        (a) =>
                          !t.primaryArtistIds.includes(a.id) &&
                          !t.featuredArtistIds.includes(a.id)
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {t.featuredArtistIds.map((id) => {
                      const a = artists.find((x) => x.id === id);
                      return a ? (
                        <span
                          key={id}
                          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs"
                        >
                          {a.name}
                          <button
                            type="button"
                            aria-label={`Remove ${a.name}`}
                            onClick={() =>
                              updateTrack(i, {
                                featuredArtistIds: t.featuredArtistIds.filter((x) => x !== id),
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className={t.instrumental ? '' : 'mb-4'}>
                  <Switch
                    checked={t.instrumental}
                    onChange={(v) => updateTrack(i, { instrumental: v, lyrics: '' })}
                    label="Instrumental track"
                    detail="Enable only when this track contains no vocals or lyrics."
                  />
                </div>
                {!t.instrumental && (
                  <label className="block text-sm">
                    Lyrics
                    <textarea
                      rows={5}
                      className={field}
                      value={t.lyrics}
                      onChange={(e) => updateTrack(i, { lyrics: e.target.value })}
                      placeholder="Enter the full lyrics…"
                    />
                  </label>
                )}
              </div>

              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border-2 border-sky-400/40 bg-sky-400/[0.06] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold tracking-wide text-sky-100">
                      1. MAIN AUDIO — ORIGINAL SONG
                    </span>
                    <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                      REQUIRED
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                    Upload the actual song that will be distributed to streaming platforms.
                    This is the main release audio, with vocals if the song has vocals.
                  </p>
                  <label className="mt-3 block text-sm font-semibold text-sky-100">
                    Choose MAIN SONG MP3
                    <input
                      type="file"
                      accept=".mp3,audio/mpeg"
                      className="mt-2 block w-full rounded-lg border border-sky-300/20 bg-black/30 p-3 text-xs font-normal text-zinc-200 file:mr-3 file:rounded-md file:border-0 file:bg-sky-200 file:px-3 file:py-2 file:font-semibold file:text-slate-950"
                      onChange={(e) => updateTrack(i, { audio: e.target.files?.[0] || null })}
                    />
                    {t.audio && (
                      <>
                        <span className="mt-2 block text-xs font-medium text-emerald-300">
                          Main audio selected: {t.audio.name}
                        </span>
                        <AudioFilePreview file={t.audio} />
                      </>
                    )}
                  </label>
                </div>

                <div className="rounded-2xl border border-violet-300/30 bg-violet-400/[0.05] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold tracking-wide text-violet-100">
                      2. INSTRUMENTAL VERSION
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-300">
                      OPTIONAL
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                    Upload a separate instrumental-only version without lead vocals, if available.
                    This is optional and does NOT replace the main song above.
                  </p>
                  <label className="mt-3 block text-sm font-semibold text-violet-100">
                    Choose INSTRUMENTAL MP3 (optional)
                    <input
                      type="file"
                      accept=".mp3,audio/mpeg"
                      className="mt-2 block w-full rounded-lg border border-violet-300/20 bg-black/30 p-3 text-xs font-normal text-zinc-200 file:mr-3 file:rounded-md file:border-0 file:bg-violet-200 file:px-3 file:py-2 file:font-semibold file:text-slate-950"
                      onChange={(e) =>
                        updateTrack(i, { instrumentalFile: e.target.files?.[0] || null })
                      }
                    />
                    {t.instrumentalFile && (
                      <>
                        <span className="mt-2 block text-xs font-medium text-emerald-300">
                          Instrumental selected: {t.instrumentalFile.name}
                        </span>
                        <AudioFilePreview file={t.instrumentalFile} />
                      </>
                    )}
                  </label>
                </div>
              </div>

              <div className="mt-5">
                <h4 className="mb-3 text-sm font-semibold">
                  Track credits · real legal names
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      'COMPOSER',
                      'PRODUCER',
                      ...(!t.instrumental ? ['LYRICIST'] : []),
                      'PERFORMER',
                    ] as string[]
                  ).map((role) => (
                    <div
                      key={role}
                      className="rounded-xl border border-white/10 bg-black/20 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-200">
                          {role === 'COMPOSER'
                            ? 'Composer'
                            : role === 'PRODUCER'
                            ? 'Producer'
                            : role === 'LYRICIST'
                            ? 'Lyricist'
                            : 'Performer'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateTrack(i, {
                              credits: [
                                ...t.credits,
                                { role, firstName: '', lastName: '', instrument: '' },
                              ],
                            })
                          }
                          className="rounded-lg border border-white/15 px-2 py-1 text-[11px] hover:bg-white/10"
                        >
                          + Add
                        </button>
                      </div>
                      {t.credits.map((c, ci) =>
                        c.role === role ? (
                          <div key={`${role}-${ci}`} className="mb-2 grid grid-cols-2 gap-2">
                            <input
                              className={field}
                              placeholder="Legal first name"
                              value={c.firstName}
                              onChange={(e) =>
                                updateTrack(i, {
                                  credits: t.credits.map((x, n) =>
                                    n === ci ? { ...x, firstName: e.target.value } : x
                                  ),
                                })
                              }
                            />
                            <div className="flex gap-1">
                              <input
                                className={field}
                                placeholder="Surname"
                                value={c.lastName}
                                onChange={(e) =>
                                  updateTrack(i, {
                                    credits: t.credits.map((x, n) =>
                                      n === ci ? { ...x, lastName: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                              {t.credits.filter((x) => x.role === role).length > 1 && (
                                <button
                                  type="button"
                                  aria-label="Remove credit"
                                  onClick={() =>
                                    updateTrack(i, {
                                      credits: t.credits.filter((_, n) => n !== ci),
                                    })
                                  }
                                  className="px-2 text-rose-300"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                            {role === 'PERFORMER' && (
                              <select
                                className={`${field} col-span-2`}
                                value={c.instrument || ''}
                                onChange={(e) =>
                                  updateTrack(i, {
                                    credits: t.credits.map((x, n) =>
                                      n === ci ? { ...x, instrument: e.target.value } : x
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
                                  'Producer performance',
                                  'Other',
                                ].map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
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
            </div>
          ))}
        </section>

        {/* Step 3: Rights declaration */}
        <section className={`${panel} mt-5 ${step === 2 ? 'animate-fade-up' : 'hidden'}`}>
          <label className="flex items-start gap-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              id="rights"
              className="mt-1"
              checked={rightsAccepted}
              onChange={(e) => setRightsAccepted(e.target.checked)}
            />
            <span>
              I confirm that I own or control 100% of the rights to this release, have
              obtained all required permissions and have the authority to distribute every
              recording and composition submitted.
            </span>
          </label>
        </section>

        {busy && (
          <div className="mt-4 rounded-2xl border border-white/15 bg-white/10 p-4 text-sm text-zinc-200 backdrop-blur-xl animate-fade-up">
            <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-white/25 border-t-white align-middle" />
            {uploadStage || 'Working…'} Please keep this page open.
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200 backdrop-blur-xl animate-fade-up"
          >
            {message}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/releases"
            className="rounded-xl border border-white/15 px-5 py-3 text-sm hover:bg-white/10"
          >
            Cancel
          </Link>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={saveDraft}
              className="rounded-xl border border-white/20 px-5 py-3 text-sm hover:bg-white/10 disabled:opacity-50"
            >
              Save as draft
            </button>
            {step > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setMessage('');
                  setStep((v) => Math.max(0, v - 1));
                }}
                className="rounded-xl border border-white/20 px-5 py-3 text-sm hover:bg-white/10 disabled:opacity-50"
              >
                ← Back
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                disabled={busy}
                onClick={goNext}
                className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-black hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
              >
                Continue →
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={submit}
                className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-black hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
              >
                {busy
                  ? uploadStage || 'Uploading & submitting…'
                  : draftId
                  ? 'Retry submission'
                  : 'Submit release for review →'}
              </button>
            )}
          </div>
        </div>

        {/* Single shared Create Artist Profile modal */}
        {showArtist && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-release-artist-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="fpp-glass-card w-full max-w-lg rounded-3xl p-6 shadow-2xl animate-fade-up">
              <div className="mb-4 flex items-center justify-between">
                <h4 id="new-release-artist-modal" className="text-lg font-semibold">
                  Create artist profile
                </h4>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowArtist(false)}
                  className="rounded-xl border border-white/15 p-2 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3">
                <input
                  className={field}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder="Artist or group name"
                />
                <input
                  className={field}
                  value={spotify}
                  onChange={(e) => setSpotify(e.target.value)}
                  placeholder="Spotify artist URL (optional)"
                />
                <input
                  className={field}
                  value={apple}
                  onChange={(e) => setApple(e.target.value)}
                  placeholder="Apple Music artist URL (optional)"
                />
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <p className="text-xs text-zinc-400">
                  If the artist has no profile link yet, you can request each profile
                  separately.
                </p>
                {!spotify.trim() && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={requestSpotifyProfile}
                      onChange={(e) => setRequestSpotifyProfile(e.target.checked)}
                    />
                    Request a new Spotify artist profile
                  </label>
                )}
                {!apple.trim() && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={requestAppleProfile}
                      onChange={(e) => setRequestAppleProfile(e.target.checked)}
                    />
                    Request a new Apple Music artist profile
                  </label>
                )}
              </div>
              {artistMessage && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-amber-200"
                >
                  {artistMessage}
                </p>
              )}
              <button
                type="button"
                disabled={artistSaving}
                onClick={saveArtist}
                className="mt-4 w-full rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
              >
                {artistSaving ? 'Saving…' : 'Save artist profile'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
