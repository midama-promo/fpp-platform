import type { Metadata } from 'next';
import './globals.css';
import ThemeToggle from '../components/ThemeToggle';
import MotionEffects from '../components/MotionEffects';
export const metadata: Metadata = {
  metadataBase: new URL('https://fpp.midamapromo.co.za'),
  title: 'FPP — Further Processing Project',
  description: 'Release management and music submission portal by Mid-Ama Promo.',
  icons: { icon: '/favicon.png', shortcut: '/favicon.png', apple: '/apple-touch-icon.png' },
  openGraph: { title: 'FPP — Further Processing Project', description: 'Release management and music submission portal by Mid-Ama Promo.', images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FPP — Further Processing Project' }] },
  twitter: { card: 'summary_large_image', title: 'FPP — Further Processing Project', description: 'Release management and music submission portal by Mid-Ama Promo.', images: ['/og-image.png'] },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}<MotionEffects /><ThemeToggle /></body></html>; }
