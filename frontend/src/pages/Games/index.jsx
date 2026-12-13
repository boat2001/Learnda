// Games: KG1–B3's play corner, in place of the Arena.
//
// No leaderboards, daily challenges or tournaments: just big, friendly game
// cards. Each game is an Arena round played the gentle way, on the same
// questions (routes/arena.js keeps the scoring on the server), and the match
// screen sends the child back here when they finish.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MdSportsEsports } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import usePageTitle from '../../hooks/usePageTitle';
import ClassHeader from '../../components/learning/ClassHeader';
import ClassTermModal from '../learn/ClassTermModal';
import GuestClassGate from '../learn/GuestClassGate';
import GuestGateModal from '../../components/auth/GuestGateModal';
import { getClassLabel } from '../../constants/education';
import { getSubjectVisual } from '../../constants/subjectVisuals';
import { readGuestClass, readGuestSchool, readGuestTerm, writeGuestClass, writeGuestSchool, writeGuestTerm } from '../../utils/guestProgress';
import { playUiSound } from '../../utils/uiSounds';
import { ClassPageSkeleton } from '../../components/common/Skeletons';
import './Games.css';

/** How each Arena round looks as a game for young children. */
const GAMES = {
  mixed: { emoji: '🎈', name: 'Surprise mix', line: 'A little bit of everything!', tone: 'amber' },
  general: { emoji: '🧠', name: 'Brainy questions', line: 'Show what you know.', tone: 'blue' },
  speed: { emoji: '🐆', name: 'Quick, quick!', line: 'Answer before the cheetah!', tone: 'orange' },
  true_false: { emoji: '👍', name: 'Yes or no?', line: 'Is it true? Thumbs up or down!', tone: 'green' },
  problem: { emoji: '🧩', name: 'Puzzle time', line: 'Think it through, step by step.', tone: 'navy' },
  riddle: { emoji: '🦉', name: 'Riddles', line: 'Read the clues, find the answer.', tone: 'amber' },
};

export default function Games() {
  usePageTitle('Games');
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [guestClass, setGuestClass] = useState(() => (isAuthenticated ? null : readGuestClass()));
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [subject, setSubject] = useState('');
  const [starting, setStarting] = useState(null);
  const [startError, setStartError] = useState('');
  const [gate, setGate] = useState(false);
  const [editing, setEditing] = useState(false);
  const classLevel = isAuthenticated ? user?.class_level : guestClass;

  useEffect(() => {
    if (!isAuthenticated && !guestClass) return undefined;
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    const request = isAuthenticated ? api.arena.getOverview() : api.arena.getPreview(guestClass);
    request
      .then((response) => { if (!cancelled) setState({ loading: false, data: response.data, error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, data: null, error: error.message || 'We couldn’t open the games.' }); });
    return () => { cancelled = true; };
  }, [isAuthenticated, guestClass, user?.class_level, attempt]);

  useEffect(() => { if (isAuthenticated) setGate(false); }, [isAuthenticated]);

  const guestDone = useCallback(({ classLevel: picked, term, schoolName }) => {
    writeGuestClass(picked);
    writeGuestTerm(term);
    if (schoolName !== undefined) writeGuestSchool(schoolName);
    setGuestClass(picked);
    setEditing(false);
  }, []);

  const play = async (round) => {
    if (!isAuthenticated) { setGate(true); return; }
    setStarting(round);
    setStartError('');
    playUiSound('lessonStart');
    try {
      const response = await api.arena.startMatch({ mode: 'training', round: round === 'mixed' ? null : round, subjectSlug: subject || null });
      navigate(`/arena/match/${response.data.match.id}`, { state: { backTo: '/games' } });
    } catch (error) {
      setStartError(error.message || 'That game didn’t start. Try again!');
      setStarting(null);
    }
  };

  if (!isAuthenticated && !guestClass) {
    return <GuestClassGate onDone={guestDone} subtitle="We’ll pick games for your class." hint="Pick your class to see your games." />;
  }

  const data = state.data;
  const header = (
    <>
      <ClassTermModal
        isOpen={editing}
        isAuthenticated={isAuthenticated}
        classLevel={classLevel}
        onPlaced={() => { setEditing(false); setAttempt((value) => value + 1); }}
        onGuestDone={guestDone}
        onClose={() => setEditing(false)}
      />
      <ClassHeader
        pageName="Games"
        Icon={MdSportsEsports}
        classLabel={data?.class_label || getClassLabel(classLevel)}
        term={isAuthenticated ? user?.academic_profile?.term || user?.term || null : readGuestTerm() || 'Term 1'}
        schoolName={isAuthenticated ? user?.school_name || null : readGuestSchool()}
        addSchoolTo={isAuthenticated ? '/settings?tab=school' : null}
        onEdit={() => setEditing(true)}
      />
    </>
  );

  if (state.loading && !data) return <section className="games">{header}<ClassPageSkeleton variant="tiles" withHeader={false} label="Opening Games" /></section>;
  if (state.error) {
    return (
      <section className="games">
        {header}
        <div className="games-empty" role="alert">
          <span aria-hidden="true">🙈</span>
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        </div>
      </section>
    );
  }
  if (!data?.total_items) {
    return (
      <section className="games">
        {header}
        <div className="games-empty">
          <span aria-hidden="true">🧸</span>
          <h2>Games for {data?.class_label || getClassLabel(classLevel)} are on their way!</h2>
          <p>New games open as your lessons are added. Shall we learn something first?</p>
          <Link to="/learn" className="btn btn-primary">📖 Open Learn</Link>
        </div>
      </section>
    );
  }

  const games = ['mixed', ...(data.rounds || []).map((round) => round.key)].filter((key) => GAMES[key]);
  const subjects = data.subjects || [];

  return (
    <section className="games">
      {header}

      <div className="games-hello">
        <h2>Pick a game! <span aria-hidden="true">🎉</span></h2>
        <p>No scores to worry about. Just play, learn and have fun.</p>
      </div>

      {subjects.length > 1 && (
        <div className="games-subjects" role="group" aria-label="Choose a subject">
          <button type="button" className={`games-subject${subject === '' ? ' is-on' : ''}`} aria-pressed={subject === ''} onClick={() => setSubject('')}>
            <span aria-hidden="true">🌈</span> All
          </button>
          {subjects.map((item) => {
            const { icon: Icon } = getSubjectVisual(item.slug);
            return (
              <button key={item.slug} type="button" className={`games-subject${subject === item.slug ? ' is-on' : ''}`} aria-pressed={subject === item.slug} onClick={() => { setSubject(item.slug); playUiSound('tab'); }}>
                <Icon aria-hidden="true" /> {item.name}
              </button>
            );
          })}
        </div>
      )}

      {startError && <p className="games-error" role="alert">{startError}</p>}

      <ul className="games-grid">
        {games.map((key) => {
          const game = GAMES[key];
          return (
            <li key={key}>
              <button type="button" className={`games-card games-card--${game.tone}`} onClick={() => play(key)} disabled={Boolean(starting)}>
                <span className="games-card__emoji" aria-hidden="true">{game.emoji}</span>
                <strong className="games-card__name">{game.name}</strong>
                <span className="games-card__line">{starting === key ? 'Getting ready…' : game.line}</span>
                <span className="games-card__play" aria-hidden="true">▶ Play</span>
              </button>
            </li>
          );
        })}
      </ul>

      {gate && (
        <GuestGateModal
          feature="Play games"
          message="Your games and stars are kept in your account, so playing needs a free account."
          onClose={() => setGate(false)}
        />
      )}
    </section>
  );
}
