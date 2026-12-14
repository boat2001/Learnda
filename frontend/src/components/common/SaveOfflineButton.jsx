import { useState } from 'react';
import { pinOfflineContent, offlineOwner } from '../../services/offlineStore';

export default function SaveOfflineButton({ content, id }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  if (!content || !id || String(id).startsWith('draft-')) return null;
  const save = async () => {
    setStatus('saving'); setError('');
    try {
      await pinOfflineContent(offlineOwner(), id, { success: true, content });
      if ('serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.() && !import.meta.env.DEV) {
        let readyTimeout;
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) => { readyTimeout = setTimeout(() => reject(new Error('Offline app files are not ready yet. Reload once, then try Save again.')), 12000); }),
        ]).finally(() => clearTimeout(readyTimeout));
        const worker = registration?.active;
        if (worker) await new Promise((resolve, reject) => {
          const channel = new MessageChannel();
          const timer = setTimeout(() => reject(new Error('The lesson is saved, but its app files are still downloading. Try Save again before going offline.')), 90000);
          channel.port1.onmessage = ({ data }) => { clearTimeout(timer); data.ok ? resolve() : reject(new Error('App files could not finish downloading. Please try Save again.')); };
          worker.postMessage({ type: 'CACHE_LEARNING_SHELL' }, [channel.port2]);
        });
      }
      setStatus('saved');
    } catch (err) { setStatus(''); setError(err.message || 'Could not save this lesson.'); }
  };
  return <span className="offline-save">
    <button type="button" className="lp-hud" onClick={save} disabled={status === 'saving'} aria-label="Save this lesson for offline learning">{status === 'saving' ? 'Saving…' : status === 'saved' ? '✓ Saved offline' : '↓ Save offline'}</button>
    {error && <span role="alert" className="offline-save__error">{error}</span>}
  </span>;
}
