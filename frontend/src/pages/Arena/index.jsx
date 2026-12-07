// Arena hub: the Daily Challenge, quick matches, challenge codes and the
// class leaderboard. Every score is decided by the server (routes/arena.js).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MdCalendarToday, MdEmojiEvents, MdGroupAdd, MdLiveTv, MdLocalFireDepartment, MdQuiz } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import usePageTitle from '../../hooks/usePageTitle';
import ClassHeader from '../../components/learning/ClassHeader';
import ClassTermModal from '../learn/ClassTermModal';
import GuestGateModal from '../../components/auth/GuestGateModal';
import { getClassLabel, getLevelGroup, isFeatureEnabled } from '../../constants/education';
import { readGuestClass, readGuestSchool, readGuestTerm, writeGuestClass, writeGuestSchool, writeGuestTerm } from '../../utils/guestProgress';
import GuestClassPicker from '../learn/GuestClassPicker';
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

/** The way into the class tournaments: your own class, or watch any other. */
function TournamentBanner({ classLevel, classLabel }) {
  return (
    <section className="arena-tourney-banner" aria-labelledby="arena-tourney-title">
      <span className="arena-tourney-banner__icon" aria-hidden="true"><MdLiveTv /></span>
      <div className="arena-tourney-banner__body">
        <h2 id="arena-tourney-title">Class tournaments</h2>
        <p>Live finals every day at 4 pm and 7 pm. Compete in {classLabel}’s, or watch any class battle it out.</p>
      </div>
      <div className="arena-tourney-banner__actions">
        <Link className="btn btn-primary" to={`/arena/tournaments/${classLevel}`}>Your class tournament</Link>
        <Link className="btn btn-secondary" to="/arena/tournaments">Watch other classes</Link>
      </div>
    </section>
  );
}

function StatsStrip({ stats, gentle }) {
  const items = [
    { label: gentle ? 'Stars this week' : 'Points this week', value: stats.week_points.toLocaleString(), hint: gentle ? 'A star for every right answer' : stats.week_rank ? `#${stats.week_rank} of ${stats.week_participants} in your class` : 'Play a match to get on the board' },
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

function QuickMatch({ rounds, subjects, matchLength, onStart, starting, gentle = false }) {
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
                {option.key !== 'mixed' && gentle && <small>A star for every right answer</small>}
                {option.key !== 'mixed' && !gentle && (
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

function JoinChallenge({ onGuest }) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const open = () => {
    if (clean.length !== 6) return;
    if (onGuest) onGuest();
    else navigate(`/arena/challenge/${clean}`);
  };
  return (
    <section className="arena-panel arena-join" aria-labelledby="arena-join-title">
      <div className="arena-join__icon" aria-hidden="true"><MdGroupAdd /></div>
      <div>
        <h2 id="arena-join-title" className="arena-panel__title">Got a challenge code?</h2>
        <p className="arena-panel__text">A friend can share a match with you. Play the same questions and see who scores more.</p>
        <form className="arena-join__form" onSubmit={(event) => { event.preventDefault(); open(); }}>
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

/** A guest's stand-in for the leaderboard: it names learners, so it needs an account. */
function LeaderboardTeaser({ classLabel, onUnlock }) {
  return (
    <section className="arena-panel arena-board" aria-labelledby="arena-board-title">
      <h2 id="arena-board-title" className="arena-panel__title">{classLabel ? `${classLabel} leaderboard` : 'Class leaderboard'}</h2>
      <p className="arena-panel__text">
        Every match adds to your weekly points. Climb your class board, keep a daily streak and challenge your friends.
      </p>
      <button type="button" className="btn btn-secondary" onClick={onUnlock}>See where you’d rank</button>
    </section>
  );
}

export default function Arena() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  // Guests preview the Arena for the class they picked; playing needs an account.
  const guestClass = isAuthenticated ? null : readGuestClass();
  const enabled = isAuthenticated
    ? isFeatureEnabled('arena', user?.level_group)
    : !guestClass || isFeatureEnabled('arena', getLevelGroup(guestClass));
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [gate, setGate] = useState(null);
  const [editing, setEditing] = useState(false);
  const [classContext, setClassContext] = useState({ term: null, schoolName: null });
  usePageTitle('Arena');

  // Term and school for the class header, from the same source as Learn and Practice.
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    api.subjects.getAll()
      .then((response) => { if (!cancelled) setClassContext({ term: response?.data?.term || null, schoolName: response?.data?.school_name || null }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, attempt]);

  const guestDone = useCallback(({ classLevel, term, schoolName }) => {
    writeGuestClass(classLevel);
    writeGuestTerm(term);
    writeGuestSchool(schoolName);
    setEditing(false);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled || (!isAuthenticated && !guestClass)) return undefined;
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    const request = isAuthenticated ? api.arena.getOverview() : api.arena.getPreview(guestClass);
    request
      .then((response) => { if (!cancelled) setState({ loading: false, data: response.data, error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, data: null, error: error.message || 'We couldn’t open the Arena.' }); });
    return () => { cancelled = true; };
  }, [enabled, isAuthenticated, guestClass, user?.class_level, attempt]);

  // Signing in from the prompt replaces the preview with the real Arena.
  useEffect(() => { if (isAuthenticated) setGate(null); }, [isAuthenticated]);

  const askForAccount = useCallback((feature) => setGate(feature), []);

  const start = useCallback(async (options) => {
    if (!isAuthenticated) {
      askForAccount(options?.mode === 'daily' ? 'Play the Daily Challenge' : 'Play Arena matches');
      return;
    }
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
  }, [navigate, isAuthenticated, askForAccount]);

  const data = state.data;
  const subjectNames = useMemo(
    () => Object.fromEntries((data?.subjects || []).map((subject) => [subject.slug, subject.name])),
    [data],
  );

  // A guest with no class yet: the same picker as Learn.
  if (!isAuthenticated && !guestClass) {
    return (
      <GuestClassPicker
        initialClass={guestClass}
        onDone={guestDone}
      />
    );
  }

  // The same class header as Learn and Practice: class, term and school, with "Change".
  const header = (
    <>
      <ClassTermModal
        isOpen={editing}
        isAuthenticated={isAuthenticated}
        classLevel={isAuthenticated ? user?.class_level : guestClass}
        onPlaced={() => { setEditing(false); setAttempt((value) => value + 1); }}
        onGuestDone={guestDone}
        onClose={() => setEditing(false)}
      />
      <ClassHeader
        pageName="Arena"
        Icon={MdEmojiEvents}
        classLabel={data?.class_label || getClassLabel(isAuthenticated ? user?.class_level : guestClass)}
        term={isAuthenticated ? classContext.term : readGuestTerm() || 'Term 1'}
        schoolName={isAuthenticated ? classContext.schoolName : readGuestSchool()}
        onEdit={() => setEditing(true)}
      />
    </>
  );

  if (!enabled) {
    return (
      <section className="arena">
        {header}
        <div className="arena-empty">
          <MdEmojiEvents aria-hidden="true" className="arena-empty__icon" />
          <h2>Let’s learn through play</h2>
          <p>Kindergarten learning has no competitions, scores or tests.</p>
          <Link className="btn btn-primary" to="/learn">Open learning areas</Link>
        </div>
      </section>
    );
  }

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

  const gateModal = gate && (
    <GuestGateModal
      feature={gate}
      message="Arena scores, streaks and leaderboards are saved to your account, so playing needs a free account."
      onClose={() => setGate(null)}
    />
  );

  // Guest preview: everything is visible and clickable; playing asks for an account.
  if (data.preview) {
    return (
      <section className="arena">
        {header}
        <h2 className="arena-title">Ready to compete?</h2>
        <div className="arena-resume" role="status">
          <span>You’re previewing the Arena for <strong>{data.class_label}</strong>. Look around. Playing needs a free account.</span>
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Change class</button>
        </div>
        <TournamentBanner classLevel={data.class_level} classLabel={data.class_label} />
        <DailyCard
          daily={{ available: data.total_items >= 3, match: null, resets_at: null }}
          matchLength={data.match_length}
          starting={false}
          onStart={() => start({ mode: 'daily' })}
        />
        <div className="arena-grid">
          <div className="arena-grid__main">
            <QuickMatch gentle={data.gentle} rounds={data.rounds} subjects={data.subjects} matchLength={data.match_length} starting={false} onStart={(options) => start({ mode: 'training', ...options })} />
            <JoinChallenge onGuest={() => askForAccount('Accept a friend’s challenge')} />
          </div>
          <div className="arena-grid__side">
            <LeaderboardTeaser classLabel={data.class_label} onUnlock={() => askForAccount('Join your class leaderboard')} />
          </div>
        </div>
        {gateModal}
      </section>
    );
  }

  const open = data.in_progress && data.in_progress.mode !== 'daily' ? data.in_progress : null;
  return (
    <section className="arena">
      {header}
      <h2 className="arena-title">Ready to compete?</h2>
      {open && (
        <div className="arena-resume" role="status">
          <span>You have an unfinished {modeLabel(open).toLowerCase()}: question {open.answered + 1} of {open.total}.</span>
          <Link className="btn btn-secondary" to={`/arena/match/${open.id}`}>Continue</Link>
        </div>
      )}
      <TournamentBanner classLevel={data.class_level} classLabel={data.class_label} />
      {startError && <p className="arena-error" role="alert">{startError}</p>}
      <DailyCard daily={data.daily} matchLength={data.match_length} starting={starting} onStart={() => start({ mode: 'daily' })} />
      <StatsStrip stats={data.stats} gentle={data.gentle} />
      <div className="arena-grid">
        <div className="arena-grid__main">
          <QuickMatch gentle={data.gentle} rounds={data.rounds} subjects={data.subjects} matchLength={data.match_length} starting={starting} onStart={(options) => start({ mode: 'training', ...options })} />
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
