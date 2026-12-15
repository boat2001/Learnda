// Two halves of "learn first, sign up when it matters":
//
//  - For a guest: when they finish a lesson or practice set, a small card
//    offers to save it to a free account. It never blocks the page and "Not
//    now" quiets it for a couple of hours.
//  - For a learner who has just signed in: anything they finished as a guest on
//    this device is replayed into their account, then cleared.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdCloudDone, MdClose, MdSave } from 'react-icons/md';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import {
  clearGuestProgress,
  getGuestProgress,
  isSavePromptSnoozed,
  openAuth,
  snoozeSavePrompt,
} from '../../utils/guestProgress';
import './GuestProgressHost.css';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const describe = (summary) => {
  const parts = [];
  if (summary.lessons) parts.push(plural(summary.lessons, 'lesson'));
  if (summary.practice) parts.push(plural(summary.practice, 'practice set'));
  return parts.join(' and ') || 'your work';
};

async function syncGuestProgress() {
  const items = getGuestProgress();
  let saved = 0;
  // One at a time: the list is short, and it keeps the server load gentle.
  for (const item of items) {
    try {
      await api.content.complete(item.id, {
        duration_seconds: item.duration_seconds || 0,
        metadata: { ...(item.metadata || {}), synced_from_guest: true, completed_at: item.completed_at },
      });
      saved += 1;
    } catch {
      // Content removed since, or a network blip: skip it rather than retry forever.
    }
  }
  clearGuestProgress();
  if (saved > 0) {
    window.dispatchEvent(new CustomEvent('learnda:learning-progress-updated', { detail: { synced: saved } }));
  }
  return { saved, items };
}

export default function GuestProgressHost() {
  const { isAuthenticated, user, hasChecked } = useAuth();
  const [prompt, setPrompt] = useState(null); // { title, summary }
  const [synced, setSynced] = useState(null); // { text }
  const syncingRef = useRef(false);

  // Guest finished something: offer to save it.
  useEffect(() => {
    const onProgress = (event) => {
      if (isAuthenticated || isSavePromptSnoozed()) return;
      setPrompt(event.detail || null);
    };
    window.addEventListener('learnda:guest-progress', onProgress);
    return () => window.removeEventListener('learnda:guest-progress', onProgress);
  }, [isAuthenticated]);

  // Just signed in with guest work on this device: carry it over.
  useEffect(() => {
    if (!hasChecked || !isAuthenticated || !user?.id || syncingRef.current) return;
    if (getGuestProgress().length === 0) return;
    syncingRef.current = true;
    setPrompt(null);
    syncGuestProgress()
      .then(({ saved, items }) => {
        if (!saved) return;
        const lessons = items.filter((i) => i.kind === 'lesson').length;
        setSynced({ text: `We saved ${describe({ lessons, practice: items.length - lessons })} from this device to your account.` });
      })
      .finally(() => { syncingRef.current = false; });
  }, [hasChecked, isAuthenticated, user?.id]);

  useEffect(() => {
    if (!synced) return undefined;
    const timer = window.setTimeout(() => setSynced(null), 7000);
    return () => window.clearTimeout(timer);
  }, [synced]);

  if (typeof document === 'undefined') return null;

  if (synced) {
    return createPortal(
      <div className="guest-save guest-save--done" role="status">
        <span className="guest-save__icon" aria-hidden="true"><MdCloudDone /></span>
        <p className="guest-save__text">{synced.text}</p>
        <button type="button" className="guest-save__close" onClick={() => setSynced(null)} aria-label="Dismiss">
          <MdClose />
        </button>
      </div>,
      document.body
    );
  }

  if (!prompt || isAuthenticated) return null;

  const summary = prompt.summary || { lessons: 0, practice: 0 };
  const finished = prompt.title ? `You finished “${prompt.title}”.` : 'Nice work!';

  const close = () => { snoozeSavePrompt(); setPrompt(null); };
  const go = (mode) => { setPrompt(null); openAuth(mode); };

  return createPortal(
    <aside className="guest-save" role="dialog" aria-labelledby="guest-save-title">
      <button type="button" className="guest-save__close" onClick={close} aria-label="Not now">
        <MdClose />
      </button>
      <span className="guest-save__icon" aria-hidden="true"><MdSave /></span>
      <div className="guest-save__body">
        <h2 id="guest-save-title" className="guest-save__title">Keep your progress</h2>
        <p className="guest-save__text">
          {finished} You have done {describe(summary)} on this device. A free account
          saves it to your profile, so you keep your streak and stars on any phone or computer.
        </p>
        <div className="guest-save__actions">
          <button type="button" className="btn btn-primary" onClick={() => go('register')}>
            Save my progress (it’s free)
          </button>
          <button type="button" className="guest-save__link" onClick={() => go('login')}>
            I already have an account
          </button>
        </div>
      </div>
    </aside>,
    document.body
  );
}
