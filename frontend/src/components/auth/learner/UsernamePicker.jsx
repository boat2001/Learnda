// Make a username: the learner types one and sees straight away if it is free.
// After three that are taken, we offer ideas made from their name. The
// username is their Learnda ID. Used at registration and in Settings › My PIN.
//
// onChange(username) is called with a free username, or '' while there is none.
import { useEffect, useRef, useState } from 'react';
import { FiCheckCircle, FiRefreshCw, FiXCircle } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { accessErrorMessage } from '../accessErrors';

const MIN = 4;
const MAX = 10;
const CHECK_DELAY_MS = 600;
const TRIES_BEFORE_IDEAS = 3;

/** Same shape rule as the server's usernameProblem; null while still typing. */
function shapeProblem(text) {
  if (/^[0-9]/.test(text)) return 'Start with a letter.';
  if (/[0-9][a-z]/.test(text)) return 'Put the numbers at the end, like ama27.';
  if (/[0-9]{5}/.test(text)) return 'Use four numbers or fewer.';
  if (/^[a-z][0-9]/.test(text)) return 'Start with at least two letters.';
  return null;
}

export default function UsernamePicker({ name, value, onChange }) {
  const [text, setText] = useState(value || '');
  // idle | checking | free | taken | problem | error
  const [status, setStatus] = useState(value ? 'free' : 'idle');
  const [message, setMessage] = useState('');
  const [ideas, setIdeas] = useState([]);
  const [helping, setHelping] = useState(false);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [ideasError, setIdeasError] = useState('');
  const timer = useRef(null);
  const request = useRef(0);
  const taken = useRef(new Set());
  const shown = useRef(new Set());

  useEffect(() => () => {
    clearTimeout(timer.current);
    request.current += 1;
  }, []);

  const loadIdeas = async () => {
    setLoadingIdeas(true);
    setIdeasError('');
    try {
      let next = await learnerAccessApi.usernames(name, [...shown.current]);
      if (!next.length && shown.current.size) {
        // Every idea has been seen: start again from the first ones.
        shown.current.clear();
        next = await learnerAccessApi.usernames(name, []);
      }
      next.forEach((idea) => shown.current.add(idea));
      setIdeas(next);
    } catch (err) {
      setIdeasError(accessErrorMessage(err));
    } finally {
      setLoadingIdeas(false);
    }
  };

  const check = async (username) => {
    const id = request.current += 1;
    setStatus('checking');
    try {
      const result = await learnerAccessApi.checkUsername(username, name);
      if (request.current !== id) return;
      if (result.available) {
        setStatus('free');
        onChange(username);
        return;
      }
      setStatus(result.reason === 'taken' ? 'taken' : 'problem');
      setMessage(result.message || '');
      if (result.reason === 'taken') {
        taken.current.add(username);
        if (taken.current.size >= TRIES_BEFORE_IDEAS && !helping) {
          setHelping(true);
          void loadIdeas();
        }
      }
    } catch (err) {
      if (request.current !== id) return;
      setStatus('error');
      setMessage(accessErrorMessage(err));
    }
  };

  const type = (raw) => {
    const next = raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, MAX);
    if (next === text) return;
    clearTimeout(timer.current);
    request.current += 1; // an answer about the old text no longer matters
    setText(next);
    onChange('');
    const problem = shapeProblem(next);
    setMessage(problem || '');
    setStatus(problem ? 'problem' : 'idle');
    if (!problem && next.length >= MIN) timer.current = setTimeout(() => check(next), CHECK_DELAY_MS);
  };

  const pickIdea = (idea) => {
    clearTimeout(timer.current);
    request.current += 1;
    setText(idea);
    setMessage('');
    setStatus('free');
    onChange(idea);
  };

  const line = {
    idle: `${MIN} to ${MAX} letters. You can add numbers at the end.`,
    checking: 'Checking…',
    free: <><FiCheckCircle aria-hidden="true" /> Yes! {text} is all yours.</>,
    taken: <><FiXCircle aria-hidden="true" /> Someone already has {text}. Try another!</>,
    problem: message,
    error: message,
  }[status];

  return (
    <div className="la-usernames">
      <label className="la-field">
        <span>Username</span>
        <input
          className={`la-id-input la-username-input is-${status}`}
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. kwame"
          value={text}
          aria-invalid={status === 'taken' || status === 'problem'}
          aria-describedby="la-username-status"
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <p id="la-username-status" className={`la-username-status is-${status}`} role="status">{line}</p>
      {status === 'error' ? <button type="button" className="la-link la-center" onClick={() => check(text)}>Check again</button> : null}

      {helping ? (
        <div className="la-usernames__ideas">
          <p className="la-lead">Need a hand? These are free. Tap one!</p>
          <div className="la-usernames__list" role="group" aria-label="Free usernames" aria-busy={loadingIdeas}>
            {ideas.map((idea) => (
              <button key={idea} type="button" aria-pressed={text === idea} className={`la-username ${text === idea ? 'is-on' : ''}`} onClick={() => pickIdea(idea)}>
                {idea}
              </button>
            ))}
          </div>
          {ideasError ? <p className="la-error" role="alert">{ideasError}</p> : null}
          <button type="button" className="la-link la-center la-usernames__more" disabled={loadingIdeas} onClick={loadIdeas}>
            <FiRefreshCw aria-hidden="true" /> {ideasError ? 'Try again' : 'Show me more'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
