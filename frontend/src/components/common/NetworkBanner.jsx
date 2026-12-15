// Tells people plainly when the connection drops and when it is back, the
// same way on the app, the installed app and the website.
import { useEffect, useRef, useState } from 'react';
import { isOnline, watchNetwork, haptic } from '../../platform';
import { Link } from 'react-router-dom';
import { pendingLearning, OFFLINE_EVENT } from '../../services/offlineStore';
import './NetworkBanner.css';

const BACK_MS = 2600;

export default function NetworkBanner() {
  const [state, setState] = useState('online'); // online | offline | back
  const wasOffline = useRef(false);
  const [pending, setPending] = useState(0);
  const [storageError, setStorageError] = useState('');

  useEffect(() => {
    let live = true;
    const load = () => pendingLearning().then((events) => { if (live) setPending(events.length); }).catch(() => undefined);
    void load();
    window.addEventListener(OFFLINE_EVENT, load);
    const showError = (event) => setStorageError(event.detail?.message || 'Could not save learning on this device.');
    window.addEventListener('learnda:offline-error', showError);
    return () => { live = false; window.removeEventListener(OFFLINE_EVENT, load); window.removeEventListener('learnda:offline-error', showError); };
  }, []);

  useEffect(() => {
    let timer;
    const apply = (online) => {
      clearTimeout(timer);
      if (!online) {
        wasOffline.current = true;
        setState('offline');
        haptic('warning');
        return;
      }
      if (wasOffline.current) {
        wasOffline.current = false;
        setState('back');
        timer = setTimeout(() => setState('online'), BACK_MS);
      }
    };
    isOnline().then((online) => { if (!online) apply(false); });
    const stop = watchNetwork(apply);
    return () => { stop(); clearTimeout(timer); };
  }, []);

  // Online, work waiting to sync is handled quietly in the background
  // (OfflineSyncHost), so there is nothing to show or press.
  if (state === 'online' && !storageError) return null;
  return (
    <div className={`net-banner net-banner--${state}`} role="status" aria-live="polite">
      {storageError || (state === 'offline'
        ? <>📡 No internet, keep learning. <Link to="/offline">See what’s ready</Link>.{pending > 0 ? ' Your work is safe and will save when you’re back online.' : ''}</>
        : <>✅ Back online{pending > 0 ? '. Saving your work…' : ''}</>)}
    </div>
  );
}
