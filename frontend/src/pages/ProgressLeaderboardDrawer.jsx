import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { FiX } from 'react-icons/fi';
import './ProgressLeaderboardDrawer.css';
import { resolveUploadUrl } from '../services/api';
import { formatOrdinalRank } from '../utils/formatOrdinalRank';
import UserAvatar from '../components/common/UserAvatar';
import BeeAvatar from '../components/bee/BeeAvatar';
import '../components/bee/BeeAssistant.css';
import api from '../services/api';
import { learnerTier, LEARNER_TIERS } from '../constants/ladders';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

function easeInCubic(t) {
  return t * t * t;
}

function entryName(entry) {
  return String(entry?.user?.full_name || entry?.full_name || 'Learner').trim() || 'Learner';
}

function entryAvatar(entry) {
  const raw = entry?.user?.avatar_url || entry?.avatar_url || '';
  return raw ? resolveUploadUrl(raw) : '';
}

const TABS = [
  { key: 'class', label: 'My class', emoji: '🏫' },
  { key: 'global', label: 'Everyone', emoji: '🌍' },
  { key: 'arena', label: 'Arena', emoji: '⚔️', live: true },
];

// The podium shows second, first, third from left to right.
const PODIUM_ORDER = [1, 0, 2];

// Arena rows refresh quickly so learners can watch the race; the star boards slowly.
const REFRESH_MS = { class: 20000, global: 20000, arena: 8000 };

function normalize(tab, response) {
  if (tab === 'arena') {
    const board = response?.data || {};
    return {
      entries: (board.entries || []).map((e) => ({ ...e, user: { full_name: e.name, avatar_url: e.avatar_url } })),
      rank: board.me?.rank || null,
      sub: `${board.class_label || 'Your class'} · today's matches · ${Number(board.participants || 0).toLocaleString()} playing`,
    };
  }
  return {
    entries: Array.isArray(response?.leaderboard) ? response.leaderboard : [],
    rank: response?.current_user_rank || null,
    sub: response?.type === 'class' ? `${response.class_label || 'Your class'} · by total stars` : 'All of Learnda · by total stars',
  };
}

export default function ProgressLeaderboardDrawer({ open, onClose, userId }) {
  const [tab, setTab] = useState('class');
  const [boards, setBoards] = useState({});
  const board = boards[tab] || null;
  const leaderboard = board?.entries || [];
  const leaderboardRank = board?.rank || null;
  const loadingInitial = !board;

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const load = () => {
      const request = tab === 'arena' ? api.arena.getLeaderboard('today') : api.gamification.getLeaderboard(tab, 'all');
      request
        .then((response) => { if (!cancelled) setBoards((all) => ({ ...all, [tab]: normalize(tab, response) })); })
        .catch(() => { if (!cancelled) setBoards((all) => ({ ...all, [tab]: all[tab] || { entries: [], rank: null, sub: '', error: true } })); });
    };
    load();
    const id = window.setInterval(load, REFRESH_MS[tab]);
    return () => { cancelled = true; window.clearInterval(id); };
  }, [open, tab]);

  const listRef = useRef(null);
  const rowRefs = useRef(new Map());
  const hasScrolledThisOpenRef = useRef(false);
  const prevOpenRef = useRef(false);
  const prevOrderRef = useRef(null);
  const [rowMotion, setRowMotion] = useState({});

  useEffect(() => {
    if (!open) {
      prevOrderRef.current = null;
      return;
    }
    if (!Array.isArray(leaderboard) || leaderboard.length === 0) return;

    const ids = leaderboard.map((e) => String(e.user_id));
    const prev = prevOrderRef.current;
    prevOrderRef.current = ids;

    if (!prev || prev.length === 0) return;

    const motion = {};
    ids.forEach((id, idx) => {
      const old = prev.indexOf(id);
      if (old >= 0 && old !== idx) motion[id] = old > idx ? 'up' : 'down';
    });

    if (Object.keys(motion).length > 0) {
      setRowMotion(motion);
      const t = window.setTimeout(() => setRowMotion({}), 1800);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [leaderboard, open]);

  useLayoutEffect(() => {
    if (!open) {
      hasScrolledThisOpenRef.current = false;
      prevOpenRef.current = false;
      return;
    }
    if (!listRef.current || !Array.isArray(leaderboard) || leaderboard.length === 0) return;

    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;

    if (hasScrolledThisOpenRef.current && !justOpened) return;

    const el = listRef.current;
    el.scrollTop = 0;

    const uid = userId != null ? String(userId) : '';
    const row = uid ? rowRefs.current.get(uid) : null;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const target = row
      ? Math.min(
          maxScroll,
          Math.max(0, row.offsetTop - el.clientHeight / 2 + row.clientHeight / 2),
        )
      : maxScroll;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      el.scrollTop = target;
      hasScrolledThisOpenRef.current = true;
      return undefined;
    }

    const from = 0;
    const duration = 1450;
    const start = performance.now();
    let raf = 0;

    const step = (now) => {
      const raw = Math.min(1, (now - start) / duration);
      el.scrollTop = from + (target - from) * easeInCubic(raw);
      if (raw < 1) raf = requestAnimationFrame(step);
      else hasScrolledThisOpenRef.current = true;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [open, leaderboard, userId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // A new tab scrolls to the learner's row again.
  useEffect(() => { hasScrolledThisOpenRef.current = false; prevOrderRef.current = null; }, [tab]);

  const setRowRef = useCallback((id, node) => {
    const key = id != null ? String(id) : '';
    if (!key) return;
    if (node) rowRefs.current.set(key, node);
    else rowRefs.current.delete(key);
  }, []);

  const inList = userId != null && leaderboard.some((e) => String(e.user_id) === String(userId));
  const podium = leaderboard.length >= 3 ? leaderboard.slice(0, 3) : [];
  const rest = podium.length ? leaderboard.slice(3) : leaderboard;

  const scoreLine = (entry) => (tab === 'arena'
    ? `${Number(entry.points || 0).toLocaleString()} pts`
    : `⭐ ${Number(entry.xp || 0).toLocaleString()}`);

  const renderRow = (entry, index) => {
    const rank = entry.rank != null ? Number(entry.rank) : index + 1;
    const id = String(entry.user_id);
    const isYou = userId != null && String(userId) === id;
    const motion = rowMotion[id];
    const name = entryName(entry);
    return (
      <li
        key={id}
        ref={(node) => setRowRef(entry.user_id, node)}
        className={[
          'pg-lb-row',
          isYou ? 'pg-lb-row--you' : '',
          motion === 'up' ? 'pg-lb-row--moved-up' : '',
          motion === 'down' ? 'pg-lb-row--moved-down' : '',
          rank <= 3 ? 'pg-lb-row--podium' : '',
        ].filter(Boolean).join(' ')}
      >
        <div className="pg-lb-rank" aria-label={`Rank ${formatOrdinalRank(rank)}`}>
          {MEDALS[rank] ? <span className="pg-lb-medal">{MEDALS[rank]}</span> : <span className="pg-lb-rank__num">{rank}</span>}
        </div>
        <div className="pg-lb-user">
          <div className="pg-lb-avatar"><UserAvatar src={entryAvatar(entry)} name={name} /></div>
          <div className="pg-lb-user-meta">
            <div className="pg-lb-name">
              <span className="pg-lb-name__text">{name}</span>
              {isYou ? <span className="pg-lb-you">🐝 You</span> : null}
            </div>
            {tab === 'arena' ? (
              <div className="pg-lb-stats-line">
                <span>✅ {Number(entry.correct || 0)} right</span>
                <span className="pg-lb-dot">·</span>
                <span>{Number(entry.matches || 0)} {Number(entry.matches) === 1 ? 'match' : 'matches'}</span>
              </div>
            ) : (() => {
              const tier = learnerTier(entry.xp).current;
              return (
                <div className="pg-lb-stats-line">
                  <span className="pg-lb-tier" style={{ '--tier-color': tier.color }}>{tier.emoji} {tier.name}</span>
                  {Number(entry.streak) > 0 && <span>🔥 {Number(entry.streak)}</span>}
                </div>
              );
            })()}
          </div>
        </div>
        <span className="pg-lb-score">{scoreLine(entry)}</span>
      </li>
    );
  };

  return (
    <div className="pg-lb-drawer-inner pg-lb-fun">
      <header className="pg-lb-drawer-header">
        <span className="pg-lb-trophy" aria-hidden="true">🏆</span>
        <div className="pg-lb-drawer-heading">
          <h2 className="pg-lb-drawer-title">Leaderboard</h2>
          <p className="pg-lb-drawer-sub">{board?.sub || 'Loading…'}</p>
        </div>
        <button type="button" className="pg-lb-drawer-close" onClick={onClose} aria-label="Close leaderboard">
          <FiX aria-hidden />
        </button>
      </header>

      <div className="pg-lb-tabs" role="tablist" aria-label="Which leaderboard">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={`pg-lb-tab${tab === item.key ? ' is-on' : ''}`} onClick={() => setTab(item.key)}>
            <span aria-hidden="true">{item.emoji}</span>
            {item.label}
            {item.live && <span className="pg-lb-live" aria-hidden="true" title="Live" />}
          </button>
        ))}
      </div>

      {tab !== 'arena' && (
        <ol className="pg-lb-ladder" aria-label="Learner categories, from Starter to Genius">
          {LEARNER_TIERS.map((tier) => (
            <li key={tier.key} style={{ '--tier-color': tier.color }} title={`${tier.name}: ${tier.min.toLocaleString()}+ stars. ${tier.line}`}>
              <span aria-hidden="true">{tier.emoji}</span>
              <small>{tier.name}</small>
            </li>
          ))}
        </ol>
      )}

      <div className="pg-lb-drawer-body">
        {loadingInitial && leaderboard.length === 0 ? (
          <ul className="pg-lb-list pg-lb-list--skeleton" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <li key={i} className="pg-lb-row pg-lb-row--skeleton">
                <span className="pg-lb-skel-rank" />
                <span className="pg-lb-skel-avatar" />
                <span className="pg-lb-skel-text" />
              </li>
            ))}
          </ul>
        ) : (
          <ul ref={listRef} className="pg-lb-list" role="list">
            {podium.length > 0 && (
              <li className="pg-lb-podium" aria-label="Top three">
                {PODIUM_ORDER.map((slot) => {
                  const entry = podium[slot];
                  const place = slot + 1;
                  const name = entryName(entry);
                  const isYou = userId != null && String(userId) === String(entry.user_id);
                  return (
                    <div
                      key={String(entry.user_id)}
                      ref={(node) => setRowRef(entry.user_id, node)}
                      className={`pg-lb-step pg-lb-step--${place}${isYou ? ' is-you' : ''}`}
                    >
                      {place === 1 && <span className="pg-lb-crown" aria-hidden="true">👑</span>}
                      <div className="pg-lb-step__avatar"><UserAvatar src={entryAvatar(entry)} name={name} /></div>
                      <strong className="pg-lb-step__name">{isYou ? 'You!' : name.split(' ')[0]}</strong>
                      <span className="pg-lb-step__score">{scoreLine(entry)}</span>
                      <div className="pg-lb-step__block" aria-label={`${formatOrdinalRank(place)} place: ${name}`}>
                        <span aria-hidden="true">{MEDALS[place]}</span>
                      </div>
                    </div>
                  );
                })}
              </li>
            )}
            {rest.map((entry, index) => renderRow(entry, index + podium.length))}
          </ul>
        )}

        {!loadingInitial && leaderboard.length === 0 && (
          <p className="pg-lb-footnote pg-lb-footnote--bee" role="status">
            <span className="pg-lb-footnote__bee" aria-hidden="true"><BeeAvatar size={40} mood="thinking" /></span>
            <span>
            {board?.error ? 'We could not load this leaderboard. It will try again shortly.'
              : tab === 'arena' ? 'No Arena matches in your class today yet. Play one and take the top spot!'
              : 'Nobody here yet. Finish a lesson to be first on the board!'}
            </span>
          </p>
        )}

        {!loadingInitial && userId != null && !inList && leaderboardRank != null && (
          <p className="pg-lb-footnote pg-lb-footnote--bee" role="status">
            <span className="pg-lb-footnote__bee" aria-hidden="true"><BeeAvatar size={40} mood="speaking" /></span>
            <span>You are <strong>{formatOrdinalRank(leaderboardRank)}</strong>, just outside the top {leaderboard.length}. Keep going, you can climb!</span>
          </p>
        )}
      </div>
    </div>
  );
}
