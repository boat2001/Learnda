// A short, friendly hello right after someone signs in or joins, so getting
// in always ends with a clear "you're in". Sign-in screens call
// announceSignedIn(); this listens for it (mounted once in App).
import { useEffect, useState } from 'react';
import { playUiSound } from '../../utils/uiSounds';
import { haptic } from '../../platform';
import './WelcomeToast.css';

const EVENT = 'learnda:signed-in';
const SHOW_MS = 3800;

/** fresh: just registered. teacher: a teacher account. */
export function announceSignedIn({ name = '', teacher = false, fresh = false } = {}) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { name, teacher, fresh } }));
}

function messageFor({ name, teacher, fresh }) {
  const first = String(name || '').trim().split(/\s+/)[0];
  const hi = first ? `, ${first}` : '';
  if (fresh) return teacher ? `Welcome to Learnda${hi}! 🍎 Your classes are ready.` : `Welcome to Learnda${hi}! 🎉 Let's start learning.`;
  return teacher ? `Welcome back${hi}! 🍎` : `Welcome back${hi}! 👋 Ready to learn?`;
}

export default function WelcomeToast() {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let timer;
    const show = (event) => {
      clearTimeout(timer);
      setToast({ id: Date.now(), text: messageFor(event.detail || {}) });
      playUiSound('success');
      haptic('success');
      timer = setTimeout(() => setToast(null), SHOW_MS);
    };
    window.addEventListener(EVENT, show);
    return () => { window.removeEventListener(EVENT, show); clearTimeout(timer); };
  }, []);

  if (!toast) return null;
  return (
    <div key={toast.id} className="welcome-toast" role="status" aria-live="polite" onClick={() => setToast(null)}>
      {toast.text}
    </div>
  );
}
