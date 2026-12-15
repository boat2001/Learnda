// What a learner can open with no signal. Reached from the "You're offline"
// banner, not the menu: offline learning is automatic, so there is nothing to
// save or manage here. Lessons arrive on the device by themselves (see
// services/offlineAhead.js) and work done offline syncs by itself.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { offlineLibrary, offlineOwner, pendingLearning, OFFLINE_EVENT } from '../services/offlineStore';
import { useAuth } from '../hooks/useAuth';
import BeeAvatar from '../components/bee/BeeAvatar';
import { RowsSkeleton } from '../components/common/Skeletons';
import usePageTitle from '../hooks/usePageTitle';
import './OfflineLibrary.css';

const PRACTICE_TYPES = ['quiz', 'past_question', 'practice'];

export default function OfflineLibrary() {
  usePageTitle('Ready without internet');
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const [saved, updates] = await Promise.all([offlineLibrary(offlineOwner()), pendingLearning(offlineOwner())]);
        if (live) { setItems(saved); setPending(updates); setError(''); }
      } catch { if (live) setError('This browser is not letting Learnda keep lessons on the device. Check that site storage is allowed.'); }
      finally { if (live) setLoading(false); }
    };
    void load();
    window.addEventListener(OFFLINE_EVENT, load);
    return () => { live = false; window.removeEventListener(OFFLINE_EVENT, load); };
  }, [user?.id]);

  const lessons = items.filter((item) => !PRACTICE_TYPES.includes(item.contentType));
  const practice = items.filter((item) => PRACTICE_TYPES.includes(item.contentType));
  const card = (item, isPractice) => {
    const id = item.endpoint.split('/').pop();
    return <li key={item.key} className="offline-card">
      <span aria-hidden="true">{isPractice ? '🧩' : '📖'}</span>
      <strong>{item.title}</strong>
      <div><Link to={isPractice ? `/practice/session/${id}` : `/learn/lesson/${id}`}>{isPractice ? 'Let’s practise' : 'Let’s learn'}</Link></div>
    </li>;
  };

  return <section className="offline-page">
    <header className="offline-hero"><BeeAvatar size={76} mood="happy" /><div><h1>Ready without internet</h1><p>These are already on your device, so you can keep learning anywhere.</p></div></header>
    {pending.length > 0 && <div className="offline-sync" role="status"><span><strong>Your work is safe on this device</strong><small>{pending.some((item) => item.blocked) ? 'Some of it needs a connection to finish saving. It will sort itself out when you are back online.' : 'It will be saved to your account by itself when you are back online.'}</small></span></div>}
    {error && <p role="alert">{error}</p>}
    {loading ? <RowsSkeleton label="Looking at your device" /> : items.length ? <>
      {lessons.length > 0 && <><h2 className="offline-heading">Lessons</h2><ul className="offline-grid">{lessons.map((item) => card(item, false))}</ul></>}
      {practice.length > 0 && <><h2 className="offline-heading">Practice</h2><ul className="offline-grid">{practice.map((item) => card(item, true))}</ul></>}
    </> : <div className="offline-empty"><span aria-hidden="true">🎒</span><h2>Nothing here yet</h2><p>Lessons come to your device by themselves while you learn online: the one you are on, and the next ones after it.</p><Link to="/learn">Choose a lesson</Link></div>}
    <p className="offline-note">Lessons, questions and built-in pictures work without internet. Videos and some outside pictures still need a connection.</p>
  </section>;
}
