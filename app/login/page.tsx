'use client';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, LoaderCircle, Mail, ShieldCheck, Music2 } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function requestCode(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/auth/request-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Unable to send code');
      setSent(true); setMessage('If this email belongs to an active FPP account, a sign-in code has been sent.');
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  async function verify(e?: React.FormEvent) {
    e?.preventDefault(); setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/auth/verify-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Invalid code');
      window.location.href = d.redirect || '/dashboard';
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (sent && code.length === 6 && !busy) void verify(); }, [code, sent]);

  return (
    <main className="fpp-auth-layout">
      <section className="fpp-auth-visual">
        <div className="fpp-auth-visual-image" />
        <div className="fpp-auth-visual-overlay" />
        <Link href="/" className="fpp-auth-brand">
          <Image src="/fpp-logo.webp" alt="FPP" width={48} height={48} />
          <span><strong>FPP</strong><small>Mid-Ama Promo</small></span>
        </Link>
        <div className="fpp-auth-story">
          <span className="fpp-eyebrow"><Music2 size={15}/> MUSIC DISTRIBUTION WORKSPACE</span>
          <h1>Further Processing Project</h1>
          <p>One workspace for release submissions, catalogue coordination and label operations.</p>
          <div className="fpp-auth-facts">
            <div><small>SUBMISSIONS</small><strong>Audio only</strong></div>
            <div><small>WORKSPACES</small><strong>Client & Admin</strong></div>
            <div><small>ACCESS</small><strong>Invitation only</strong></div>
          </div>
        </div>
        <p className="fpp-auth-foot">Mid-Ama Promo · Release Management</p>
      </section>

      <section className="fpp-auth-main">
        <div className="fpp-auth-mobile-brand">
          <Image src="/fpp-logo.webp" alt="FPP" width={46} height={46}/>
          <span><strong>FPP</strong><small>Mid-Ama Promo</small></span>
        </div>
        <div className="fpp-auth-card">
          <Link href="/" className="fpp-back-link"><ArrowLeft size={15}/> Back to FPP</Link>
          <div className="fpp-auth-icon"><ShieldCheck size={22}/></div>
          <p className="fpp-eyebrow">SECURE ACCOUNT ACCESS</p>
          <h2>{sent ? 'Check your email' : 'Welcome to FPP'}</h2>
          <p className="fpp-auth-description">{sent ? `Enter the six-digit code sent to ${email}.` : 'Sign in with the email address invited by Mid-Ama Promo.'}</p>
          {!sent ? (
            <form onSubmit={requestCode} className="fpp-auth-form">
              <label htmlFor="fpp-email">Email address</label>
              <div className="fpp-input-wrap"><Mail size={17}/><input id="fpp-email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></div>
              <button disabled={busy} className="fpp-primary-button">{busy ? <LoaderCircle className="animate-spin" size={18}/> : <>Send sign-in code <ArrowRight size={17}/></>}</button>
            </form>
          ) : (
            <form onSubmit={verify} className="fpp-auth-form">
              <label htmlFor="fpp-code">6-digit verification code</label>
              <input id="fpp-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="000000" className="fpp-code-input"/>
              <button disabled={busy} className="fpp-primary-button">{busy ? <LoaderCircle className="animate-spin" size={18}/> : <>Verify and continue <ArrowRight size={17}/></>}</button>
              <button type="button" onClick={()=>{setSent(false);setCode('');setMessage('')}} className="fpp-secondary-button">Use another email</button>
            </form>
          )}
          {message && <p role="status" className="fpp-auth-message">{message}</p>}
          <div className="fpp-auth-note">FPP access is invitation-only. If you believe you should have an account, contact Mid-Ama Promo.</div>
        </div>
        <p className="fpp-auth-copyright">© Mid-Ama Promo · Further Processing Project</p>
      </section>
    </main>
  );
}
