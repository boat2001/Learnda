// One Arena match: timed questions, instant feedback, then results.
//
// The server owns the clock. Each question arrives with the time it has left
// (its clock starts when it is first served and keeps running on reload), and
// the server decides the points. The countdown here is only a display: when
// it reaches zero the page sends "no answer" so the match moves on.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { FiCheckCircle, FiClock, FiCopy, FiShare2, FiXCircle } from 'react-icons/fi';
import { MdLocalFireDepartment } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import MathText from '../../components/common/MathText';
import ConfettiOverlay from '../../components/gamification/ConfettiOverlay';
import { playUiSound } from '../../utils/uiSounds';
import { ROUND_ICONS, modeLabel, pointsLabel } from './arenaFormat';
import './Arena.css';

const OPTION_KEYS = ['1', '2', '3', '4'];

function Timer({ remainingMs, limitSeconds }) {
  const fraction = Math.max(0, Math.min(1, remainingMs / (limitSeconds * 1000)));
  const seconds = Math.ceil(remainingMs / 1000);
  const tone = fraction > 0.5 ? 'calm' : fraction > 0.2 ? 'warn' : 'urgent';
  return (
    <div className={`arena-timer arena-timer--${tone}`}>
      <span className="arena-timer__label"><FiClock aria-hidden="true" /> <span aria-live="off">{seconds}s</span></span>
      <div className="arena-timer__track" role="progressbar" aria-label="Time left" aria-valuemin={0} aria-valuemax={limitSeconds} aria-valuenow={seconds}>
        <div className="arena-timer__fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
    </div>
  );
}

function Scorebar({ match, question, onLeave }) {
  return (
    <header className="arena-scorebar">
      <div className="arena-scorebar__mode">
        <span className="arena-eyebrow">{modeLabel(match)}</span>
        {question && <strong>Question {question.index + 1} of {question.total}</strong>}
      </div>
      <div className="arena-scorebar__numbers">
        <span className="arena-scorebar__score" aria-label={`Score ${match.score}`}><strong>{match.score.toLocaleString()}</strong> pts</span>
        {match.streak >= 2 && (
          <span className="arena-scorebar__streak" aria-label={`${match.streak} in a row`}>
            <MdLocalFireDepartment aria-hidden="true" />{match.streak}
          </span>
        )}
      </div>
      <button type="button" className="arena-link-button" onClick={onLeave}>Leave</button>
    </header>
  );
}

function QuestionCard({ question, onAnswer, disabled, result, chosen }) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef(null);
  const RoundIcon = ROUND_ICONS[question.round] || ROUND_ICONS.general;

  useEffect(() => {
    setTyped('');
    if (question.type === 'short_answer') inputRef.current?.focus();
  }, [question.item_id, question.type]);

  // Number keys pick an option; T and F answer true/false.
  useEffect(() => {
    if (disabled || question.type === 'short_answer') return undefined;
    const onKey = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const index = OPTION_KEYS.indexOf(key);
      if (index >= 0 && question.options[index]) onAnswer(question.options[index]);
      if (question.type === 'true_false' && (key === 't' || key === 'f')) onAnswer(key === 't' ? 'True' : 'False');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, onAnswer, question]);

  const optionState = (option) => {
    if (!result) return chosen === option ? 'is-chosen' : '';
    if (option === result.answer) return 'is-correct';
    if (option === chosen) return 'is-wrong';
    return 'is-faded';
  };

  return (
    <article className={`arena-question arena-question--${question.round}`}>
      <p className="arena-question__round">
        <RoundIcon aria-hidden="true" /> {question.round_name}
        {question.topic_title && <span className="arena-question__topic"> · {question.topic_title}</span>}
      </p>
      <MathText as="h1" className="arena-question__prompt" text={question.prompt} />
      {question.type === 'short_answer' ? (
        <form className="arena-answer-form" onSubmit={(event) => { event.preventDefault(); if (typed.trim()) onAnswer(typed.trim()); }}>
          <label className="visually-hidden" htmlFor="arena-answer">Your answer</label>
          <input
            id="arena-answer"
            ref={inputRef}
            className="arena-answer-input"
            value={result ? chosen || '' : typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={disabled}
            placeholder="Type your answer"
            autoComplete="off"
            maxLength={120}
          />
          {!result && <button type="submit" className="btn btn-primary" disabled={disabled || !typed.trim()}>Answer</button>}
        </form>
      ) : (
        <ul className={`arena-options arena-options--${question.type}`}>
          {question.options.map((option, index) => (
            <li key={option}>
              <button type="button" className={`arena-option ${optionState(option)}`} disabled={disabled} onClick={() => onAnswer(option)}>
                <span className="arena-option__key" aria-hidden="true">{question.type === 'true_false' ? option[0] : index + 1}</span>
                <MathText text={option} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

// The Next button takes focus, so Enter moves on without a key listener.
function Feedback({ result, finished, onNext }) {
  const tone = result.correct ? 'correct' : result.timed_out ? 'timeout' : 'wrong';
  const heading = result.correct ? 'Correct!' : result.timed_out ? 'Time’s up' : 'Not quite';
  return (
    <div className={`arena-feedback arena-feedback--${tone}`} role="status" aria-live="polite">
      <div className="arena-feedback__head">
        {result.correct ? <FiCheckCircle aria-hidden="true" /> : <FiXCircle aria-hidden="true" />}
        <strong>{heading}</strong>
        <span className="arena-feedback__points">{pointsLabel(result.points)} pts</span>
      </div>
      {result.correct && (result.speed_bonus > 0 || result.streak_bonus > 0) && (
        <p className="arena-feedback__bonus">
          {result.speed_bonus > 0 && `Speed bonus +${result.speed_bonus}`}
          {result.speed_bonus > 0 && result.streak_bonus > 0 && ' · '}
          {result.streak_bonus > 0 && `${result.streak} in a row +${result.streak_bonus}`}
        </p>
      )}
      {!result.correct && <p>The answer is <MathText as="strong" text={result.answer} />.</p>}
      {result.explanation && <MathText as="p" className="arena-feedback__why" text={result.explanation} />}
      <button type="button" className="btn btn-primary" onClick={onNext} autoFocus>
        {finished ? 'See your results' : 'Next question'}
      </button>
    </div>
  );
}

function ChallengeShare({ matchId }) {
  const [state, setState] = useState({ code: null, loading: false, error: '', copied: false });
  const link = state.code ? `${window.location.origin}/arena/challenge/${state.code}` : '';
  const create = async () => {
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    try {
      const response = await api.arena.shareChallenge(matchId);
      setState({ code: response.data.code, loading: false, error: '', copied: false });
    } catch (error) {
      setState({ code: null, loading: false, error: error.message || 'We couldn’t create a challenge code.', copied: false });
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setState((previous) => ({ ...previous, copied: true }));
      playUiSound('success');
    } catch {
      setState((previous) => ({ ...previous, error: 'Copy the code above instead.' }));
    }
  };
  const share = () => navigator.share?.({ title: 'Learnda Arena challenge', text: `Can you beat my score? Use code ${state.code} in the Learnda Arena.`, url: link }).catch(() => {});

  if (!state.code) {
    return (
      <div className="arena-share">
        <p><strong>Challenge a friend.</strong> They play these exact questions, and you both see who scored more.</p>
        <button type="button" className="btn btn-secondary" onClick={create} disabled={state.loading}>{state.loading ? 'Creating…' : 'Get a challenge code'}</button>
        {state.error && <p className="arena-error" role="alert">{state.error}</p>}
      </div>
    );
  }
  return (
    <div className="arena-share">
      <p>Give your friend this code, or send them the link. It works for anyone in your class.</p>
      <p className="arena-share__code" aria-label={`Challenge code ${state.code.split('').join(' ')}`}>{state.code}</p>
      <div className="arena-share__actions">
        <button type="button" className="btn btn-secondary" onClick={copy}><FiCopy aria-hidden="true" /> {state.copied ? 'Link copied' : 'Copy link'}</button>
        {typeof navigator !== 'undefined' && navigator.share && (
          <button type="button" className="btn btn-secondary" onClick={share}><FiShare2 aria-hidden="true" /> Share</button>
        )}
      </div>
      {state.error && <p className="arena-error" role="alert">{state.error}</p>}
    </div>
  );
}

function Results({ match, onPlayAgain, starting, back }) {
  const [dailyRank, setDailyRank] = useState(null);
  const completed = match.status === 'completed';

  useEffect(() => {
    if (match.mode !== 'daily' || !completed) return;
    api.arena.getLeaderboard('today')
      .then((response) => setDailyRank(response.data.me ? { rank: response.data.me.rank, of: response.data.participants } : null))
      .catch(() => {});
  }, [match.mode, completed]);

  const opponent = match.opponent;
  const versus = opponent && completed
    ? match.score > opponent.score ? 'won' : match.score < opponent.score ? 'lost' : 'drew'
    : null;
  const headline = !completed ? 'Match ended early'
    : versus === 'won' ? `You beat ${opponent.name}!`
      : versus === 'lost' ? `${opponent.name} wins this time`
        : versus === 'drew' ? `It’s a draw with ${opponent.name}`
          : match.accuracy >= 80 ? 'Brilliant match!' : match.accuracy >= 50 ? 'Good match!' : 'Match complete';

  return (
    <div className="arena-results">
      <section className="arena-results__hero" aria-labelledby="arena-results-title">
        <p className="arena-eyebrow">{modeLabel(match)}</p>
        <h1 id="arena-results-title">{headline}</h1>
        <p className="arena-results__score"><strong>{match.score.toLocaleString()}</strong> points</p>
        <dl className="arena-results__facts">
          <div><dt>Correct</dt><dd>{match.correct_count}/{match.total}</dd></div>
          <div><dt>Accuracy</dt><dd>{match.accuracy}%</dd></div>
          <div><dt>Best streak</dt><dd>{match.best_streak}</dd></div>
          {match.xp_awarded > 0 && <div><dt>Stars earned</dt><dd>+{match.xp_awarded}</dd></div>}
        </dl>
        {dailyRank && <p className="arena-results__rank">You’re <strong>#{dailyRank.rank}</strong> of {dailyRank.of} in your class today.</p>}
        {opponent && completed && (
          <p className="arena-results__versus">
            You <strong>{match.score.toLocaleString()}</strong> · {opponent.name} <strong>{opponent.score.toLocaleString()}</strong>
            {opponent.code && <> · <Link to={`/arena/challenge/${opponent.code}`}>See everyone who played</Link></>}
          </p>
        )}
        <div className="arena-results__actions">
          <button type="button" className="btn btn-primary" onClick={onPlayAgain} disabled={starting}>
            {match.mode === 'training' ? 'Play again' : 'Play a quick match'}
          </button>
          <Link to={back.to} className="btn btn-secondary">{back.label}</Link>
        </div>
      </section>

      {completed && <ChallengeShare matchId={match.id} />}

      <section className="arena-panel" aria-labelledby="arena-review-title">
        <h2 id="arena-review-title" className="arena-panel__title">Review your answers</h2>
        <ol className="arena-review">
          {(match.review || []).map((entry) => (
            <li key={`${entry.index}-${entry.item_id}`} className={`arena-review__item ${entry.correct ? 'is-correct' : 'is-wrong'}`}>
              <div className="arena-review__head">
                <span className="arena-review__num">{entry.index + 1}</span>
                <MathText className="arena-review__prompt" text={entry.prompt} />
                <span className="arena-review__points">{pointsLabel(entry.points)}</span>
              </div>
              {entry.available && (
                <div className="arena-review__body">
                  <p>
                    Your answer: {entry.given ? <MathText as="strong" text={entry.given} /> : <em>{entry.timed_out ? 'no answer in time' : 'no answer'}</em>}
                  </p>
                  {!entry.correct && <p>Correct answer: <MathText as="strong" text={entry.answer} /></p>}
                  {entry.explanation && <MathText as="p" className="arena-review__why" text={entry.explanation} />}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export default function ArenaMatch() {
  // Games (KG1–B3) open matches too; send those players back to Games.
  const location = useLocation();
  const back = location.state?.backTo === '/games'
    ? { to: '/games', label: 'Back to Games' }
    : { to: '/arena', label: 'Back to Arena' };
  const { matchId } = useParams();
  const navigate = useNavigate();
  const [match, setMatch] = useState(null);
  const [phase, setPhase] = useState('loading');
  const [question, setQuestion] = useState(null);
  const [result, setResult] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [finished, setFinished] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [error, setError] = useState('');
  const [pendingAnswer, setPendingAnswer] = useState(undefined);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [celebrate, setCelebrate] = useState(null);
  const [starting, setStarting] = useState(false);
  const deadlineRef = useRef(0);
  const submittingRef = useRef(false);
  usePageTitle(phase === 'results' ? 'Arena results' : 'Arena match');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await api.arena.getMatch(matchId);
      const next = response.data.match;
      setMatch(next);
      setResult(null);
      setChosen(null);
      setConfirmLeave(false);
      // Each question (and the results) starts at the top, where the score
      // and timer are, even when Next was tapped further down the page.
      window.scrollTo({ top: 0 });
      if (next.status === 'in_progress' && next.question) {
        deadlineRef.current = Date.now() + next.question.time_remaining_ms;
        setRemainingMs(next.question.time_remaining_ms);
        setQuestion(next.question);
        setPhase('question');
      } else {
        setQuestion(null);
        setPhase('results');
      }
    } catch (loadError) {
      setError(loadError.status === 404 ? 'We couldn’t find this match.' : loadError.message || 'We couldn’t load the match.');
      setPhase('error');
    }
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  const submit = useCallback(async (answer) => {
    if (!question || submittingRef.current) return;
    submittingRef.current = true;
    setChosen(answer);
    setPendingAnswer(answer);
    setError('');
    try {
      const response = await api.arena.answer(matchId, { itemId: question.item_id, answer });
      const { result: outcome, match: summary, finished: done } = response.data;
      setResult(outcome);
      setMatch((previous) => ({ ...previous, ...summary, streak: outcome.streak }));
      setFinished(done);
      setPhase('feedback');
      setPendingAnswer(undefined);
      playUiSound(outcome.correct ? 'success' : 'error');
      if (done) {
        playUiSound('courseComplete');
        if (summary.accuracy >= 80) setCelebrate('cannons');
      }
    } catch (submitError) {
      if (submitError.status === 409) {
        setPendingAnswer(undefined);
        await load();
      } else {
        setError(submitError.message || 'Your answer didn’t send. Check your connection and try again.');
      }
    } finally {
      submittingRef.current = false;
    }
  }, [load, matchId, question]);

  // Display countdown; at zero, tell the server the question went unanswered.
  useEffect(() => {
    if (phase !== 'question' || !question) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, deadlineRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0 && pendingAnswer === undefined) submit(null);
    }, 100);
    return () => clearInterval(timer);
  }, [phase, question, submit, pendingAnswer]);

  const next = useCallback(() => {
    if (finished && match?.opponent && match.score > match.opponent.score) setCelebrate('grand');
    setPhase('loading');
    load();
  }, [finished, load, match]);

  const leave = async () => {
    if (match?.mode !== 'daily') {
      try { await api.arena.forfeit(matchId); } catch { /* the hub still opens */ }
    }
    navigate(back.to);
  };

  const playAgain = async () => {
    setStarting(true);
    try {
      const options = match.mode === 'training' ? { round: match.round, subjectSlug: match.subject_slug } : {};
      const response = await api.arena.startMatch({ mode: 'training', ...options });
      setFinished(false);
      setCelebrate(null);
      navigate(`/arena/match/${response.data.match.id}`, { replace: true, state: location.state });
    } catch (startError) {
      setError(startError.message || 'We couldn’t start a new match.');
    } finally {
      setStarting(false);
    }
  };

  if (phase === 'error') {
    return (
      <section className="arena arena-match">
        <div className="arena-empty" role="alert">
          <p>{error}</p>
          <div className="arena-results__actions">
            <button type="button" className="btn btn-secondary" onClick={load}>Try again</button>
            <Link to={back.to} className="btn btn-primary">{back.label}</Link>
          </div>
        </div>
      </section>
    );
  }
  if (!match || phase === 'loading') {
    return <section className="arena arena-match"><p role="status" className="arena-muted">{match ? 'Loading the next question…' : 'Loading your match…'}</p></section>;
  }

  if (phase === 'results') {
    return (
      <section className="arena arena-match">
        <ConfettiOverlay active={Boolean(celebrate)} mode={celebrate || 'burst'} emojis={['🏆', '🎉', '⭐']} onDone={() => setCelebrate(null)} />
        {error && <p className="arena-error" role="alert">{error}</p>}
        <Results match={match} onPlayAgain={playAgain} starting={starting} back={back} />
      </section>
    );
  }

  return (
    <section className="arena arena-match">
      <Scorebar match={match} question={question} onLeave={() => setConfirmLeave(true)} />
      {confirmLeave && (
        <div className="arena-confirm" role="alertdialog" aria-labelledby="arena-leave-title">
          <p id="arena-leave-title">
            {match.mode === 'daily'
              ? 'Leave for now? You can come back to today’s challenge later, but the clock on this question keeps running.'
              : 'Leave this match? It will end, and points you’ve scored so far won’t count.'}
          </p>
          <div className="arena-results__actions">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmLeave(false)}>Keep playing</button>
            <button type="button" className="btn btn-primary" onClick={leave}>Leave</button>
          </div>
        </div>
      )}
      {phase === 'question' && <Timer remainingMs={remainingMs} limitSeconds={question.time_limit_seconds} />}
      <QuestionCard question={question} onAnswer={submit} disabled={phase !== 'question' || pendingAnswer !== undefined} result={result} chosen={chosen} />
      {error && (
        <div className="arena-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => { const answer = pendingAnswer; setPendingAnswer(undefined); submit(answer ?? null); }}>Send again</button>
        </div>
      )}
      {phase === 'feedback' && result && <Feedback result={result} finished={finished} onNext={next} />}
    </section>
  );
}
