import React from 'react';
import { WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const OfflineBanner: React.FC = () => {
  const { isOnline, queuedCount } = useApp();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg border border-slate-700"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>
        Offline Mode — Saved destinations and itineraries remain available.
        {queuedCount > 0 ? ` ${queuedCount} report(s) queued to sync.` : ''}
      </span>
    </div>
  );
};
