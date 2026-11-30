import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { Language } from '../types/editor';

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-md"
    >
      <WifiOff className="h-4 w-4 text-amber-700 shrink-0" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড · লোকাল স্বাক্ষর ও অটো রিমুভ কাজ করবে (ক্লাউড এআই ছাড়া)'
          : 'Offline Mode · Local Signature & Auto removal work offline (Cloud AI requires internet)'}
      </span>
    </div>
  );
};
