// Lesson pictures: one picture, or a stack of drawings and real photos the
// learner swipes through. Used by KG pages and school reading pages.
// Native scroll-snap does the swiping; arrows and dots are there for taps.
import { useRef, useState } from 'react';
import { playUiSound } from '../../../utils/uiSounds';
import { canSpeak, speak } from './speech';

/** One picture. With `speakCaption`, tapping it reads the caption aloud. */
function Picture({ picture, label, speakCaption }) {
  const { image_url: src, alt, caption, credit } = picture;
  const img = <img src={src} alt={alt || ''} loading="lazy" draggable="false" />;
  return (
    <figure className="lp-pic" aria-roledescription={label ? 'slide' : undefined} aria-label={label}>
      <div className="lp-pic__frame">
        {caption && speakCaption && canSpeak()
          ? <button type="button" className="lp-pic__tap" onClick={() => speak(caption, { rate: 0.8 })} aria-label={`${alt || 'Picture'}. Tap to hear: ${caption}`}>{img}</button>
          : img}
      </div>
      {(caption || credit) && (
        <figcaption>
          {caption}
          {credit && <small className="lp-pic__credit">Photo: {credit}</small>}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * @param pictures      [{ image_url, alt, caption, credit }]
 * @param lead          optional node shown as the first slide (a code-drawn figure)
 * @param speakCaptions tap a picture to hear its caption (KG and primary)
 */
export default function PictureStack({ pictures, lead = null, speakCaptions = false }) {
  const list = (pictures || []).filter((p) => p?.image_url);
  const trackRef = useRef(null);
  const [at, setAt] = useState(0);
  const count = list.length + (lead ? 1 : 0);
  if (!count) return null;
  if (count === 1) return lead || <div className="lp-pics lp-pics--one"><Picture picture={list[0]} speakCaption={speakCaptions} /></div>;

  const go = (i) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollTo({ left: Math.max(0, Math.min(count - 1, i)) * el.clientWidth, behavior: 'smooth' });
    playUiSound('click');
  };
  const onScroll = () => {
    const el = trackRef.current;
    if (el) setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const label = (i) => `Picture ${i + 1} of ${count}`;
  return (
    <div className="lp-pics" role="region" aria-roledescription="carousel" aria-label={`${count} pictures`}>
      <div className="lp-pics__track" ref={trackRef} onScroll={onScroll}>
        {lead && <div className="lp-pics__lead" aria-roledescription="slide" aria-label={label(0)}>{lead}</div>}
        {list.map((p, i) => <Picture key={`${p.image_url}-${i}`} picture={p} label={label(i + (lead ? 1 : 0))} speakCaption={speakCaptions} />)}
      </div>
      <div className="lp-pics__nav">
        <button type="button" className="lp-pics__arrow" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous picture">‹</button>
        <span className="lp-pics__dots">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" className={i === at ? 'is-on' : ''} onClick={() => go(i)} aria-label={`Show picture ${i + 1}`} aria-current={i === at ? 'true' : undefined} />
          ))}
        </span>
        <button type="button" className="lp-pics__arrow" onClick={() => go(at + 1)} disabled={at === count - 1} aria-label="Next picture">›</button>
      </div>
      {/* A div, not a p: KG read-along matches its lines to the story's <p> elements. */}
      {at === 0 && <div className="lp-pics__hint" aria-hidden="true">Swipe to see more pictures →</div>}
    </div>
  );
}

/** Credits for every photo in a lesson, folded away on the finish page for grown-ups and teachers. */
export function PictureCredits({ credits }) {
  if (!credits?.length) return null;
  return (
    <details className="lp-credits">
      <summary>Picture credits (for grown-ups)</summary>
      <ul>
        {credits.map((c) => (
          <li key={c.creditUrl || c.credit}>
            {c.creditUrl ? <a href={c.creditUrl} target="_blank" rel="noopener noreferrer">{c.credit}</a> : c.credit}
            {c.licenseUrl && <> · <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer">licence</a></>}
          </li>
        ))}
      </ul>
    </details>
  );
}
