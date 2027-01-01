'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Landmark, CreditCard, TrendingUp, ArrowDownToLine, ShieldCheck } from 'lucide-react';
import Loading from '../../../components/Loading';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm outline-none focus:border-white/40';

export default function Royalties() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [country, setCountry] = useState('South Africa');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch('/api/royalties', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Could not load royalties.');
    setData(result);
  }

  useEffect(() => {
    load()
      .catch((error) => {
        setMsg(error.message);
        setMsgTone('error');
      })
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const response = await fetch('/api/royalties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(amount),
          payoutName: accountName,
          payoutMethod: 'Bank transfer',
          payoutDetails: JSON.stringify({
            accountName,
            bankName,
            accountNumber,
            branchCode,
            swiftCode,
            country,
          }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not submit withdrawal request.');
      setMsg('Withdrawal request submitted. You can track its status below.');
      setMsgTone('ok');
      setAmount('');
      setAccountName('');
      setBankName('');
      setAccountNumber('');
      setBranchCode('');
      setSwiftCode('');
      await load();
    } catch (error: any) {
      setMsg(error.message);
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  const money = (v: any) =>
    Number(v || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  return (
    <main className="min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <div className="mt-7">
          <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-500">
            Financial overview
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight">
            Royalties &amp; withdrawals
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Review the earnings reported for your live releases and track your bank transfer requests below.
          </p>
        </div>

        {loading ? (
          <Loading label="Loading royalty balances…" />
        ) : (
          <>
            <section className="mt-7 grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
              <div className="fpp-royalty-card relative isolate min-h-[250px] overflow-hidden rounded-[28px] border border-white/15 p-6 shadow-2xl md:p-8">
                <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-sky-300/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-72 w-72 rounded-full bg-indigo-400/15 blur-3xl" />
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-white/60">
                      <span className="grid h-8 w-8 place-items-center rounded-xl border border-white/15 bg-white/10"><CreditCard className="h-4 w-4" /></span>
                      FPP royalty account
                    </div>
                    <p className="mt-7 text-xs font-medium uppercase tracking-[0.2em] text-white/65">Available balance</p>
                    <div className="mt-2 break-words text-4xl font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-5xl md:text-6xl">
                      {money(data?.balance)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/15 bg-white/10 p-3 text-white/85 shadow-inner backdrop-blur-xl">
                    <Landmark className="h-6 w-6" />
                  </div>
                </div>
                <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-4">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.25em] text-white/45">Account holder</p>
                    <p className="mt-1 text-sm font-semibold tracking-wide text-white/90">MID-AMA PROMO · ARTIST ROYALTIES</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-white/55">
                    <ShieldCheck className="h-4 w-4" /> Account records
                  </div>
                </div>
                <div className="pointer-events-none absolute bottom-8 right-8 h-12 w-16 rounded-xl border border-white/10 bg-white/[0.06] opacity-70" />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <div className="fpp-glass-card flex min-h-[112px] items-center justify-between gap-4 rounded-2xl p-5">
                  <div>
                    <div className="text-xs font-medium text-zinc-500">Total earned</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums md:text-3xl">{money(data?.totalEarned)}</div>
                  </div>
                  <div className="rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-3 text-emerald-200"><TrendingUp className="h-5 w-5" /></div>
                </div>
                <div className="fpp-glass-card flex min-h-[112px] items-center justify-between gap-4 rounded-2xl p-5">
                  <div>
                    <div className="text-xs font-medium text-zinc-500">Withdrawn / reserved</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums md:text-3xl">{money(data?.totalWithdrawn)}</div>
                  </div>
                  <div className="rounded-xl border border-sky-300/20 bg-sky-300/10 p-3 text-sky-200"><ArrowDownToLine className="h-5 w-5" /></div>
                </div>
                <div className="fpp-glass-card flex min-h-[112px] items-center justify-between gap-4 rounded-2xl p-5 sm:col-span-2 lg:col-span-1">
                  <div>
                    <div className="text-xs font-medium text-zinc-500">Total streams across live releases</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums md:text-3xl">
                      {Number((data?.releases || []).reduce((sum: number, release: any) => sum + Number(release.streamCount || 0), 0)).toLocaleString('en-US')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-violet-300/20 bg-violet-300/10 p-3 text-violet-200"><TrendingUp className="h-5 w-5" /></div>
                </div>
              </div>
            </section>
            <section className="mt-8">
              <h2 className="text-xl font-semibold">Earnings by release</h2>
              {(data?.releases || []).length === 0 ? (
                <p className="fpp-glass-card mt-3 rounded-2xl p-6 text-sm text-zinc-400">
                  Royalties will appear here once a release is live and Mid-Ama Promo has
                  recorded earnings.
                </p>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {data.releases.map((r: any) => (
                    <article key={r.id} className="fpp-glass-card rounded-2xl p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                            {r.type}
                          </div>
                          <h3 className="mt-2 truncate font-semibold">{r.title}</h3>
                          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-300 tabular-nums">
                            <TrendingUp className="h-4 w-4 text-sky-300" />
                            {Number(r.streamCount || 0).toLocaleString()} streams
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-500">
                            Reported release earnings
                          </p>
                        </div>
                        <div className="text-right text-2xl font-extrabold tabular-nums sm:text-3xl">
                          {money(r.royaltyCount)}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <form
              onSubmit={submit}
              className="fpp-glass-card mt-8 grid gap-3.5 rounded-2xl p-6"
            >
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-sky-300" />
                <h2 className="text-lg font-semibold">Request a bank transfer</h2>
              </div>
              <p className="text-xs text-zinc-400">
                Enter your bank account details only. Never enter full card numbers, PINs or CVVs.
              </p>
              <input
                required
                type="number"
                min="10"
                max={data?.balance || 0}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Amount (USD) — minimum $10"
                className={`${inputClass} tabular-nums`}
              />
              <p className="text-xs text-zinc-400">Minimum withdrawal: $10.00 USD. Your available balance must cover the requested amount.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  placeholder="Account holder's legal name"
                  className={inputClass}
                />
                <input
                  required
                  value={bankName}
                  onChange={(event) => setBankName(event.target.value)}
                  placeholder="Bank name"
                  className={inputClass}
                />
                <input
                  required
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value)}
                  placeholder="Bank account number"
                  className={inputClass}
                />
                <input
                  required
                  value={branchCode}
                  onChange={(event) => setBranchCode(event.target.value)}
                  placeholder="Branch / routing code"
                  className={inputClass}
                />
                <input
                  value={swiftCode}
                  onChange={(event) => setSwiftCode(event.target.value)}
                  placeholder="SWIFT / BIC (if applicable)"
                  className={inputClass}
                />
                <input
                  required
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  placeholder="Bank country"
                  className={inputClass}
                />
              </div>
              <p className="text-xs text-amber-300">
                Check every bank detail carefully. Incorrect details may result in funds
                being sent to the wrong account and may not be recoverable. Your submitted
                details are encrypted before storage. Do not enter card numbers, PINs or
                CVVs.
              </p>
              <button
                disabled={
                  busy || !Number.isFinite(Number(amount)) || Number(amount) < 10 || Number(amount) > Number(data?.balance || 0)
                }
                className="rounded-xl bg-white p-3 text-sm font-semibold text-black disabled:opacity-50"
              >
                {busy ? 'Submitting…' : 'Request withdrawal'}
              </button>
              {msg && (
                <p
                  role="status"
                  className={`rounded-xl border p-3.5 text-sm ${
                    msgTone === 'ok'
                      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                      : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
                  }`}
                >
                  {msg}
                </p>
              )}
            </form>

            <section className="mt-8">
              <h2 className="text-xl font-semibold">Withdrawal history</h2>
              {(data?.withdrawals || []).length === 0 ? (
                <p className="fpp-glass-card mt-3 rounded-2xl p-6 text-sm text-zinc-500">
                  No withdrawal requests yet.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {data.withdrawals.map((withdrawal: any) => (
                    <div
                      key={withdrawal.id}
                      className="fpp-glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
                    >
                      <div>
                        <b className="tabular-nums">
                          {money(withdrawal.amount)} {withdrawal.currency}
                        </b>
                        <p className="text-xs text-zinc-500 tabular-nums">
                          {withdrawal.payoutMethod} ·{' '}
                          {new Date(withdrawal.createdAt).toLocaleDateString()}
                        </p>
                        {withdrawal.adminNote && (
                          <p className="mt-1 text-sm text-amber-300">
                            {withdrawal.adminNote}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold">
                          {String(withdrawal.status).replaceAll('_', ' ')}
                        </span>
                        {withdrawal.status === 'COMPLETED' && withdrawal.proofAssetKey && (
                          <a
                            href={`/api/withdrawals/proof?withdrawalId=${encodeURIComponent(withdrawal.id)}`}
                            className="text-xs font-semibold text-sky-300 underline underline-offset-4 hover:text-sky-200"
                          >
                            Download proof of payment
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
