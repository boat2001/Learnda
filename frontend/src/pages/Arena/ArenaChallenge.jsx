// A shared challenge: who set it, what they scored, everyone who has played
// it, and a button to play the same questions.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MdGroupAdd } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { playUiSound } from '../../utils/uiSounds';
import './Arena.css';
import { RowsSkeleton } from '../../components/common/Skeletons';

export default function ArenaChallenge() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, challenge: null, error: '' });
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState('');
  usePageTitle('Arena challenge');

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, challenge: null, error: '' });
    api.arena.getChallenge(code)
      .then((response) => { if (!cancelled) setState({ loading: false, challenge: response.data, error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, challenge: null, error: error.message || 'We couldn’t open this challenge.' }); });
    return () => { cancelled = true; };
  }, [code]);

  const accept = async () => {
    setAccepting(true);
    setAcceptError('');
    try {
      const response = await api.arena.acceptChallenge(code);
      playUiSound('formSubmit');
      navigate(`/arena/match/${response.data.match.id}`);
    } catch (error) {
      setAcceptError(error.message || 'We couldn’t start the challenge.');
      setAccepting(false);
    }
  };

  if (state.loading) return <section className="arena"><RowsSkeleton label="Opening the challenge" /></section>;
  if (state.error) {
    return (
      <section className="arena">
        <div className="arena-empty" role="alert">
          <h1>Challenge not found</h1>
          <p>{state.error}</p>
          <Link to="/arena" className="btn btn-primary">Back to Arena</Link>
        </div>
      </section>
    );
  }

  const c = state.challenge;
  const attempt = c.attempt;
  return (
    <section className="arena">
      <div className="arena-challenge">
        <div className="arena-join__icon" aria-hidden="true"><MdGroupAdd /></div>
        <p className="arena-eyebrow">Challenge {c.code}</p>
        <h1>{c.owner.is_you ? 'Your challenge' : `${c.owner.name} challenges you`}</h1>
        <p>
          {c.total} questions · {c.round_name} · {c.class_label}.
          {' '}{c.owner.is_you ? 'You' : c.owner.name} scored <strong>{c.owner_score.toLocaleString()}</strong> points with {c.owner_correct} correct.
        </p>
        {attempt ? (
          <div className="arena-results__actions">
            <Link to={`/arena/match/${attempt.id}`} className="btn btn-primary">
              {attempt.status === 'in_progress' ? 'Continue your attempt' : 'See your result'}
            </Link>
            <Link to="/arena" className="btn btn-secondary">Back to Arena</Link>
          </div>
        ) : c.can_play ? (
          <div className="arena-results__actions">
            <button type="button" className="btn btn-primary" onClick={accept} disabled={accepting}>{accepting ? 'Starting…' : 'Accept the challenge'}</button>
            <Link to="/arena" className="btn btn-secondary">Not now</Link>
          </div>
        ) : (
          <>
            <p className="arena-muted">{c.reason}</p>
            <Link to="/arena" className="btn btn-secondary">Back to Arena</Link>
          </>
        )}
        {acceptError && <p className="arena-error" role="alert">{acceptError}</p>}
      </div>

      <section className="arena-panel arena-board" aria-labelledby="arena-standings-title">
        <h2 id="arena-standings-title" className="arena-panel__title">Who’s played</h2>
        <ol className="arena-board__list">
          {c.standings.map((entry) => (
            <li key={entry.match_id} className={`arena-board__row${entry.rank <= 3 ? ` is-top is-top-${entry.rank}` : ''}`}>
              <span className="arena-board__rank">{entry.rank}</span>
              <span className="arena-board__name">{entry.name}{entry.is_owner && <small> (set the challenge)</small>}</span>
              <span className="arena-board__points">{entry.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}
