'use client';

import { useEffect, useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';

/**
 * Persistent frosted banner shown across every /dashboard/* route whenever
 * an administrator is viewing the platform as a client.
 */
export default function ImpersonationBanner() {
  const [active, setActive] = useState(false);
  const [clientLabel, setClientLabel] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (!mounted || !data?.impersonating) return;
        setActive(true);
        setClientLabel(data.user?.name || data.user?.email || 'client account');
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  async function exitImpersonation() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/clients/impersonate/exit', {
        method: 'POST',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.redirect) {
          window.location.href = result.redirect;
          return;
        }
        throw new Error(result.error || 'Could not restore admin session.');
      }
      window.location.href = result.redirect || '/admin';
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not restore admin session.'
      );
      setBusy(false);
    }
  }

  if (!active) return null;

  return (
    <div
      role="region"
      aria-label="Administrator impersonation notice"
      className="sticky top-0 z-40 border-b border-amber-400/30 bg-amber-950/75 px-4 py-2.5 text-amber-100 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            Viewing as <strong>{clientLabel}</strong> · Administrator impersonation active
          </span>
        </div>
        <div className="flex items-center gap-3">
          {error && <span className="text-xs text-rose-300">{error}</span>}
          <button
            type="button"
            disabled={busy}
            onClick={exitImpersonation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-400/25 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? 'Exiting…' : 'Exit client view'}
          </button>
        </div>
      </div>
    </div>
  );
}
