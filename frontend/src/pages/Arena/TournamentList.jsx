// Every class's tournament in one place: which finals are live right now,
// who is playing, and when the next final starts. Anyone can watch; your own
// class is marked so you can go straight to it.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MdLiveTv, MdPeople, MdSchedule, MdStar } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import PageHeader from '../../components/common/PageHeader';
import { LEVEL_GROUP_LABELS, getLevelGroup } from '../../constants/education';
import { readGuestClass } from '../../utils/guestProgress';
import { formatCountdown } from './arenaFormat';
import { finalTimeLabel } from './tournamentFormat';
import './Arena.css';
import { RowsSkeleton } from '../../components/common/Skeletons';

const GROUP_ORDER = ['KINDERGARTEN', 'PRIMARY', 'JHS', 'SHS'];
const isLivePhase = (phase) => phase === 'lobby' || phase === 'question' || phase === 'reveal';

function ClassCard({ entry, isOwn }) {
  const final = entry.final;
  const live = final && isLivePhase(final.phase);
  return (
    <Link
      to={`/arena/tournaments/${entry.class_level}`}
      className={`tourney-card${live ? ' is-live' : ''}${isOwn ? ' is-own' : ''}`}
    >
      <span className="tourney-card__top">
        <strong className="tourney-card__class">{entry.class_label}</strong>
        {live && <span className="tourney-live-badge"><MdLiveTv aria-hidden="true" /> Live</span>}
        {!live && isOwn && <span className="tourney-own-badge">Your class</span>}
      </span>
      <span className="tourney-card__meta">
        {final && (
          <span>
            <MdSchedule aria-hidden="true" />
            {live
              ? final.phase === 'lobby' ? `Final starts in ${formatCountdown(final.remaining_ms)}` : 'Final in progress'
              : `Next final ${finalTimeLabel(final.starts_at)}`}
          </span>
        )}
        <span>
          <MdPeople aria-hidden="true" />
          {entry.playing_now ? `${entry.playing_now} playing now` : `${entry.week_players} this week`}
        </span>
        {entry.gentle && <span><MdStar aria-hidden="true" /> Stars, not points</span>}
      </span>
    </Link>
  );
}

export default function TournamentList() {
  usePageTitle('Class tournaments');
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = () => api.arena.getTournaments()
      .then((res) => { if (!cancelled) setState({ loading: false, data: res.data, error: '' }); })
      .catch((err) => { if (!cancelled) setState((s) => ({ ...s, loading: false, error: s.data ? '' : err.message || 'We couldn’t load the tournaments.' })); });
    load();
    const timer = setInterval(load, 15000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [attempt]);

  const ownClass = state.data?.own_class || readGuestClass();
  const groups = useMemo(() => {
    const classes = state.data?.classes || [];
    return GROUP_ORDER.map((group) => ({
      group,
      classes: classes.filter((entry) => getLevelGroup(entry.class_level) === group),
    })).filter((g) => g.classes.length);
  }, [state.data]);
  const liveNow = (state.data?.classes || []).filter((entry) => entry.final && isLivePhase(entry.final.phase));

  return (
    <section className="arena tourney">
      <PageHeader
        icon="arena"
        title="Class tournaments"
        description="Every class has its own tournament: a weekly board, plus live finals at 4 pm and 7 pm. Play in yours, or watch any class compete."
      />

      {ownClass && (
        <Link className="btn btn-primary tourney__own-link" to={`/arena/tournaments/${ownClass}`}>
          Go to your class tournament
        </Link>
      )}

      {state.loading && !state.data && <RowsSkeleton label="Loading tournaments" />}
      {state.error && (
        <div className="arena-empty" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((v) => v + 1)}>Try again</button>
        </div>
      )}

      {liveNow.length > 0 && (
        <section className="tourney-group" aria-labelledby="tourney-live-title">
          <h2 id="tourney-live-title" className="tourney-group__title"><MdLiveTv aria-hidden="true" /> Live now</h2>
          <div className="tourney-grid">
            {liveNow.map((entry) => <ClassCard key={entry.class_level} entry={entry} isOwn={entry.class_level === ownClass} />)}
          </div>
        </section>
      )}

      {groups.map(({ group, classes }) => (
        <section key={group} className="tourney-group" aria-labelledby={`tourney-${group}`}>
          <h2 id={`tourney-${group}`} className="tourney-group__title">{LEVEL_GROUP_LABELS[group]}</h2>
          <div className="tourney-grid">
            {classes.map((entry) => <ClassCard key={entry.class_level} entry={entry} isOwn={entry.class_level === ownClass} />)}
          </div>
        </section>
      ))}
    </section>
  );
}
