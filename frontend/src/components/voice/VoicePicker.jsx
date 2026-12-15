// Lets a learner choose who reads their lessons aloud. Tapping a voice picks
// it and plays a short hello in that voice, so children choose by ear. The
// choice is kept on this device (utils/voice.js) and used for English lesson
// lines; the Bee and Twi lessons keep their own voices.
import { useEffect, useMemo, useState } from 'react';
import { getVoiceChoice, listVoices, setVoiceChoice, primeAudio, speak, stopSpeaking, VOICE_CHANGED } from '../../utils/voice';
import './VoicePicker.css';

const FACE = {
  'female|child': '👧🏾', 'male|child': '👦🏾',
  'female|young': '👩🏾', 'male|young': '👨🏾',
  'female|adult': '👩🏾‍🏫', 'male|adult': '👨🏾‍🏫',
  'female|older': '👵🏾', 'male|older': '👴🏾',
};
const KIND = {
  'female|child': 'Girl', 'male|child': 'Boy',
  'female|young': 'Young woman', 'male|young': 'Young man',
  'female|adult': 'Woman', 'male|adult': 'Man',
  'female|older': 'Grandma', 'male|older': 'Grandpa',
};

const faceFor = (v) => FACE[`${v.gender}|${v.age}`] || (v.gender === 'female' ? '👩🏾' : v.gender === 'male' ? '👨🏾' : '🙂');
const kindFor = (v) => KIND[`${v.gender}|${v.age}`] || (v.gender === 'female' ? 'Woman' : v.gender === 'male' ? 'Man' : 'Voice');

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'female', label: 'Women and girls', test: (v) => v.gender === 'female' },
  { key: 'male', label: 'Men and boys', test: (v) => v.gender === 'male' },
  { key: 'young', label: 'Young', test: (v) => v.age === 'child' || v.age === 'young' },
  { key: 'older', label: 'Older', test: (v) => v.age === 'adult' || v.age === 'older' },
];

export default function VoicePicker({ compact = false }) {
  const [voices, setVoices] = useState(null);
  const [chosen, setChosen] = useState(getVoiceChoice);
  const [playing, setPlaying] = useState(null);
  const [filter, setFilter] = useState('all');
  const [accent, setAccent] = useState('all');
  const [age, setAge] = useState('all');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setVoices(null);
    setError('');
    listVoices().then((list) => { if (live) setVoices(list); }).catch(() => {
      if (live) { setError('We could not load reading voices. Please try again.'); setVoices([]); }
    });
    const onChange = (event) => setChosen(event.detail?.id || null);
    window.addEventListener(VOICE_CHANGED, onChange);
    return () => { live = false; window.removeEventListener(VOICE_CHANGED, onChange); stopSpeaking(); };
  }, [attempt]);

  const current = useMemo(() => {
    if (!voices?.length) return null;
    return voices.find((v) => v.id === chosen) || voices.find((v) => v.is_default) || voices[0];
  }, [voices, chosen]);

  // Only filters that would show something, and only when there is a choice to narrow.
  const filters = useMemo(() => (voices && voices.length > 6
    ? FILTERS.filter((f) => f.key === 'all' || voices.some(f.test))
    : []), [voices]);
  const accents = [...new Set((voices || []).map((v) => v.accent_group || v.accent).filter(Boolean))];
  const ages = [ ['child', 'Child'], ['young', 'Young adult'], ['adult', 'Adult'], ['older', 'Older adult'] ]
    .filter(([key]) => voices?.some((v) => v.age === key));
  const shown = (voices || []).filter((v) => (FILTERS.find((f) => f.key === filter) || FILTERS[0]).test(v)
    && (accent === 'all' || (v.accent_group || v.accent) === accent)
    && (age === 'all' || v.age === age));

  const pick = (voice) => {
    stopSpeaking();
    primeAudio();
    setVoiceChoice(voice.is_default ? null : voice.id);
    setChosen(voice.is_default ? null : voice.id);
    setPlaying(voice.id);
    speak(`Hello! I am ${voice.name}. I can read your lessons with you.`, {
      voice: voice.id,
      onLine: (i) => { if (i < 0) setPlaying((id) => (id === voice.id ? null : id)); },
    });
  };

  if (voices === null) return <p className="vp-note">Finding voices…</p>;
  if (!voices.length) {
    return <div className="vp">
      <p className="vp-note" role="status">{error || 'Extra reading voices are not available from Learnda right now. Your device’s voice can still read the lesson.'}</p>
      <button type="button" className="vp-filter" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
    </div>;
  }

  return (
    <div className={`vp${compact ? ' vp--compact' : ''}`}>
      <div className="vp-selects">
        <label>Accent<select value={accent} onChange={(event) => setAccent(event.target.value)}>
          <option value="all">All accents</option>
          {accents.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>Age<select value={age} onChange={(event) => setAge(event.target.value)}>
          <option value="all">All ages</option>
          {ages.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      {filters.length > 0 && (
        <div className="vp-filters" role="group" aria-label="Show voices">
          {filters.map((f) => (
            <button key={f.key} type="button" className={`vp-filter${filter === f.key ? ' is-on' : ''}`} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>
          ))}
        </div>
      )}
      <ul className="vp-list" role="radiogroup" aria-label="Reading voice">
        {shown.map((voice) => {
          const on = current?.id === voice.id;
          return (
            <li key={voice.id}>
              <button type="button" role="radio" aria-checked={on} className={`vp-voice${on ? ' is-on' : ''}${playing === voice.id ? ' is-playing' : ''}`} onClick={() => pick(voice)}>
                <span className="vp-voice__face" aria-hidden="true">{faceFor(voice)}</span>
                <span className="vp-voice__text">
                  <strong>{voice.name}{voice.is_default ? ' · Default' : ''}</strong>
                  <span>{[kindFor(voice), voice.accent && `${voice.accent} accent`].filter(Boolean).join(' · ')}</span>
                </span>
                {playing === voice.id
                  ? <span className="vp-voice__wave" aria-label="Playing"><i /><i /><i /></span>
                  : on && <span className="vp-voice__tick" aria-hidden="true">✓</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="vp-note">No voices match these filters. Try another accent or age.</p>}
      <p className="vp-note">Tap a voice to hear it. It reads your lessons from now on.</p>
    </div>
  );
}
