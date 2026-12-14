import { useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { watchNetwork } from '../../platform';
import { syncLearning } from '../../services/learningSync';

export default function OfflineSyncHost() {
  const { user } = useAuth();
  useEffect(() => {
    if (!user?.id) return undefined;
    const sync = () => { if (!document.hidden) void syncLearning().catch(() => undefined); };
    const connected = (online) => { if (online) void syncLearning({ force: true }).catch(() => undefined); };
    const stop = watchNetwork(connected);
    const timer = setInterval(sync, 30000);
    window.addEventListener('learnda:app-resumed', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => { stop(); clearInterval(timer); window.removeEventListener('learnda:app-resumed', sync); document.removeEventListener('visibilitychange', sync); };
  }, [user?.id]);
  return null;
}
