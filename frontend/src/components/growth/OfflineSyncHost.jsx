import { useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { watchNetwork } from '../../platform';
import { syncLearning } from '../../services/learningSync';
import { prepareAppForOffline, resumeDownloads } from '../../services/offlineAhead';

// Keeps offline learning working with no buttons: syncs work done offline,
// prepares the app's screens for offline use, and resumes lesson downloads
// when the connection comes back.
export default function OfflineSyncHost() {
  const { user } = useAuth();
  useEffect(() => {
    if (!user?.id) return undefined;
    const sync = () => { if (!document.hidden) void syncLearning().catch(() => undefined); };
    const connected = (online) => {
      if (!online) return;
      void syncLearning({ force: true }).catch(() => undefined);
      resumeDownloads();
      prepareAppForOffline();
    };
    const stop = watchNetwork(connected);
    const timer = setInterval(sync, 30000);
    window.addEventListener('learnda:app-resumed', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    prepareAppForOffline();
    return () => { stop(); clearInterval(timer); window.removeEventListener('learnda:app-resumed', sync); document.removeEventListener('visibilitychange', sync); };
  }, [user?.id]);
  return null;
}
