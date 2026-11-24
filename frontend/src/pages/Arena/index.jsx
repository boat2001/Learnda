// Arena hub: the Daily Challenge, quick matches, challenge codes and the
// class leaderboard. Every score is decided by the server (routes/arena.js).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MdCalendarToday, MdEmojiEvents, MdGroupAdd, MdLocalFireDepartment, MdQuiz } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import usePageTitle from '../../hooks/usePageTitle';
import PageHeader from '../../components/common/PageHeader';
import { isFeatureEnabled } from '../../constants/education';
import { playUiSound } from '../../utils/uiSounds';
import ArenaLeaderboard from './ArenaLeaderboard';
import { ROUND_ICONS, formatCountdown, modeLabel } from './arenaFormat';
import './Arena.css';

function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [target]);
  return target ? new Date(target).getTime() - now : null;
}

function DailyCard({ daily, matchLength, onStart, starting }) {
  const resetsIn = useCountdown(daily.resets_at);
  const match = daily.match;
  const done = match?.status === 'completed';
  return (
    <section className="arena-daily" aria-labelledby="arena-daily-title">
      <div className="arena-daily__icon" aria-hidden="true"><MdCalendarToday /></div>
      <div className="arena-daily__body">
        <p className="arena-eyebrow">Daily Challenge</p>
        <h2 id="arena-daily-title">{done ? 'You’ve played today’s challenge' : 'Today’s challenge is ready'}</h2>
        {done ? (
          <p>
            You scored <strong>{match.score.toLocaleString()}</strong> points with {match.correct_count} of {match.total} correct.
            {' '}A new challenge opens in {formatCountdown(resetsIn)}.
          </p>
        ) : (
          <p>
            {matchLength} questions from all your subjects. Everyone in your class gets the same questions, and you have one try.
            {' '}It’s worth 20 bonus XP.
          </p>
        )}
      </div>
      <div className="arena-daily__action">
        {done ? (
          <Link className="btn btn-secondary" to={`/arena/match/${match.id}`}>See your results</Link>
        ) : !daily.available ? (
          <span className="arena-muted">Not enough questions yet</span>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onStart} disabled={starting}>
            {match ? 'Continue the challenge' : 'Play today’s challenge'}
          </button>
        )}
      </div>
    </section>
  );
}

function StatsStrip({ stats }) {
  const items = [
    { label: 'Points this week', value: stats.week_points.toLocaleString(), hint: stats.week_rank ? `#${stats.week_rank} of ${stats.week_participants} in your class` : 'Play a match to get on the board' },
    { label: 'Best score', value: stats.best_score.toLocaleString(), hint: `${stats.matches_played} ${stats.matches_played === 1 ? 'match' : 'matches'} played` },
    { label: 'Accuracy', value: `${stats.accuracy}%`, hint: 'Correct answers, all matches' },
    { label: 'Daily streak', value: stats.daily_streak, hint: stats.daily_streak === 1 ? 'day in a row' : 'days in a row', icon: MdLocalFireDepartment },
  ];
  return (
    <dl className="arena-stats">
      {items.map(({ label, value, hint, icon: Icon }) => (
        <div key={label} className="arena-stats__item">
          <dt>{label}</dt>
          <dd>{Icon && <Icon aria-hidden="true" className="arena-stats__flame" />}{value}</dd>
          <span>{hint}</span>
        </div>
      ))}
    </dl>
  );
}

function QuickMatch({ rounds, subjects, matchLength, onStart, starting }) {
  const [round, setRound] = useState('mixed');
  const [subject, setSubject] = useState('');
  const options = [
    { key: 'mixed', name: 'Mixed rounds', text: 'A bit of every round: the best warm-up.' },
    ...rounds,
  ];
  return (
    <section className="arena-panel" aria-labelledby="arena-quick-title">
      <h2 id="arena-quick-title" className="arena-panel__title">Quick match</h2>
      <p className="arena-panel__text">Pick a round and a subject. Play as often as you like: every match adds to your weekly points.</p>
      <fieldset className="arena-rounds">
        <legend className="visually-hidden">Round</legend>
        {options.map((option) => {
          const Icon = ROUND_ICONS[option.key] || MdQuiz;
          return (
            <label key={option.key} className={`arena-round arena-round--${option.key}${round === option.key ? ' is-selected' : ''}`}>
              <input type="radio" name="arena-round" value={option.key} checked={round === option.key} onChange={() => { setRound(option.key); playUiSound('quizOptionSelect'); }} />
              <span className="arena-round__icon" aria-hidden="true"><Icon /></span>
              <span className="arena-round__copy">
                <strong>{option.name}</strong>
                <span>{option.text}</span>
                {option.key !== 'mixed' && (
                  <small>
                    {option.base} points{option.bonus ? `, up to +${option.bonus} for speed` : ''}{option.penalty ? `, −${option.penalty} for a wrong call` : ''}
                  </small>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="arena-quick__footer">
        <label className="arena-field">
          <span>Subject</span>
          <select value={subject} onChange={(event) => setSubject(event.target.value)}>
            <option value="">All my subjects</option>
            {subjects.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-primary" disabled={starting} onClick={() => onStart({ round: round === 'mixed' ? null : round, subjectSlug: subject || null })}>
          {starting ? 'Starting…' : `Start a ${matchLength}-question match`}
        </button>
      </div>
    </section>
  );
}

function JoinChallenge() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return (
    <section className="arena-panel arena-join" aria-labelledby="arena-join-title">
      <div className="arena-join__icon" aria-hidden="true"><MdGroupAdd /></div>
      <div>
        <h2 id="arena-join-title" className="arena-panel__title">Got a challenge code?</h2>
        <p className="arena-panel__text">A friend can share a match with you. Play the same questions and see who scores more.</p>
        <form className="arena-join__form" onSubmit={(event) => { event.preventDefault(); if (clean.length === 6) navigate(`/arena/challenge/${clean}`); }}>
          <label className="visually-hidden" htmlFor="arena-code">Challenge code</label>
          <input
            id="arena-code"
            className="arena-code-input"
            value={clean}
            onChange={(event) => setCode(event.target.value)}
            placeholder="ABC123"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck="false"
            inputMode="text"
            maxLength={8}
          />
          <button type="submit" className="btn btn-secondary" disabled={clean.length !== 6}>Open</button>
        </form>
      </div>
    </section>
  );
}

function RecentMatches({ matches, subjectNames }) {
  if (!matches.length) return null;
  return (
    <section className="arena-panel" aria-labelledby="arena-recent-title">
      <h2 id="arena-recent-title" className="arena-panel__title">Your recent matches</h2>
      <ul className="arena-recent">
        {matches.map((match) => (
          <li key={match.id}>
            <Link to={`/arena/match/${match.id}`} className="arena-recent__row">
              <span className="arena-recent__mode">{modeLabel(match)}</span>
              <span className="arena-recent__detail">
                {match.subject_slug ? subjectNames[match.subject_slug] || match.subject_slug : 'All subjects'} · {match.correct_count}/{match.total} correct
              </span>
              <strong className="arena-recent__score">{match.score.toLocaleString()}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Arena() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const enabled = isFeatureEnabled('quizzes', user?.level_group);
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  usePageTitle('Arena');

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    api.arena.getOverview()
      .then((response) => { if (!cancelled) setState({ loading: false, data: response.data, error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, data: null, error: error.message || 'We couldn’t open the Arena.' }); });
    return () => { cancelled = true; };
  }, [enabled, user?.class_level, attempt]);

  const start = useCallback(async (options) => {
    setStarting(true);
    setStartError('');
    try {
      const response = await api.arena.startMatch(options);
      playUiSound('formSubmit');
      navigate(`/arena/match/${response.data.match.id}`);
    } catch (error) {
      setStartError(error.message || 'We couldn’t start the match.');
      setStarting(false);
    }
  }, [navigate]);

  const data = state.data;
  const subjectNames = useMemo(
    () => Object.fromEntries((data?.subjects || []).map((subject) => [subject.slug, subject.name])),
    [data],
  );

  if (!enabled) {
    return (
      <section className="arena">
        <PageHeader icon="arena" title="Let’s learn through play" description="Kindergarten learning has no competitions, scores or tests." />
        <Link className="btn btn-primary arena__cta" to="/learn">Open learning areas</Link>
      </section>
    );
  }

  const header = (
    <PageHeader icon="arena" title="Arena" description={data ? `Timed quiz rounds for ${data.class_label}. Score points, climb your class board and challenge your friends.` : 'Timed quiz rounds. Score points, climb your class board and challenge your friends.'} />
  );

  if (state.loading && !data) return <section className="arena">{header}<p role="status" className="arena-muted">Opening the Arena…</p></section>;
  if (state.error) {
    return (
      <section className="arena">
        {header}
        <div className="arena-empty" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        </div>
      </section>
    );
  }
  if (!data.total_items) {
    return (
      <section className="arena">
        {header}
        <div className="arena-empty">
          <MdEmojiEvents aria-hidden="true" className="arena-empty__icon" />
          <h2>Arena questions for {data.class_label} are on their way</h2>
          <p>Rounds open as your class’s lessons are published. Until then, sharpen up in Practice.</p>
          <Link to="/practice" className="btn btn-primary">Go to Practice</Link>
        </div>
      </section>
    );
  }

  const open = data.in_progress && data.in_progress.mode !== 'daily' ? data.in_progress : null;
  return (
    <section className="arena">
      {header}
      {open && (
        <div className="arena-resume" role="status">
          <span>You have an unfinished {modeLabel(open).toLowerCase()}: question {open.answered + 1} of {open.total}.</span>
          <Link className="btn btn-secondary" to={`/arena/match/${open.id}`}>Continue</Link>
        </div>
      )}
      {startError && <p className="arena-error" role="alert">{startError}</p>}
      <DailyCard daily={data.daily} matchLength={data.match_length} starting={starting} onStart={() => start({ mode: 'daily' })} />
      <StatsStrip stats={data.stats} />
      <div className="arena-grid">
        <div className="arena-grid__main">
          <QuickMatch rounds={data.rounds} subjects={data.subjects} matchLength={data.match_length} starting={starting} onStart={(options) => start({ mode: 'training', ...options })} />
          <JoinChallenge />
        </div>
        <div className="arena-grid__side">
          <ArenaLeaderboard classLabel={data.class_label} />
          <RecentMatches matches={data.recent} subjectNames={subjectNames} />
        </div>
      </div>
    </section>
  );
}
