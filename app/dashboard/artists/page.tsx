'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import Loading from '../../../components/Loading';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm outline-none focus:border-white/40';

export default function Artists() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Create form
  const [name, setName] = useState('');
  const [spotify, setSpotify] = useState('');
  const [apple, setApple] = useState('');
  const [requestSpotify, setRequestSpotify] = useState(false);
  const [requestApple, setRequestApple] = useState(false);

  // Edit form
  const [editing, setEditing] = useState<any>(null);
  const [editName, setEditName] = useState('');
  const [editSpotify, setEditSpotify] = useState('');
  const [editApple, setEditApple] = useState('');
  const [other, setOther] = useState<{ label: string; url: string }[]>([]);

  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');

  const showMsg = (text: string, tone: 'ok' | 'error') => {
    setMsg(text);
    setMsgTone(tone);
  };

  async function load() {
    const r = await fetch('/api/artists', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Could not load artist profiles.');
    setItems(j.artists || []);
  }

  useEffect(() => {
    load()
      .catch((e) => showMsg(e.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setMsg('');
    try {
      const profileRequestServices = [
        ...(requestSpotify && !spotify.trim() ? ['SPOTIFY'] : []),
        ...(requestApple && !apple.trim() ? ['APPLE_MUSIC'] : []),
      ];
      const r = await fetch('/api/artists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          spotifyUrl: spotify.trim(),
          appleMusicUrl: apple.trim(),
          profileRequest: profileRequestServices.length > 0,
          profileRequestServices,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw Error(j.error || 'Could not save artist profile.');
      setName('');
      setSpotify('');
      setApple('');
      setRequestSpotify(false);
      setRequestApple(false);
      await load();
      showMsg('Artist profile saved and ready for your releases.', 'ok');
    } catch (err: any) {
      showMsg(err.message || 'Could not save artist profile.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function begin(a: any) {
    setEditing(a);
    setEditName(a.name || '');
    setEditSpotify(a.spotifyUrl || '');
    setEditApple(a.appleMusicUrl || '');
    setOther(Array.isArray(a.otherLinks) ? a.otherLinks : []);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/artists', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          name: editName.trim(),
          spotifyUrl: editSpotify.trim(),
          appleMusicUrl: editApple.trim(),
          otherLinks: other.filter((x) => x.url.trim()),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw Error(j.error || 'Could not update artist profile.');
      setEditing(null);
      await load();
      showMsg('Artist profile updated.', 'ok');
    } catch (err: any) {
      showMsg(err.message || 'Could not update artist profile.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <div className="mt-7">
          <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-500">
            Artist profiles
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Your artist profiles</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Create, manage and reuse saved profiles for both primary and featured artists
            across your releases.
          </p>
        </div>

        {/* Shared Create Artist Profile form */}
        <form onSubmit={create} className="fpp-glass-card mt-7 grid gap-3.5 rounded-2xl p-6">
          <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
            <UserPlus className="h-4 w-4 text-sky-300" />
            Create artist profile
          </h2>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Artist or group name"
            className={inputClass}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={spotify}
              onChange={(e) => setSpotify(e.target.value)}
              placeholder="Spotify artist URL (optional)"
              className={inputClass}
            />
            <input
              value={apple}
              onChange={(e) => setApple(e.target.value)}
              placeholder="Apple Music artist URL (optional)"
              className={inputClass}
            />
          </div>
          {(!spotify.trim() || !apple.trim()) && (
            <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3.5 text-sm">
              <p className="text-xs text-zinc-400">
                Missing a streaming profile link? Request a new profile separately:
              </p>
              {!spotify.trim() && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={requestSpotify}
                    onChange={(e) => setRequestSpotify(e.target.checked)}
                  />
                  Request a new Spotify artist profile
                </label>
              )}
              {!apple.trim() && (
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
          )}
          <button
            disabled={busy}
            className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save artist profile'}
          </button>
        </form>

        {/* Edit existing profile */}
        {editing && (
          <form
            onSubmit={save}
            className="fpp-glass-card mt-5 grid gap-3.5 rounded-2xl border border-sky-400/35 p-6 animate-fade-up"
          >
            <h2 className="text-lg font-semibold">Edit {editing.name}</h2>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Artist name"
              className={inputClass}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={editSpotify}
                onChange={(e) => setEditSpotify(e.target.value)}
                placeholder="Spotify artist URL"
                className={inputClass}
              />
              <input
                value={editApple}
                onChange={(e) => setEditApple(e.target.value)}
                placeholder="Apple Music artist URL"
                className={inputClass}
              />
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium">Other artist links</span>
                <button
                  type="button"
                  onClick={() => setOther((v) => [...v, { label: '', url: '' }])}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add link
                </button>
              </div>
              {other.map((x, i) => (
                <div key={i} className="mb-2 flex gap-2">
                  <input
                    value={x.label}
                    onChange={(e) =>
                      setOther((v) =>
                        v.map((y, n) => (n === i ? { ...y, label: e.target.value } : y))
                      )
                    }
                    placeholder="Platform name"
                    className={inputClass}
                  />
                  <input
                    type="url"
                    value={x.url}
                    onChange={(e) =>
                      setOther((v) =>
                        v.map((y, n) => (n === i ? { ...y, url: e.target.value } : y))
                      )
                    }
                    placeholder="https://…"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    aria-label="Remove link"
                    onClick={() => setOther((v) => v.filter((_, n) => n !== i))}
                    className="rounded-xl border border-white/10 px-3 text-rose-300 hover:bg-rose-400/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy}
                className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-white/15 px-5 py-2.5 text-sm hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {msg && (
          <p
            role="status"
            className={`mt-4 rounded-xl border p-3.5 text-sm ${
              msgTone === 'ok'
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
            }`}
          >
            {msg}
          </p>
        )}

        {loading ? (
          <Loading label="Loading artist profiles…" />
        ) : items.length === 0 ? (
          <div className="fpp-glass-card mt-6 rounded-2xl p-8 text-center text-sm text-zinc-400">
            No saved artist profiles yet. Create your first artist profile above.
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {items.map((a) => (
              <article key={a.id} className="fpp-glass-card rounded-2xl p-5 animate-fade-up">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{a.name}</h3>
                      {a.profileRequest && (
                        <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          Profile request:{' '}
                          {(a.profileRequestStatus || 'SUBMITTED').replaceAll('_', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-400">
                      {a.spotifyUrl ? (
                        <a
                          href={a.spotifyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline hover:text-white"
                        >
                          Spotify
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span>No Spotify link</span>
                      )}
                      {a.appleMusicUrl ? (
                        <a
                          href={a.appleMusicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline hover:text-white"
                        >
                          Apple Music
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span>No Apple Music link</span>
                      )}
                    </div>
                    {(a.otherLinks || []).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-3">
                        {a.otherLinks.map((x: any, i: number) => (
                          <a
                            key={i}
                            href={x.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs underline text-sky-300"
                          >
                            {x.label || 'Artist link'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => begin(a)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium hover:bg-white/10"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit profile
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
