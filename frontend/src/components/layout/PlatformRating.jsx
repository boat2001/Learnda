// "Rate Learnda" in the footer.
//
// Shows what everyone thinks (average and a row of stars), then asks with
// five faces. After a face, a few optional tap-to-pick reasons (no free text:
// many of our users are children, so nothing personal can be typed in), then
// Send. Once sent it says thank you for a few seconds, then the faces come
// back so anyone can rate again. The server counts only each rater's latest
// rating.
import { useEffect, useState } from 'react';
import { FiCheck, FiSend } from 'react-icons/fi';
import { MdSentimentVeryDissatisfied, MdSentimentDissatisfied, MdSentimentNeutral, MdSentimentSatisfied, MdSentimentVerySatisfied } from 'react-icons/md';
import api from '../../services/api';

const OPTIONS = [
  { label: 'Needs work', Icon: MdSentimentVeryDissatisfied, tone: 'pink' },
  { label: 'Could be better', Icon: MdSentimentDissatisfied, tone: 'orange' },
  { label: 'Okay', Icon: MdSentimentNeutral, tone: 'amber' },
  { label: 'Good', Icon: MdSentimentSatisfied, tone: 'green' },
  { label: 'Love it!', Icon: MdSentimentVerySatisfied, tone: 'blue' },
];
// Reasons to tap, matched to the mood of the rating.
const LIKES = ['Fun lessons', 'Easy to use', 'Helps with exams', 'Learnda Bee', 'Arena games', 'Clear explanations'];
const FIXES = ['Hard to use', 'Too slow', 'Lessons are confusing', 'Not enough lessons', 'Too many errors', 'Hard to read'];
const MAX_REASONS = 3;
const STORAGE_KEY = 'learnda-platform-rating';
const RATER_KEY = 'learnda-rater-id';
const THANKS_MS = 5000;

/** A random id kept on this device, so the server can count a guest's latest rating once. */
function raterId() {
  try {
    let id = localStorage.getItem(RATER_KEY);
    if (!id) {
      id = window.crypto?.randomUUID?.() || `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(RATER_KEY, id);
    }
    return id;
  } catch { return undefined; }
}

const toneStyle = (tone) => (tone === 'pink'
  ? { '--face-ink': '#a52d50', '--face-tint': '#ffe8ef', '--face-color': '#e87897' }
  : { '--face-ink': `var(--ink-${tone})`, '--face-tint': `var(--tint-${tone})`, '--face-color': `var(--brand-${tone})` });

/** Five stars filled to the average, e.g. 4.3 fills four and a third. */
function StarRow({ value }) {
  return (
    <span className="platform-rating__stars" aria-hidden="true">
      <span className="platform-rating__stars-empty">★★★★★</span>
      <span className="platform-rating__stars-full" style={{ width: `${Math.max(0, Math.min(5, value)) * 20}%` }}>★★★★★</span>
    </span>
  );
}

export default function PlatformRating() {
  const [saved, setSaved] = useState(() => {
    try {
      const value = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isInteger(value) && value >= 1 && value <= 5 ? value : 0;
    } catch { return 0; }
  });
  const [rating, setRating] = useState(0);
  const [reasons, setReasons] = useState([]);
  const [thanking, setThanking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [burst, setBurst] = useState({ key: 0, rating: 0 });
  const [summary, setSummary] = useState(null);

  const loadSummary = () => api.request('/analytics/rating-summary')
    .then((result) => { if (result?.success) setSummary(result); })
    .catch(() => {});

  useEffect(() => { void loadSummary(); }, []);

  // The thank-you shows for a while, then the card is ready for a new rating.
  useEffect(() => {
    if (!thanking) return undefined;
    const timer = window.setTimeout(() => { setThanking(false); setRating(0); setReasons([]); }, THANKS_MS);
    return () => window.clearTimeout(timer);
  }, [thanking]);

  useEffect(() => {
    if (!burst.rating) return undefined;
    const timer = window.setTimeout(() => setBurst((previous) => ({ ...previous, rating: 0 })), 1100);
    return () => window.clearTimeout(timer);
  }, [burst]);

  const pick = (value) => {
    if (value !== rating) setReasons([]);
    setRating(value);
    setError('');
    setBurst((previous) => ({ key: previous.key + 1, rating: value }));
  };

  const toggleReason = (reason) => setReasons((current) => (current.includes(reason)
    ? current.filter((item) => item !== reason)
    : current.length >= MAX_REASONS ? current : [...current, reason]));

  const submit = async (event) => {
    event.preventDefault();
    if (!rating || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await api.request('/analytics/event', {
        method: 'POST',
        body: JSON.stringify({ eventName: 'platform_rating', properties: { rating, label: OPTIONS[rating - 1].label, reasons, source: 'footer', rater_id: raterId() } }),
      });
      if (!result?.success) throw new Error('Unable to save');
      setSaved(rating);
      setThanking(true);
      void loadSummary();
      try { localStorage.setItem(STORAGE_KEY, String(rating)); } catch { /* Keep the submitted rating in memory. */ }
    } catch {
      setError('Could not send just yet. Please try again.');
    } finally { setSending(false); }
  };

  const average = summary?.count > 0 ? Number(summary.average) : null;
  const choice = rating ? OPTIONS[rating - 1] : null;
  const reasonList = rating >= 4 ? LIKES : FIXES;
  const view = thanking && saved ? 'thanks' : choice ? 'reasons' : 'faces';

  return (
    <form className="platform-rating" onSubmit={submit}>
      <div className="platform-rating__head">
        {average !== null ? (
          <p className="platform-rating__summary" aria-label={`Rated ${average.toFixed(1)} out of 5 from ${summary.count} ${summary.count === 1 ? 'rating' : 'ratings'}`}>
            <strong>{average.toFixed(1)}</strong>
            <StarRow value={average} />
            <span>{summary.count.toLocaleString()} {summary.count === 1 ? 'rating' : 'ratings'}</span>
          </p>
        ) : (
          <p className="platform-rating__summary"><span>{summary ? 'Be the first to rate us' : 'Your voice helps us grow'}</span></p>
        )}
      </div>

      {/* Faces, reasons and thank-you share one spot, so the card never changes height. */}
      <div className="platform-rating__stage" data-view={view}>
        <fieldset className="platform-rating__view platform-rating__view--faces" disabled={sending || view !== 'faces'} aria-hidden={view !== 'faces'}>
          <legend>How is Learnda for you?</legend>
          <div className="platform-rating__faces">
            {OPTIONS.map(({ label, Icon, tone }, index) => (
              <label key={label} className="platform-rating__choice" style={toneStyle(tone)}>
                <input type="radio" name="platform-rating" value={index + 1} checked={rating === index + 1} onChange={() => pick(index + 1)} aria-label={`${index + 1} out of 5: ${label}`} />
                <span className="platform-rating__face" title={label}><Icon aria-hidden="true" /></span>
              </label>
            ))}
            {burst.rating > 0 && (
              <span className="platform-rating__burst" key={burst.key} aria-hidden="true" style={{ left: `${(burst.rating - 0.5) * 20}%` }}>
                {Array.from({ length: 7 }, (_, index) => <i key={index} style={{ '--spark-x': `${(index - 3) * 12}px`, '--spark-y': `${-35 - (index % 3) * 12}px`, '--spark-delay': `${index * 35}ms`, '--spark-color': `var(--brand-${['amber', 'orange', 'blue', 'green'][index % 4]})` }}>{index % 2 ? '✦' : '★'}</i>)}
              </span>
            )}
          </div>
        </fieldset>

        <fieldset className="platform-rating__view platform-rating__view--reasons" disabled={sending || view !== 'reasons'} aria-hidden={view !== 'reasons'} aria-labelledby="platform-rating-reasons-q">
          <div className="platform-rating__reasons-head">
            {choice && (
              <button type="button" className="platform-rating__mini-face" style={toneStyle(choice.tone)} onClick={() => setRating(0)} title="Pick a different face" aria-label={`You picked ${choice.label}. Pick a different face`}>
                <choice.Icon aria-hidden="true" />
              </button>
            )}
            <p className="platform-rating__question" id="platform-rating-reasons-q">
              {rating >= 4 ? 'What do you like most?' : 'What should we fix?'}
              <span className={error ? 'is-error' : ''} role={error ? 'alert' : undefined}>{error || `Pick up to ${MAX_REASONS}, if you like`}</span>
            </p>
          </div>
          {/* Reasons and the send button share one row, so this step is no
              taller than the faces and the card keeps one height. */}
          <div className="platform-rating__send-row">
            <div className="platform-rating__chips">
              {reasonList.map((reason) => (
                <button key={reason} type="button" className={`platform-rating__chip${reasons.includes(reason) ? ' is-on' : ''}`} aria-pressed={reasons.includes(reason)} onClick={() => toggleReason(reason)}>
                  {reason}
                </button>
              ))}
            </div>
            <button className="platform-rating__submit" type="submit" disabled={sending || view !== 'reasons'} aria-label={sending ? 'Sending rating' : 'Send rating'}>
              <FiSend aria-hidden="true" /> {sending ? '…' : 'Send'}
            </button>
          </div>
        </fieldset>

        <div className="platform-rating__view platform-rating__view--thanks" role="status" aria-hidden={view !== 'thanks'}>
          {view === 'thanks' && saved > 0 && (
            <div className="platform-rating__thanks">
              <span className="platform-rating__thanks-face" style={toneStyle(OPTIONS[saved - 1].tone)}>
                {(() => { const SavedIcon = OPTIONS[saved - 1].Icon; return <SavedIcon aria-hidden="true" />; })()}
              </span>
              <strong><FiCheck aria-hidden="true" /> Thanks for helping Learnda grow!</strong>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
