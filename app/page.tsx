import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, AudioLines, ShieldCheck, Disc3, Headphones, Wallet } from 'lucide-react';
const features = [
  { icon: AudioLines, title: 'Audio releases', text: 'Submit singles, EPs and albums with track-by-track metadata, credits and artwork.' },
  { icon: Disc3, title: 'Release catalogue', text: 'Follow review, corrections, processing and delivery from one dashboard.' },
  { icon: Wallet, title: 'Royalties & withdrawals', text: 'View assigned royalty balances and track withdrawal requests.' },
  { icon: ShieldCheck, title: 'Rights & protection', text: 'Manage content protection preferences and artist service requests.' },
  { icon: Headphones, title: 'Artist profiles', text: 'Save artist profiles and reuse them across future submissions.' },
];
export default function Home() { return <main className="min-h-screen overflow-hidden">
  <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
    <Link href="/" className="flex items-center gap-3"><Image src="/fpp-logo.webp" alt="FPP logo" width={54} height={54} className="h-12 w-12 object-contain"/><span className="text-sm font-bold tracking-[.22em]">FPP <span className="text-zinc-500">/ MID-AMA PROMO</span></span></Link>
    <Link href="/login" className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold transition hover:bg-white hover:text-black">Client sign in <ArrowUpRight className="ml-2 inline h-4 w-4"/></Link>
  </header>
  <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-24 pt-16 lg:grid-cols-[1.1fr_.9fr] lg:px-10 lg:pt-24">
    <div><div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-xs tracking-wide text-zinc-300"><span className="h-2 w-2 rounded-full bg-emerald-400"/> MID-AMA PROMO · ARTIST PORTAL</div>
      <h1 className="max-w-3xl text-5xl font-black leading-[1.02] tracking-[-.055em] sm:text-6xl lg:text-7xl">Your music.<br/><span className="text-zinc-500">Moving forward.</span></h1>
      <p className="mt-7 max-w-xl text-lg leading-8 text-zinc-400">Further Processing Project is the release submission and catalogue portal for Mid-Ama Promo artists. Submit music, follow progress and manage your releases in one place.</p>
      <div className="mt-9 flex flex-wrap gap-3"><Link href="/login" className="rounded-full bg-white px-7 py-3.5 text-sm font-bold text-black transition hover:scale-[1.02]">Access your account <ArrowUpRight className="ml-2 inline h-4 w-4"/></Link><a href="#features" className="rounded-full border border-white/15 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-white/5">Explore FPP</a></div>
      <p className="mt-5 text-xs text-zinc-600">Access is invitation-based. Contact Mid-Ama Promo if you need assistance.</p>
    </div>
    <div className="relative mx-auto flex aspect-square w-full max-w-[470px] items-center justify-center rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_50%_45%,#252a33_0%,#111318_48%,#090a0c_75%)] p-12 shadow-2xl shadow-black"><div className="absolute inset-5 rounded-[1.5rem] border border-white/[.06]"/><Image src="/fpp-logo.webp" alt="Further Processing Project" width={600} height={600} priority className="relative z-10 h-full w-full object-contain drop-shadow-[0_20px_40px_rgba(255,255,255,.12)]"/><div className="absolute bottom-8 text-[10px] tracking-[.5em] text-zinc-500">FURTHER PROCESSING PROJECT</div></div>
  </section>
  <section id="features" className="border-t border-white/10 bg-[#0d0f12] px-6 py-20 lg:px-10"><div className="mx-auto max-w-7xl"><p className="text-xs font-bold tracking-[.3em] text-zinc-500">THE FPP WORKSPACE</p><h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Everything around your release.</h2><p className="mt-4 max-w-2xl text-zinc-400">A single place to submit, review and manage your music catalogue.</p><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border border-white/10 bg-white/[.025] p-6 transition hover:-translate-y-1 hover:border-white/25"><Icon className="h-6 w-6 text-zinc-200"/><h3 className="mt-6 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-zinc-500">{text}</p></article>)}</div></div></section>
  <footer className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between lg:px-10"><span>© {new Date().getFullYear()} Mid-Ama Promo. All rights reserved.</span><span>Further Processing Project · FPP</span></footer>
</main>; }
