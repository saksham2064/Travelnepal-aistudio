'use client';

import dynamic from 'next/dynamic';

const NepalCompanionApp = dynamic(() => import('../components/NepalCompanionApp'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
      Loading Nepal AI Travel Companion...
    </div>
  ),
});

export default function HomePage() {
  return <NepalCompanionApp />;
}
