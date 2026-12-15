// Class leaderboard: today's Daily Challenge, or every match this week.
import { useEffect, useState } from 'react';
import api from '../../services/api';
import { playUiSound } from '../../utils/uiSounds';
import { RowsSkeleton } from '../../components/common/Skeletons';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
];

function Row({ entry }) {
  return (
    <li className={`arena-board__row${entry.is_current_user ? ' is-me' : ''}${entry.rank <= 3 ? ` is-top is-top-${entry.rank}` : ''}`}>
      <span className="arena-board__rank">{MEDALS[entry.rank] || entry.rank}</span>
      <span className="arena-board__name">{entry.name}{entry.is_current_user && <small> (you)</small>}</span>
      <span className="arena-board__points">{entry.points.toLocaleString()}</span>
    </li>
  );
}

export default function ArenaLeaderboard({ classLabel, initialPeriod = 'week', refreshKey = 0 }) {
  const [period, setPeriod] = useState(initialPeriod);
  const [state, setState] = useState({ loading: true, board: null, error: '' });

  useEffect(() => {
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    api.arena.getLeaderboard(period)
      .then((response) => { if (!cancelled) setState({ loading: false, board: response.data, error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, board: null, error: error.message || 'We couldn’t load the leaderboard.' }); });
    return () => { cancelled = true; };
  }, [period, refreshKey]);

  const board = state.board;
  const meShown = board?.entries.some((entry) => entry.is_current_user);
  return (
    <section className="arena-panel arena-board" aria-labelledby="arena-board-title">
      <div className="arena-board__head">
        <h2 id="arena-board-title" className="arena-panel__title">{classLabel ? `${classLabel} leaderboard` : 'Class leaderboard'}</h2>
        <div className="arena-tabs" role="tablist" aria-label="Leaderboard period">
          {PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={period === item.key}
              className={`arena-tabs__tab${period === item.key ? ' is-active' : ''}`}
              onClick={() => { setPeriod(item.key); playUiSound('tab'); }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="arena-board__note">
        {period === 'today' ? 'Daily Challenge · ties go to the first to finish' : 'Every point since Monday'}
      </p>
      {state.loading && !board ? <RowsSkeleton count={5} label="Loading the leaderboard" />
        : state.error ? <p role="alert" className="arena-error">{state.error}</p>
          : !board.entries.length ? (
            <p className="arena-muted">
              {period === 'today' ? 'Nobody has finished today’s challenge yet. Be the first!' : 'No points on the board yet this week. Be the first!'}
            </p>
          ) : (
            <ol className="arena-board__list">
              {board.entries.map((entry) => <Row key={entry.user_id} entry={entry} />)}
              {!meShown && board.me && (
                <>
                  <li className="arena-board__gap" aria-hidden="true">⋯</li>
                  <Row entry={board.me} />
                </>
              )}
            </ol>
          )}
    </section>
  );
}
