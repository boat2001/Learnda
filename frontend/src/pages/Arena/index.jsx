// Arena hub, kept short: the Daily Challenge, class tournaments, a quick
// match, a challenge code and the class leaderboard. Every score is decided by the server (routes/arena.js).
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MdCalendarToday, MdEmojiEvents, MdGroupAdd, MdLiveTv, MdQuiz } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import usePageTitle from '../../hooks/usePageTitle';
import ClassHeader from '../../components/learning/ClassHeader';
import ClassTermModal from '../learn/ClassTermModal';
import GuestGateModal from '../../components/auth/GuestGateModal';
import { getClassLabel, getLevelGroup, isFeatureEnabled } from '../../constants/education';
import { readGuestClass, readGuestSchool, readGuestTerm, writeGuestClass, writeGuestSchool, writeGuestTerm } from '../../utils/guestProgress';
import GuestClassGate from '../learn/GuestClassGate';
import { playUiSound } from '../../utils/uiSounds';
import ArenaLeaderboard from './ArenaLeaderboard';
import { ROUND_ICONS, formatCountdown, modeLabel } from './arenaFormat';
import { ClassPageSkeleton } from '../../components/common/Skeletons';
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

/** A tap-to-open section for the extra words, so the page stays short. */
function More({ summary, children, className = '' }) {
  return (
    <details className={`arena-more ${className}`.trim()} onToggle={(event) => { if (event.currentTarget.open) playUiSound('tab'); }}>
      <summary>{summary}</summary>
      <div className="arena-more__body">{children}</div>
    </details>
  );
}

function DailyCard({ daily, onStart, starting }) {
  const resetsIn = useCountdown(daily.resets_at);
  const match = daily.match;
  const done = match?.status === 'completed';
  return (
    <section className={`arena-daily${done ? ' is-done' : ''}`} aria-labelledby="arena-daily-title">
      <div className="arena-daily__icon" aria-hidden="true">{done ? '✅' : <MdCalendarToday />}</div>
      <div className="arena-daily__body">
        <p className="arena-eyebrow">Daily Challenge</p>
        <h2 id="arena-daily-title">{done ? 'Done for today!' : 'Today’s challenge is ready'}</h2>
        {done ? (
          <p className="arena-daily__result">
            🏅 {match.score.toLocaleString()} points · 🎯 {match.correct_count}/{match.total} right
            {resetsIn !== null ? ` · ⏳ New in ${formatCountdown(resetsIn)}` : ''}
          </p>
        ) : null}
      </div>
      <div className="arena-daily__action">
        {done ? (
          <Link className="btn btn-secondary" to={`/arena/match/${match.id}`}>See results</Link>
        ) : !daily.available ? (
          <span className="arena-muted">Not enough questions yet</span>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onStart} disabled={starting}>
            {match ? 'Continue' : 'Play now'}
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
        <p className="arena-live"><span className="arena-live__dot" aria-hidden="true" />Live finals at 4 pm and 7 pm</p>
      </div>
      <div className="arena-tourney-banner__actions">
        <Link className="btn btn-primary" to={`/arena/tournaments/${classLevel}`}>Play in {classLabel}</Link>
        <Link className="btn btn-secondary" to="/arena/tournaments">Watch others</Link>
      </div>
    </section>
  );
}

function QuickMatch({ rounds, subjects, matchLength, onStart, starting }) {
  const [round, setRound] = useState('mixed');
  const [subject, setSubject] = useState('');
  const options = [
    { key: 'mixed', name: 'Mixed' },
    ...rounds,
  ];

  return (
    <section className="arena-panel" aria-labelledby="arena-quick-title">
      <h2 id="arena-quick-title" className="arena-panel__title">Quick match</h2>
      <fieldset className="arena-rounds">
        <legend className="visually-hidden">Round</legend>
        {options.map((option) => {
          const Icon = ROUND_ICONS[option.key] || MdQuiz;
          return (
            <label key={option.key} className={`arena-round arena-round--${option.key}${round === option.key ? ' is-selected' : ''}`}>
              <input type="radio" name="arena-round" value={option.key} checked={round === option.key} onChange={() => { setRound(option.key); playUiSound('quizOptionSelect'); }} />
              <span className="arena-round__icon" aria-hidden="true"><Icon /></span>
              <strong className="arena-round__name">{option.name}</strong>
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
          {starting ? 'Starting…' : `Go! ${matchLength} questions`}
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
    <More className="arena-panel arena-join" summary={<><span className="arena-join__icon" aria-hidden="true"><MdGroupAdd /></span> Got a challenge code from a friend?</>}>
      <p className="arena-panel__text">Play the same questions and see who scores more.</p>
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
    </More>
  );
}

/** A guest's stand-in for the leaderboard: it names learners, so it needs an account. */
function LeaderboardTeaser({ classLabel, onUnlock }) {
  return (
    <section className="arena-panel arena-board" aria-labelledby="arena-board-title">
      <h2 id="arena-board-title" className="arena-panel__title">{classLabel ? `${classLabel} leaderboard` : 'Class leaderboard'}</h2>
      <ol className="arena-podium" aria-label="Top three, hidden until you join">
        <li className="arena-podium__step is-2"><span aria-hidden="true">🥈</span><b>?</b></li>
        <li className="arena-podium__step is-1"><span aria-hidden="true">🥇</span><b>?</b></li>
        <li className="arena-podium__step is-3"><span aria-hidden="true">🥉</span><b>?</b></li>
      </ol>
      <button type="button" className="btn btn-secondary" onClick={onUnlock}>Could that be you? Join in</button>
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

  // A guest with no class yet: the same picker as Learn.
  if (!isAuthenticated && !guestClass) {
    return (
      <GuestClassGate onDone={guestDone} />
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
        addSchoolTo={isAuthenticated ? '/settings?tab=school' : null}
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

  if (state.loading && !data) return <section className="arena">{header}<ClassPageSkeleton variant="arena" withHeader={false} label="Opening the Arena" /></section>;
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
        <div className="arena-cards">
          <DailyCard
            daily={{ available: data.total_items >= 3, match: null, resets_at: null }}
            starting={false}
            onStart={() => start({ mode: 'daily' })}
          />
          <TournamentBanner classLevel={data.class_level} classLabel={data.class_label} />
        </div>
        <div className="arena-grid">
          <div className="arena-grid__main">
            <QuickMatch rounds={data.rounds} subjects={data.subjects} matchLength={data.match_length} starting={false} onStart={(options) => start({ mode: 'training', ...options })} />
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
      {open && (
        <div className="arena-resume" role="status">
          <span>⏸️ {modeLabel(open)} paused at question {open.answered + 1} of {open.total}.</span>
          <Link className="btn btn-secondary" to={`/arena/match/${open.id}`}>Continue</Link>
        </div>
      )}
      {startError && <p className="arena-error" role="alert">{startError}</p>}
      <div className="arena-cards">
        <DailyCard daily={data.daily} starting={starting} onStart={() => start({ mode: 'daily' })} />
        <TournamentBanner classLevel={data.class_level} classLabel={data.class_label} />
      </div>
      <div className="arena-grid">
        <div className="arena-grid__main">
          <QuickMatch rounds={data.rounds} subjects={data.subjects} matchLength={data.match_length} starting={starting} onStart={(options) => start({ mode: 'training', ...options })} />
          <JoinChallenge />
        </div>
        <div className="arena-grid__side">
          <ArenaLeaderboard classLabel={data.class_label} />
        </div>
      </div>
    </section>
  );
}
