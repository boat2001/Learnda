// Tells people plainly when the connection drops and when it is back, the
// same way on the app, the installed app and the website.
import { useEffect, useRef, useState } from 'react';
import { isOnline, watchNetwork, haptic } from '../../platform';
import './NetworkBanner.css';

const BACK_MS = 2600;

export default function NetworkBanner() {
  const [state, setState] = useState('online'); // online | offline | back
  const wasOffline = useRef(false);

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

  if (state === 'online') return null;
  return (
    <div className={`net-banner net-banner--${state}`} role="status" aria-live="polite">
      {state === 'offline'
        ? <>📡 You’re offline. Pages you opened still work; we’ll catch up when you’re back.</>
        : <>✅ Back online</>}
    </div>
  );
}
