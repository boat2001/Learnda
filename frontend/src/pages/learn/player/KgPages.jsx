// Kindergarten play time: a grown-up and a child do one activity at a time.
// Big targets, very little reading for the child, and everything can be read
// aloud. No questions or scores (dev guide §4.1); a sticker for each activity.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { playUiSound } from '../../../utils/uiSounds';
import { canSpeak, speak, speakLines, stopSpeaking } from './speech';
import { buildReadAlong } from '../../../utils/readAlong';
import { AREA_INFO, AreaIcon, RedTick, Stamp, Sticker } from './marks';

// Reads lines aloud. Given the elements that show those lines, each word
// lights up as it is spoken.
function useSpeaker() {
  const [line, setLine] = useState(-1);
  const [stop, setStop] = useState(null);
  const alongRef = useRef(null);
  const clearAlong = () => { alongRef.current?.clear(); alongRef.current = null; };
  useEffect(() => () => { stopSpeaking(); clearAlong(); }, []);
  const play = (lines, rate = 0.85, elements = null) => {
    if (stop) { stop(); setStop(null); clearAlong(); return; }
    const along = elements?.length === lines.length ? buildReadAlong(elements) : null;
    alongRef.current = along;
    const halt = speakLines(along ? along.lines : lines, {
      rate,
      onLine: (i) => { setLine(i); if (i < 0) { setStop(null); clearAlong(); } },
      onWord: along ? (i, at) => along.show(i, at) : null,
    });
    setStop(() => halt);
  };
  return { line, playing: Boolean(stop), play };
}

/** The elements inside `root` that show each line, for the read-along glow. */
const lineElements = (root, selector) => (root ? [...root.querySelectorAll(selector)] : []);

/** A big picture for the child. When it has a caption, tapping it reads the caption aloud. */
function KgFigure({ illustration }) {
  if (!illustration?.image_url) return null;
  const { image_url: src, alt, caption } = illustration;
  const img = <img src={src} alt={alt || ''} loading="lazy" />;
  return (
    <figure className="kg-figure">
      {caption && canSpeak()
        ? <button type="button" className="kg-figure__tap" onClick={() => speak(caption, { rate: 0.8 })} aria-label={`${alt || 'Picture'}. Tap to hear: ${caption}`}>{img}</button>
        : img}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export function KgIntro({ lesson, step, gathered, onGather }) {
  const speaker = useSpeaker();
  const noteRef = useRef(null);
  const storyRef = useRef(null);
  return (
    <section className="lp-page kg-intro">
      <p className="lp-kicker">Play time</p>
      <h1 className="kg-title">{lesson.title}</h1>
      {step.story && (
        <div className="kg-story" ref={storyRef}>
          <h2>Our story</h2>
          <p>{step.story}</p>
          <KgFigure illustration={step.illustration} />
          {step.teaching?.length > 0 && <h2>Let us find out</h2>}
          {(step.teaching || []).map((line, i) => <p key={i}>{line}</p>)}
          {canSpeak() && <button type="button" className="lp-listen" onClick={() => speaker.play([step.story, ...(step.teaching || [])], 0.8, lineElements(storyRef.current, 'p'))}>{speaker.playing ? 'Stop' : 'Read our story'}</button>}
        </div>
      )}
      {step.note && (
        <aside className="kg-adult">
          <h2>For the grown-up</h2>
          <p ref={noteRef}>{step.note}</p>
          {canSpeak() && (
            <button type="button" className={`lp-listen${speaker.playing ? ' is-on' : ''}`} onClick={() => speaker.play([step.note], 0.95, [noteRef.current])}>
              {speaker.playing ? 'Stop' : 'Read to me'}
            </button>
          )}
        </aside>
      )}
      {step.materials.length > 0 && (
        <div className="kg-gather">
          <h2>First, find these things</h2>
          <ul>
            {step.materials.map((m) => (
              <li key={m}>
                <button type="button" className={`kg-tickrow${gathered.has(m) ? ' is-done' : ''}`} onClick={() => onGather(m)} aria-pressed={gathered.has(m)}>
                  <span className="kg-tickrow__box">{gathered.has(m) && <RedTick size={30} />}</span>
                  <span>{m}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function ActivityPage({ step, doneSteps, onToggleStep }) {
  const { activity } = step;
  const area = AREA_INFO[activity.learning_area] || AREA_INFO.our_world_our_people;
  const song = useSpeaker();
  const reader = useSpeaker();
  const songRef = useRef(null);
  const stepsRef = useRef(null);

  useEffect(() => () => stopSpeaking(), [step.id]);

  return (
    <section className={`lp-page kg-activity kg-tone--${area.tone}`}>
      <header className="kg-band">
        <AreaIcon area={activity.learning_area} size={44} />
        <div>
          <p className="kg-band__area">{area.label} · {step.number} of {step.total}</p>
          <h2 className="kg-band__title">{activity.heading}</h2>
        </div>
      </header>
      <p className="lp-hint">{step.number === 1 ? 'Let us bring our story to life.' : 'Now let us try the idea another way.'} Grown-up: show it first, then try it together.</p>

      <KgFigure illustration={activity.illustration} />

      {activity.materials?.length > 0 && (
        <p className="kg-needs"><strong>You need:</strong> {activity.materials.join(', ')}</p>
      )}

      {activity.song_lines?.length > 0 && (
        <div className="kg-song">
          <div className="kg-song__head">
            <h3>Sing together</h3>
            {canSpeak() && (
              <button type="button" className={`lp-listen${song.playing ? ' is-on' : ''}`} onClick={() => song.play(activity.song_lines, 0.8, lineElements(songRef.current, '.kg-song__line'))}>
                {song.playing ? 'Stop' : 'Sing with me'}
              </button>
            )}
          </div>
          <ol className="kg-song__lines" ref={songRef}>
            {activity.song_lines.map((l, i) => (
              <li key={i}>
                <button type="button" className={song.line === i ? 'is-now' : ''} onClick={() => speak(l, { rate: 0.8 })}><span className="kg-song__line">{l}</span></button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="kg-steps">
        <div className="kg-steps__head">
          <h3>What to do</h3>
          {canSpeak() && (
            <button type="button" className={`lp-listen${reader.playing ? ' is-on' : ''}`} onClick={() => reader.play(activity.steps, 0.9, lineElements(stepsRef.current, '.kg-step__text'))}>
              {reader.playing ? 'Stop' : 'Read to me'}
            </button>
          )}
        </div>
        <ol ref={stepsRef}>
          {activity.steps.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                className={`kg-tickrow${doneSteps.has(i) ? ' is-done' : ''}${reader.line === i ? ' is-now' : ''}`}
                onClick={() => { playUiSound('click'); onToggleStep(i); }}
                aria-pressed={doneSteps.has(i)}
              >
                <span className="kg-tickrow__box">{doneSteps.has(i) ? <RedTick size={30} /> : <span className="kg-tickrow__n">{i + 1}</span>}</span>
                <span className="kg-step__text">{s}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function KgFinish({ stickers, total, words, homeConnection, nextLesson, onNext, backTo, backLabel, onRestart, children }) {
  return (
    <section className="lp-page kg-finish">
      <Stamp label="WELL DONE" tone="green" />
      <h2 className="kg-title">You did it!</h2>
      {homeConnection && <div className="kg-story"><h3>Try it in your day</h3><p>{homeConnection}</p>{canSpeak() && <button type="button" className="lp-listen" onClick={() => speak(homeConnection, { rate: 0.8 })}>Read to me</button>}</div>}
      <div className="kg-sheet" aria-label={`${stickers} of ${total} stickers`}>
        {Array.from({ length: total }).map((_, i) => <Sticker key={i} n={i} size={72} earned={i < stickers} />)}
      </div>
      {words.length > 0 && (
        <div className="kg-words">
          <h3>Our new words</h3>
          <p className="lp-hint">Tap a word to hear it, then say it together.</p>
          <div className="kg-words__grid">
            {words.map((w) => (
              <button key={w} type="button" className="kg-word" onClick={() => speak(w, { rate: 0.75 })}>{w}</button>
            ))}
          </div>
        </div>
      )}
      {nextLesson && (
        <div className="lp-next">
          <p className="lp-next__kicker">Next time</p>
          <h3>{nextLesson.title}</h3>
          <button type="button" className="lp-btn lp-btn--go" onClick={onNext}>Play the next one</button>
        </div>
      )}
      {children}
      <div className="lp-finish__links">
        <Link to={backTo}>{backLabel}</Link>
        <button type="button" className="lp-linkish" onClick={onRestart}>Play again</button>
      </div>
    </section>
  );
}
