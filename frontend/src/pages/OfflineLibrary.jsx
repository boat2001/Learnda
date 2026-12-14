import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { offlineLibrary, offlineOwner, pendingLearning, deleteOfflineRecord, OFFLINE_EVENT, dataSaverEnabled, setDataSaver, writeOfflineRecord } from '../services/offlineStore';
import { syncLearning } from '../services/learningSync';
import { useAuth } from '../hooks/useAuth';
import BeeAvatar from '../components/bee/BeeAvatar';
import LoadingBuddy from '../components/common/LoadingBuddy';
import usePageTitle from '../hooks/usePageTitle';
import './OfflineLibrary.css';

export default function OfflineLibrary() {
  usePageTitle('My offline school bag');
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingData, setSavingData] = useState(dataSaverEnabled);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const [saved, updates] = await Promise.all([offlineLibrary(offlineOwner()), pendingLearning(offlineOwner())]);
        if (live) { setItems(saved); setPending(updates); setError(''); }
      } catch { if (live) setError('Offline storage is unavailable. Check that your browser allows device storage.'); }
      finally { if (live) setLoading(false); }
    };
    void load();
    window.addEventListener(OFFLINE_EVENT, load);
    return () => { live = false; window.removeEventListener(OFFLINE_EVENT, load); };
  }, [user?.id]);
  const retry = async () => {
    setSyncing(true); setError('');
    try {
      for (const event of pending) if (event.blocked) await writeOfflineRecord({ ...event, blocked: false, nextAttemptAt: 0 });
      await syncLearning({ force: true });
    } catch { setError('Your work is still saved here. We will try again when the connection improves.'); }
    finally { setSyncing(false); }
  };
  return <section className="offline-page">
    <header className="offline-hero"><BeeAvatar size={76} mood="happy" /><div><h1>My offline school bag</h1><p>Save a little now. Learn anywhere later.</p></div></header>
    <section className="offline-options">
      <label><input type="checkbox" checked={savingData} onChange={(event) => { setDataSaver(event.target.checked); setSavingData(event.target.checked); }} /><span><strong>Use less data</strong><small>Less preloading, fewer background requests, and your device’s voice for reading aloud.</small></span></label>
      <p>Save lessons and practice from their menu. Text, questions and built-in diagrams work offline. External videos and images may need internet. Downloads work on mobile data and Wi-Fi.</p>
    </section>
    {pending.length > 0 && <div className="offline-sync" role="status"><span><strong>{pending.length} {pending.length === 1 ? 'update' : 'updates'} safely on this device</strong><small>{pending.some((item) => item.blocked) ? 'Some updates need attention. Reconnect and try syncing again.' : 'We will sync these automatically when you reconnect or reopen the app.'}</small></span><button type="button" onClick={retry} disabled={syncing || navigator.onLine === false}>{syncing ? 'Syncing…' : 'Sync now'}</button></div>}
    {error && <p role="alert">{error}</p>}
    {loading ? <LoadingBuddy label="Opening your school bag" /> : items.length ? <ul className="offline-grid">
      {items.map((item) => {
        const id = item.endpoint.split('/').pop();
        const practice = ['quiz', 'past_question', 'practice'].includes(item.contentType);
        return <li key={item.key} className="offline-card"><span aria-hidden="true">{practice ? '🧩' : '📖'}</span><strong>{item.title}</strong><small>{item.pinned ? 'Saved' : 'Recently opened'} · Text: {Math.max(1, Math.ceil(item.bytes / 1024))} KB</small><div><Link to={practice ? `/practice/session/${id}` : `/learn/lesson/${id}`}>Let’s {practice ? 'practise' : 'learn'}</Link><button type="button" onClick={() => deleteOfflineRecord(item.key).catch(() => setError('Could not remove that download.'))}>Remove download</button></div></li>;
      })}
    </ul> : <div className="offline-empty"><span aria-hidden="true">🎒</span><h2>Let’s pack your first lesson!</h2><p>Open a lesson or practice set, then choose Save offline in its menu.</p><Link to="/learn">Choose a lesson</Link></div>}
    <p className="offline-note">Saved lessons belong to the account that saved them on this device. Keep unsynced work safe: don’t clear app storage before it syncs. The web app may also need a small one-time download of its learning screens.</p>
  </section>;
}
