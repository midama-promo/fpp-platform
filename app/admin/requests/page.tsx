'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import Loading from '../../../components/Loading';

type RequestData = { oac: any[]; takedowns: any[]; withdrawals: any[] };
type ModalState = { id: string; status: string; label: string } | null;

function payoutFields(value: string) {
  try { const data = JSON.parse(value || '{}'); return [['Account holder', data.accountName], ['Bank', data.bankName], ['Account number', data.accountNumber], ['Branch code', data.branchCode], ['Country', data.country]].filter((item) => String(item[1] || '').trim()); } catch { return [['Payout details', value || 'Not available']]; }
}

export default function Requests() {
  const [data, setData] = useState<RequestData>({ oac: [], takedowns: [], withdrawals: [] });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [modalNote, setModalNote] = useState('');

  async function load() {
    const response = await fetch('/api/admin/requests', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load requests.');
    setData(result);
  }

  useEffect(() => {
    load()
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  function openStatusModal(id: string, status: string) {
    setModalNote('');
    setModal({
      id,
      status,
      label:
        status === 'IN_PROCESS'
          ? 'PROCESSING'
          : status === 'COMPLETED'
            ? 'APPROVED'
            : status,
    });
  }

  async function confirmUpdate() {
    if (!modal) return;
    if (modal.status === 'REJECTED' && !modalNote.trim()) {
      setMessage('A rejection reason is required.');
      return;
    }

    const { id, status } = modal;
    setBusy(id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, adminNote: modalNote.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update request.');
      setModal(null);
      setModalNote('');
      await load();
      setMessage('Request status updated.');
    } catch (error: any) {
      setMessage(error.message || 'Could not update request.');
    } finally {
      setBusy(null);
    }
  }

  async function uploadProof(withdrawalId: string, file: File) {
    setBusy(withdrawalId);
    setMessage('');
    try {
      const initResponse = await fetch('/api/admin/withdrawals/proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          withdrawalId,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        }),
      });
      const init = await initResponse.json();
      if (!initResponse.ok) throw new Error(init.error || 'Could not prepare proof upload.');

      const put = await fetch(init.uploadUrl, {
        method: 'PUT',
        headers: init.headers,
        body: file,
      });
      if (!put.ok) throw new Error('Could not upload proof file to storage.');

      const completeResponse = await fetch('/api/admin/withdrawals/proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ withdrawalId, objectKey: init.objectKey }),
      });
      const complete = await completeResponse.json();
      if (!completeResponse.ok) throw new Error(complete.error || 'Could not save payment proof.');

      setMessage('Payment proof uploaded.');
      await load();
    } catch (error: any) {
      setMessage(error.message || 'Payment proof upload failed.');
    } finally {
      setBusy(null);
    }
  }

  function renderSection(title: string, items: any[], kind: 'OAC' | 'Takedown' | 'Withdrawal') {
    return (
      <section className="mt-8">
        <h2 className="text-xl font-semibold">
          {title} ({items.length})
        </h2>
        {items.length === 0 ? (
          <p className="fpp-glass-card mt-3 rounded-2xl p-5 text-sm text-zinc-500">
            No {title.toLowerCase()} yet.
          </p>
        ) : (
          items.map((item) => (
            <article key={item.id} className="fpp-glass-card mt-3 rounded-2xl p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div className="font-medium">
                  {item.email} · {item.name || 'Client'}
                </div>
                <span className="text-xs font-medium text-zinc-400">
                  {(item.status || 'REQUESTED') === 'SUBMITTED'
                    ? 'PENDING'
                    : (item.status || 'REQUESTED') === 'IN_PROCESS'
                      ? 'PROCESSING'
                      : (item.status || 'REQUESTED') === 'COMPLETED'
                        ? (kind === 'Takedown' ? 'COMPLETED' : 'APPROVED')
                        : item.status || 'REQUESTED'}
                </span>
              </div>
              <p className="mt-2 break-all text-sm text-zinc-400">
                {kind === 'OAC'
                  ? item.mainChannelUrl
                  : kind === 'Takedown'
                    ? `${item.releaseTitle}: ${item.reason}`
                    : `${item.currency} ${item.amount} · ${item.payoutName} · ${item.payoutMethod}`}
              </p>
              {kind === 'Takedown' && <p className="mt-2 text-xs text-amber-200">Release status: {String(item.releaseStatus || '').replaceAll('_', ' ')}</p>}
              {kind === 'OAC' && (
                <p className="mt-1 text-xs text-zinc-500">
                  Main channel subscribers: {item.followerCount} · Topic channels:{' '}
                  {(item.topicChannelUrls || []).join(', ')}
                </p>
              )}
              {kind === 'Withdrawal' && (
                <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-4 text-sm">
                  <p className="font-semibold">Payout details (decrypted for admin only)</p>
                  <p className="mt-1 whitespace-pre-wrap break-all font-mono text-xs text-zinc-300">
                    {payoutFields(item.payoutDetails).map(([label, value]) => `${label}: ${value}`).join('\n')}
                  </p>
                  <p className="mt-2 text-xs text-zinc-500">
                    Payment proof: {item.proofAssetKey ? 'Uploaded' : 'Not uploaded'}
                  </p>
                  {item.proofUrl && (
                    <a
                      href={item.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-xs underline"
                    >
                      View payment proof
                    </a>
                  )}
                  <label className="mt-3 block text-xs text-zinc-400">
                    Upload payment proof (PDF, JPG, PNG or WebP; max 20 MB)
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="mt-2 block w-full"
                      disabled={busy === item.id}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadProof(item.id, file);
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              )}
              {item.adminNote && (
                <p className="mt-2 text-sm text-amber-300">Admin note: {item.adminNote}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {(kind === 'Withdrawal'
                  ? (item.status === 'PENDING' ? ['PROCESSING', 'REJECTED'] : item.status === 'PROCESSING' ? ['COMPLETED', 'REJECTED'] : [])
                  : kind === 'Takedown'
                    ? (item.status === 'SUBMITTED' ? ['IN_PROCESS', 'REJECTED'] : item.status === 'IN_PROCESS' ? ['COMPLETED'] : [])
                    : (item.status === 'SUBMITTED' ? ['IN_PROCESS', 'REJECTED'] : item.status === 'IN_PROCESS' ? ['COMPLETED', 'REJECTED'] : [])
                ).map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={busy === item.id}
                    onClick={() => openStatusModal(item.id, status)}
                    className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium hover:bg-white/10 disabled:opacity-50"
                  >
                    {status === 'IN_PROCESS'
                      ? 'PROCESSING'
                      : status === 'COMPLETED'
                        ? 'APPROVED'
                        : status}
                  </button>
                ))}
              </div>
            </article>
          ))
        )}
      </section>
    );
  }

  return (
    <main className="min-h-screen px-5 py-8 md:px-10">
      <div className="mx-auto max-w-5xl animate-fade-up">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Admin dashboard
        </Link>
        <h1 className="mt-7 text-3xl font-bold tracking-tight">
          Service requests & payouts
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Process OAC requests, takedowns and manual bank transfer withdrawals. No automated Wise integration is connected.
        </p>
        {message && (
          <p role="status" className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-300">
            {message}
          </p>
        )}
        {loading ? (
          <Loading label="Loading service requests…" />
        ) : (
          <>
            {renderSection('OAC requests', data.oac || [], 'OAC')}
            {renderSection('Takedown requests', data.takedowns || [], 'Takedown')}
            {renderSection('Withdrawal requests', data.withdrawals || [], 'Withdrawal')}
          </>
        )}
      </div>

      {/* Accessible Frosted Modal replacing window.prompt */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-modal-title"
        >
          <div className="fpp-glass-card w-full max-w-md rounded-2xl p-6 animate-fade-up">
            <div className="flex items-center justify-between">
              <h3 id="request-modal-title" className="text-lg font-semibold">
                Set status to {modal.label}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="mt-4 block text-sm text-zinc-300">
              {modal.status === 'REJECTED'
                ? 'Rejection reason (required)'
                : 'Optional note for client'}
              <textarea
                rows={4}
                value={modalNote}
                onChange={(e) => setModalNote(e.target.value)}
                placeholder={
                  modal.status === 'REJECTED'
                    ? 'Explain why this request was rejected…'
                    : 'Add an optional update for the client…'
                }
                className="mt-2 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm outline-none focus:border-white/40"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy === modal.id}
                onClick={confirmUpdate}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-50"
              >
                {busy === modal.id ? 'Updating…' : 'Confirm update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
