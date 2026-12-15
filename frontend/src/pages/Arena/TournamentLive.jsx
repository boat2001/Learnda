// One class's tournament, live.
//
// The live final: everyone in the class gets the same question at the same
// moment, with a shared countdown, then the answer is revealed and the
// scoreboard moves. Around it: this week's class board and who is playing
// Arena matches right now. Anyone can watch; only the class's own learners
// can play. Kindergarten plays for stars, with longer timers and no ranks.
//
// The API runs on serverless functions, so this page polls: every ~2 s while
// a final is running, every 10 s otherwise. The countdown ticks locally.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MdArrowBack, MdCheckCircle, MdCancel, MdLiveTv, MdPeople, MdTimer, MdVisibility } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import usePageTitle from '../../hooks/usePageTitle';
import GuestGateModal from '../../components/auth/GuestGateModal';
import MathText from '../../components/common/MathText';
import { getClassLevel } from '../../constants/education';
import { playUiSound } from '../../utils/uiSounds';
import { clock, finalTimeLabel, scoreLabel } from './tournamentFormat';
import './Arena.css';
import { RowsSkeleton } from '../../components/common/Skeletons';

const LIVE_PHASES = new Set(['lobby', 'question', 'reveal']);

function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function Scoreboard({ title, entries, gentle, emptyText }) {
  return (
    <section className="arena-panel arena-board" aria-label={title}>
      <h2 className="arena-panel__title">{title}</h2>
      {!entries.length ? <p className="arena-muted">{emptyText}</p> : (
        <ol className="arena-board__list">
          {entries.map((entry, i) => (
            <li key={entry.user_id || i} className={`arena-board__row${!gentle && entry.rank <= 3 ? ` is-top is-top-${entry.rank}` : ''}`}>
              <span className="arena-board__rank">{gentle ? '★' : entry.rank}</span>
              <span className="arena-board__name">{entry.name}</span>
              <span className="arena-board__points">{scoreLabel(entry.score ?? entry.points, gentle)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PlayingNow({ players, gentle }) {
  return (
    <section className="arena-panel" aria-labelledby="tourney-now-title">
      <h2 id="tourney-now-title" className="arena-panel__title"><MdPeople aria-hidden="true" /> Playing now</h2>
      {!players.length ? <p className="arena-muted">Nobody is mid-match right now.</p> : (
        <ul className="tourney-now">
          {players.map((p) => (
            <li key={p.match_id}>
              <span className="tourney-now__dot" aria-hidden="true" />
              <strong>{p.name}</strong>
              <span>Question {Math.min(p.answered + 1, p.total)} of {p.total}</span>
              <span className="tourney-now__score">{scoreLabel(p.score, gentle)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FinalPanel({ final, me, canPlay, isAuthenticated, ownClass, remainingMs, onJoin, onAnswer, joining, picked, answerError }) {
  const { phase, question, gentle, tally } = final;
  const [typed, setTyped] = useState('');
  useEffect(() => { setTyped(''); }, [final.index]);
  const playing = canPlay && me?.joined;
  const canAnswer = playing && phase === 'question' && !me?.answered_current && !picked;
  const ownLabel = getClassLevel(ownClass)?.label || ownClass;

  let status;
  if (phase === 'upcoming') status = `Next live final ${finalTimeLabel(final.starts_at)}. The lobby opens two minutes before.`;
  else if (phase === 'lobby') status = `Starting in ${clock(remainingMs)}`;
  else if (phase === 'question') status = `Question ${final.index + 1} of ${final.total} · ${clock(remainingMs)}`;
  else if (phase === 'reveal') status = `Answer for question ${final.index + 1} of ${final.total}`;
  else status = 'This final has finished.';

  const joinArea = () => {
    if (phase === 'finished' || phase === 'upcoming') return null;
    if (!isAuthenticated) {
      return <button type="button" className="btn btn-primary" onClick={onJoin}>Join the final</button>;
    }
    if (!ownClass) return <Link className="btn btn-primary" to="/learn">Set your class to play</Link>;
    if (!canPlay) {
      return (
        <p className="tourney-watching">
          <MdVisibility aria-hidden="true" /> You’re watching. Your tournament is{' '}
          <Link to={`/arena/tournaments/${ownClass}`}>{ownLabel}</Link>.
        </p>
      );
    }
    if (!me?.joined) {
      return (
        <button type="button" className="btn btn-primary" onClick={onJoin} disabled={joining}>
          {joining ? 'Joining…' : phase === 'lobby' ? 'Join the final' : 'Jump in now'}
        </button>
      );
    }
    return <p className="tourney-joined"><MdCheckCircle aria-hidden="true" /> You’re in! {scoreLabel(me.score, gentle)} so far.</p>;
  };

  const optionClass = (option) => {
    if (phase !== 'reveal' || !question?.answer) return picked === option ? ' is-picked' : '';
    if (option === question.answer) return ' is-correct';
    if (picked === option || me?.current_result?.answer === option) return ' is-wrong';
    return '';
  };

  return (
    <section className={`tourney-final tourney-final--${phase}${gentle ? ' is-gentle' : ''}`} aria-live="polite">
      <div className="tourney-final__head">
        <span className="tourney-live-badge"><MdLiveTv aria-hidden="true" /> Live final</span>
        <span className="tourney-final__status"><MdTimer aria-hidden="true" /> {status}</span>
      </div>

      {phase === 'question' && (
        <div className="tourney-final__bar" aria-hidden="true">
          <span style={{ width: `${Math.max(0, Math.min(100, (remainingMs / (final.question_seconds * 1000)) * 100))}%` }} />
        </div>
      )}

      {question && (phase === 'question' || phase === 'reveal') && (
        <div className="tourney-question">
          <p className="arena-eyebrow">{question.round_name}{question.topic_title ? ` · ${question.topic_title}` : ''}</p>
          <MathText as="h2" className="tourney-question__prompt" text={question.prompt} />
          {gentle && <p className="arena-muted">Ask a grown-up to read it with you. Every right answer wins a star!</p>}
          {question.type === 'short_answer' ? (
            canAnswer ? (
              <form className="tourney-question__typed" onSubmit={(event) => { event.preventDefault(); if (typed.trim()) onAnswer(typed.trim()); }}>
                <input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Type your answer" autoComplete="off" maxLength={200} />
                <button type="submit" className="btn btn-primary" disabled={!typed.trim()}>Answer</button>
              </form>
            ) : phase === 'reveal' ? <p className="tourney-answer">Answer: <strong>{question.answer}</strong></p> : null
          ) : (
            <div className={`tourney-options${gentle ? ' tourney-options--big' : ''}`}>
              {question.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`tourney-option${optionClass(option)}`}
                  disabled={!canAnswer}
                  onClick={() => onAnswer(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          )}
          {playing && phase === 'question' && (me?.answered_current || picked) && <p className="arena-muted">Answer locked in. Wait for the reveal…</p>}
          {phase === 'reveal' && playing && me?.current_result && (
            <p className={`tourney-result ${me.current_result.correct ? 'is-right' : 'is-wrong'}`}>
              {me.current_result.correct ? <MdCheckCircle aria-hidden="true" /> : <MdCancel aria-hidden="true" />}
              {me.current_result.correct
                ? gentle ? 'Well done! You won a star.' : `Correct! +${me.current_result.points}`
                : 'Not this time.'}
            </p>
          )}
          {phase === 'reveal' && question.explanation && <p className="arena-panel__text">{question.explanation}</p>}
          {tally && (phase === 'reveal' || tally.answered > 0) && (
            <p className="arena-muted">
              {phase === 'reveal' ? `${tally.correct} of ${tally.answered} got it right.` : `${tally.answered} answered so far.`}
            </p>
          )}
          {answerError && <p className="arena-error" role="alert">{answerError}</p>}
        </div>
      )}

      {phase === 'lobby' && <p className="arena-panel__text">{final.scoreboard.players} {final.scoreboard.players === 1 ? 'player has' : 'players have'} joined.</p>}
      {phase === 'finished' && me?.joined && (
        <p className="tourney-joined"><MdCheckCircle aria-hidden="true" /> You finished with {scoreLabel(me.score, gentle)}{me.xp_awarded ? ` and earned ${me.xp_awarded} stars` : ''}.</p>
      )}

      <div className="tourney-final__actions">{joinArea()}</div>
    </section>
  );
}

export default function TournamentLive() {
  const { classLevel } = useParams();
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState({ loading: true, data: null, error: '', receivedAt: 0 });
  const [joining, setJoining] = useState(false);
  const [picked, setPicked] = useState(null);
  const [answerError, setAnswerError] = useState('');
  const [gate, setGate] = useState(false);
  const timer = useRef(null);
  const label = getClassLevel(classLevel)?.label || classLevel;
  usePageTitle(`${label} tournament`);

  const data = state.data;
  const final = data?.final || null;
  const live = Boolean(final && LIVE_PHASES.has(final.phase));
  const now = useNow(Boolean(final));
  const remainingMs = final ? Math.max(0, final.remaining_ms - (now - state.receivedAt)) : 0;

  const load = useCallback(async () => {
    try {
      const res = await api.arena.getTournament(classLevel);
      setState({ loading: false, data: res.data, error: '', receivedAt: Date.now() });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: s.data ? '' : err.message || 'We couldn’t load this tournament.' }));
    }
  }, [classLevel]);

  // Poll: fast while a final is running, slower otherwise, and right away
  // when the local countdown reaches the next phase.
  useEffect(() => {
    clearTimeout(timer.current);
    const delay = live ? Math.min(2000, Math.max(300, remainingMs + 150)) : 10000;
    timer.current = setTimeout(load, state.loading ? 0 : delay);
    return () => clearTimeout(timer.current);
  }, [load, state.receivedAt, live]);

  // A new question clears the last pick.
  const questionKey = final ? `${final.session_id}:${final.index}` : '';
  useEffect(() => { setPicked(null); setAnswerError(''); }, [questionKey]);
  useEffect(() => { if (final?.phase === 'reveal' && data?.me?.current_result?.correct) playUiSound('formSubmit'); }, [final?.phase, data?.me?.current_result?.correct]);
  useEffect(() => { if (isAuthenticated) setGate(false); }, [isAuthenticated]);

  const handleJoin = useCallback(async () => {
    if (!isAuthenticated) { setGate(true); return; }
    setJoining(true);
    try {
      const res = await api.arena.joinFinal(classLevel, final.session_id);
      setState((s) => ({ ...s, data: { ...s.data, me: res.data.me } }));
      playUiSound('formSubmit');
    } catch (err) {
      setAnswerError(err.message || 'We couldn’t add you to the final.');
    } finally {
      setJoining(false);
    }
  }, [isAuthenticated, classLevel, final?.session_id]);

  const handleAnswer = useCallback(async (answer) => {
    setPicked(answer);
    setAnswerError('');
    playUiSound('quizOptionSelect');
    try {
      await api.arena.answerFinal(classLevel, { sessionId: final.session_id, index: final.index, answer });
      setState((s) => ({ ...s, data: { ...s.data, me: { ...s.data.me, answered_current: true } } }));
    } catch (err) {
      setPicked(null);
      setAnswerError(err.message || 'That answer didn’t reach us in time.');
    }
  }, [classLevel, final?.session_id, final?.index]);

  if (state.loading && !data) return <section className="arena"><RowsSkeleton label={`Opening the ${label} tournament`} /></section>;
  if (state.error && !data) {
    return (
      <section className="arena">
        <div className="arena-empty" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={load}>Try again</button>
        </div>
      </section>
    );
  }

  const gentle = data.gentle;
  return (
    <section className="arena tourney">
      <Link to="/arena/tournaments" className="tourney__back"><MdArrowBack aria-hidden="true" /> All class tournaments</Link>
      <header className="tourney-head">
        <h1>{data.class_label} tournament</h1>
        <p className="arena-panel__text">
          {gentle
            ? 'A gentle tournament for little learners: a star for every right answer, and no one loses points.'
            : 'Every Arena match this week counts towards the class board. Live finals run every day at 4 pm and 7 pm.'}
        </p>
      </header>

      {final
        ? (
          <FinalPanel
            final={final}
            me={data.me}
            canPlay={data.can_play}
            isAuthenticated={isAuthenticated}
            ownClass={data.own_class}
            remainingMs={remainingMs}
            onJoin={handleJoin}
            onAnswer={handleAnswer}
            joining={joining}
            picked={picked}
            answerError={answerError}
          />
        )
        : (
          <div className="arena-empty">
            <p>Live finals for {data.class_label} start once its Arena questions are published.</p>
          </div>
        )}

      <div className="arena-grid">
        <div className="arena-grid__main">
          {final && final.phase !== 'upcoming' && (
            <Scoreboard
              title={final.phase === 'finished' ? 'Final results' : 'Live scoreboard'}
              entries={final.scoreboard.entries}
              gentle={gentle}
              emptyText="No one has joined this final yet."
            />
          )}
          <PlayingNow players={data.playing_now} gentle={gentle} />
        </div>
        <div className="arena-grid__side">
          <Scoreboard
            title={`This week · ${data.week.participants} ${data.week.participants === 1 ? 'player' : 'players'}`}
            entries={data.week.entries}
            gentle={gentle}
            emptyText="No points on the board yet this week. Be the first!"
          />
          {data.can_play && <Link className="btn btn-secondary" to="/arena">Play a match to climb the board</Link>}
        </div>
      </div>

      {gate && (
        <GuestGateModal
          feature={`Play in the ${data.class_label} tournament`}
          message="Tournament scores go on your class board, so playing needs a free account. Watching is always open."
          onClose={() => setGate(false)}
        />
      )}
    </section>
  );
}
