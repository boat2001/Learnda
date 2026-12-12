// The fun extras shared by lessons and practice:
//  - react with an emoji (one each, saved for signed-in learners)
//  - ask Bee about it (opens the floating Bee with a question ready)
//  - spot a mistake (a quick, picture-first report that reaches the team)
//  - share it (the phone's share sheet, or copy the link)
//  - the class top three (signed-in learners, first names only)
//
// useFunExtras() gives a player the actions for its menu plus the report sheet
// and toast to render once; <FunCorner> is the "How was it?" card for the end.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FiFlag, FiMessageCircle, FiShare2, FiX } from 'react-icons/fi';
import api from '../../../services/api';
import { useAuth } from '../../../hooks/useAuth';
import { openBee } from '../../../components/bee/beeContext';
import { openAuth } from '../../../utils/guestProgress';
import { getClassLabel } from '../../../constants/education';
import { playUiSound } from '../../../utils/uiSounds';
import { Bee } from './marks';
import './FunExtras.css';

const young = (level) => level === 'kg' || level === 'primary';

const REACTIONS = [
  { emoji: '💡', young: 'I learnt something', older: 'Learnt something' },
  { emoji: '❤️', young: 'Loved it', older: 'Loved it' },
  { emoji: '🤯', young: 'Wow!', older: 'Mind-blown' },
  { emoji: '😂', young: 'Funny', older: 'Funny' },
  { emoji: '👏', young: 'Well done me!', older: 'Proud of this' },
];

const MISTAKES = [
  { id: 'answer', emoji: '❌', young: 'The answer is wrong', older: 'The marked answer is wrong' },
  { id: 'spelling', emoji: '🔤', young: 'A word is spelt wrong', older: 'Spelling or grammar mistake' },
  { id: 'confusing', emoji: '🤔', young: 'It does not make sense', older: 'It is confusing or unclear' },
  { id: 'picture', emoji: '🖼️', young: 'A picture is wrong', older: 'A picture or diagram is wrong' },
  { id: 'other', emoji: '💬', young: 'Something else', older: 'Something else' },
];

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'A learner';

/**
 * kind: 'lesson' | 'quiz' | 'paper'. where(): a short note on what is on
 * screen now (e.g. "Question 3"), added to reports so the team can find it.
 */
export function useFunExtras({ contentId, title, kind, level, where = () => '' }) {
  const [reporting, setReporting] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const say = useCallback((text) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, key: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const noun = kind === 'lesson' ? 'lesson' : kind === 'paper' ? 'paper' : 'quiz';

  const askBee = useCallback(() => {
    playUiSound('click');
    const spot = where();
    openBee(young(level)
      ? `Can you help me with this ${noun}${spot ? ` (${spot.toLowerCase()})` : ''}: "${title}"?`
      : `Help me understand this ${noun}${spot ? ` (${spot.toLowerCase()})` : ''}: "${title}".`);
  }, [level, noun, title, where]);

  const share = useCallback(async () => {
    playUiSound('click');
    const url = window.location.href;
    const text = young(level) ? `Come and do this ${noun} with me on Learnda!` : `Try this ${noun} on Learnda.`;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch (error) { if (error?.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied! Send it to a friend.');
    } catch {
      say('Copy the address at the top of the page to share it.');
    }
  }, [level, noun, say, title]);

  const openReport = useCallback(() => { playUiSound('click'); setReporting(true); }, []);

  const sheet = reporting ? (
    <ReportSheet
      level={level}
      onClose={() => setReporting(false)}
      onSent={() => { setReporting(false); say('Thank you! Bee will tell the team. 🐝'); }}
      payload={{ contentId, title, kind: noun, where: where() }}
    />
  ) : null;

  const toastEl = toast ? <div key={toast.key} className="fun-toast" role="status">{toast.text}</div> : null;

  return { askBee, share, openReport, say, overlays: <>{sheet}{toastEl}</> };
}

/** Menu entries for a player's ☰ menu. */
export function FunMenuItems({ extras, onPick, kind }) {
  const noun = kind === 'lesson' ? 'lesson' : kind === 'paper' ? 'paper' : 'quiz';
  const pick = (action) => () => { onPick?.(); action(); };
  return (
    <>
      <p className="lp-menu__group" aria-hidden="true">Need a hand?</p>
      <button type="button" role="menuitem" onClick={pick(extras.askBee)}><FiMessageCircle aria-hidden="true" />Ask Bee about this</button>
      <button type="button" role="menuitem" onClick={pick(extras.openReport)}><FiFlag aria-hidden="true" />Spot a mistake</button>
      <button type="button" role="menuitem" onClick={pick(extras.share)}><FiShare2 aria-hidden="true" />Share this {noun}</button>
    </>
  );
}

function ReportSheet({ level, payload, onClose, onSent }) {
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState({ sending: false, error: '' });
  const firstRef = useRef(null);
  const kid = young(level);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async (event) => {
    event.preventDefault();
    const picked = MISTAKES.find((m) => m.id === reason);
    if (!picked || status.sending) return;
    setStatus({ sending: true, error: '' });
    const spot = payload.where ? ` · ${payload.where}` : '';
    try {
      await api.support.submitReport({
        name: user?.full_name || 'A learner',
        email: user?.email || '',
        category: 'Content error',
        subject: `Mistake in ${payload.kind}: ${payload.title}${spot}`.slice(0, 250),
        message: [
          `What is wrong: ${picked.older}`,
          note.trim() ? `Learner's note: ${note.trim()}` : '',
          `Where: ${payload.where || 'not given'}`,
          `Content id: ${payload.contentId}`,
          `Page: ${window.location.href}`,
        ].filter(Boolean).join('\n'),
      });
      playUiSound('success');
      onSent();
    } catch (error) {
      setStatus({ sending: false, error: error?.message || 'That did not send. Try again.' });
    }
  };

  return (
    <div className="fun-sheet" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="fun-sheet__card" role="dialog" aria-modal="true" aria-labelledby="fun-report-title" onSubmit={send}>
        <button type="button" className="fun-sheet__close" onClick={onClose} aria-label="Close"><FiX aria-hidden="true" /></button>
        <div className="fun-sheet__head">
          <Bee size={40} />
          <div>
            <h2 id="fun-report-title">{kid ? 'Did you spot a mistake?' : 'Spot a mistake'}</h2>
            <p>{kid ? 'Well spotted! Tell me what is wrong and I will tell the team.' : 'Thanks for checking. Pick what is wrong and we will fix it.'}</p>
          </div>
        </div>
        <div className="fun-sheet__choices" role="radiogroup" aria-label="What is wrong">
          {MISTAKES.map((m, i) => (
            <button
              key={m.id}
              ref={i === 0 ? firstRef : null}
              type="button"
              role="radio"
              aria-checked={reason === m.id}
              className={`fun-choice${reason === m.id ? ' is-picked' : ''}`}
              onClick={() => { setReason(m.id); playUiSound('quizOptionSelect'); }}
            >
              <span className="fun-choice__emoji" aria-hidden="true">{m.emoji}</span>
              <span>{kid ? m.young : m.older}</span>
            </button>
          ))}
        </div>
        <label className="fun-sheet__note">
          <span>{kid ? 'Want to say more? (you can skip this)' : 'Anything to add? (optional)'}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={2} placeholder={kid ? 'For example: the answer should be 12' : 'What should it say instead?'} />
        </label>
        {status.error && <p className="fun-sheet__error" role="alert">{status.error}</p>}
        <div className="fun-sheet__actions">
          <button type="button" className="lp-linkish" onClick={onClose}>Not now</button>
          <button type="submit" className="lp-btn lp-btn--go" disabled={!reason || status.sending}>{status.sending ? 'Sending…' : 'Send to the team'}</button>
        </div>
      </form>
    </div>
  );
}

function Reactions({ contentId, engagement, level }) {
  const { user } = useAuth();
  const [state, setState] = useState(() => ({
    counts: engagement?.reaction_counts || {},
    mine: engagement?.user_reactions?.[0] || null,
  }));
  const [busy, setBusy] = useState(false);
  const [askAccount, setAskAccount] = useState(false);
  const [pop, setPop] = useState(null);
  const kid = young(level);

  const react = async (emoji) => {
    if (!user) { setAskAccount(true); playUiSound('click'); return; }
    if (busy) return;
    setBusy(true);
    const wasMine = state.mine === emoji;
    // Show it straight away; the server's answer settles the counts.
    setState((prev) => {
      const counts = { ...prev.counts };
      if (prev.mine) counts[prev.mine] = Math.max(0, (counts[prev.mine] || 1) - 1);
      if (!wasMine) counts[emoji] = (counts[emoji] || 0) + 1;
      return { counts, mine: wasMine ? null : emoji };
    });
    if (!wasMine) { setPop({ emoji, key: Date.now() }); playUiSound('success'); }
    try {
      const res = await api.content.react(contentId, emoji);
      if (res?.reaction_counts) setState({ counts: res.reaction_counts, mine: res.user_reactions?.[0] || null });
    } catch {
      setState((prev) => prev); // keep what the learner sees; it is only a reaction
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fun-react">
      <div className="fun-react__row" role="group" aria-label={kid ? 'How did it feel?' : 'Your reaction'}>
        {REACTIONS.map((r) => {
          const count = Number(state.counts?.[r.emoji]) || 0;
          const label = kid ? r.young : r.older;
          return (
            <button
              key={r.emoji}
              type="button"
              className={`fun-react__btn${state.mine === r.emoji ? ' is-mine' : ''}`}
              aria-pressed={state.mine === r.emoji}
              aria-label={`${label}${count ? `, ${count}` : ''}`}
              title={label}
              onClick={() => react(r.emoji)}
            >
              <span className="fun-react__emoji" aria-hidden="true">{r.emoji}</span>
              <span className="fun-react__label">{label}</span>
              {count > 0 && <span className="fun-react__count">{count}</span>}
              {pop?.emoji === r.emoji && <span key={pop.key} className="fun-react__pop" aria-hidden="true">{r.emoji}</span>}
            </button>
          );
        })}
      </div>
      {askAccount && (
        <p className="fun-react__ask">
          {kid ? 'Make a free account to send your reaction!' : 'A free account lets you react and keeps your scores.'}
          {' '}<button type="button" className="lp-linkish" onClick={() => openAuth('register')}>Make one</button>
        </p>
      )}
    </div>
  );
}

function ClassPodium({ level }) {
  const { user } = useAuth();
  const [board, setBoard] = useState(null);
  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    api.gamification.getLeaderboard('class', 'weekly')
      .then((res) => { if (live && res?.success) setBoard(res); })
      .catch(() => {});
    return () => { live = false; };
  }, [user]);
  if (!user || !board?.leaderboard?.length) return null;

  const top = board.leaderboard.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean); // 2nd, 1st, 3rd: a podium
  const rank = board.current_user_rank;
  const classLabel = board.class_level ? getClassLabel(board.class_level) : '';
  const kid = young(level);
  return (
    <div className="fun-podium">
      <h3>{classLabel ? `${classLabel} top stars` : 'Top stars'}</h3>
      <ol className="fun-podium__steps">
        {order.map((entry) => (
          <li key={entry.user_id} className={`fun-podium__step fun-podium__step--${entry.rank}${entry.is_current_user ? ' is-you' : ''}`}>
            <span className="fun-podium__medal" aria-hidden="true">{['🥇', '🥈', '🥉'][entry.rank - 1]}</span>
            <span className="fun-podium__face" aria-hidden="true">
              {entry.user?.avatar_url ? <img src={entry.user.avatar_url} alt="" /> : firstName(entry.user?.full_name).charAt(0)}
            </span>
            <strong>{entry.is_current_user ? 'You!' : firstName(entry.user?.full_name)}</strong>
            <small>⭐ {Number(entry.xp || 0).toLocaleString()}</small>
            <span className="fun-podium__block" aria-hidden="true">{entry.rank}</span>
          </li>
        ))}
      </ol>
      {rank && rank > 3 && (
        <p className="fun-podium__you">
          {kid ? `You are number ${rank} in your class. Keep collecting stars!` : `You are #${rank} in your class this week. Keep going!`}
        </p>
      )}
    </div>
  );
}

/** The "How was it?" card for the end of a lesson or practice. */
export function FunCorner({ contentId, engagement, level, extras, kind }) {
  const kid = young(level);
  const noun = kind === 'lesson' ? 'lesson' : kind === 'paper' ? 'paper' : 'quiz';
  return (
    <section className="fun-corner" aria-labelledby="fun-corner-title">
      <h3 id="fun-corner-title">{kid ? `How was this ${noun}?` : `How was that ${noun}?`}</h3>
      <Reactions contentId={contentId} engagement={engagement} level={level} />
      <div className="fun-corner__actions">
        <button type="button" className="fun-chip fun-chip--bee" onClick={extras.askBee}><Bee size={22} /> Ask Bee</button>
        <button type="button" className="fun-chip" onClick={extras.openReport}><FiFlag aria-hidden="true" /> Spot a mistake</button>
        <button type="button" className="fun-chip" onClick={extras.share}><FiShare2 aria-hidden="true" /> Share</button>
      </div>
      <ClassPodium level={level} />
    </section>
  );
}
