import type { ReactNode } from 'react';
import ImpersonationBanner from '../../components/ImpersonationBanner';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fpp-workspace min-h-screen">
      <ImpersonationBanner />
      {children}
    </div>
  );
}
