// The lesson player's visual vocabulary, borrowed from a Ghanaian classroom
// rather than an app store: a kente strip and the Learnda bee for progress, the teacher's red
// pen tick, a rubber stamp, tally marks for a run of right answers, and
// stickers for Kindergarten.

/** The Learnda bee, small enough to ride along the progress strip. */
// The same bee as on the home page (BeeLesson): front-facing, four wing
// colours, striped body and a smile. Drawn without the pointer so it reads
// at the small sizes the lesson uses.
export function Bee({ size = 34 }) {
  return (
    <svg className="lp-bee" width={size} height={size} viewBox="52 98 202 202" aria-hidden="true" focusable="false">
      <g stroke="var(--brand-navy)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <g className="lp-bee__wing lp-bee__wing--left">
          <ellipse cx="107" cy="175" rx="28" ry="46" transform="rotate(-38 107 175)" fill="var(--brand-orange)" />
          <ellipse cx="100" cy="211" rx="24" ry="32" transform="rotate(-62 100 211)" fill="var(--brand-green)" />
        </g>
        <g className="lp-bee__wing lp-bee__wing--right">
          <ellipse cx="199" cy="175" rx="28" ry="46" transform="rotate(38 199 175)" fill="var(--brand-amber)" />
          <ellipse cx="206" cy="211" rx="24" ry="32" transform="rotate(62 206 211)" fill="var(--brand-blue)" />
        </g>
        <path d="m141 276-9 17m35-17 9 17" fill="none" />
        <ellipse cx="153" cy="236" rx="43" ry="49" fill="var(--brand-amber)" />
        <path d="M113 227Q153 247 193 227M117 251Q153 271 188 251" fill="none" strokeWidth="13" />
        <path d="M136 144q-8-25-21-28m53 28q8-25 21-28" fill="none" />
        <circle cx="114" cy="115" r="6" fill="var(--brand-navy)" />
        <circle cx="190" cy="115" r="6" fill="var(--brand-navy)" />
        <ellipse cx="153" cy="175" rx="48" ry="42" fill="var(--brand-amber)" />
        <g fill="var(--brand-navy)" stroke="none">
          <ellipse cx="137" cy="173" rx="6" ry="9" /><ellipse cx="170" cy="173" rx="6" ry="9" />
        </g>
        <circle cx="122" cy="187" r="7" fill="var(--brand-orange)" opacity=".5" stroke="none" />
        <circle cx="184" cy="187" r="7" fill="var(--brand-orange)" opacity=".5" stroke="none" />
        <path d="M141 189q12 13 24 0" fill="none" strokeWidth="4" />
      </g>
    </svg>
  );
}

/**
 * Progress as a strip of kente that weaves itself as the learner goes, with
 * the bee flying at its front edge. Every reached step is a stitch the
 * learner can jump back to.
 */
export function ProgressTrail({ count, index, furthest, labelFor, onJump, locked, bubble = null, onBee = null, onBubbleClose = null, label = 'Lesson progress' }) {
  const percent = count > 1 ? (index / (count - 1)) * 100 : 0;
  return (
    <nav className={`lp-trail${count > 16 ? ' lp-trail--dense' : ''}`} aria-label={label}>
      <div className="lp-trail__track">
        <div className="lp-trail__fill" style={{ width: `${percent}%` }} />
        <ol className="lp-trail__stitches">
          {Array.from({ length: count }).map((_, i) => (
            <li key={i}>
              <button
                type="button"
                className={i <= index ? 'is-woven' : ''}
                disabled={i > furthest || locked(i) || i === index}
                aria-current={i === index ? 'step' : undefined}
                aria-label={`${i + 1}. ${labelFor(i)}`}
                title={labelFor(i)}
                onClick={() => onJump(i)}
              />
            </li>
          ))}
        </ol>
        {onBee
          ? <button type="button" className={`lp-trail__bee lp-trail__bee--buddy${bubble ? ` is-talking is-${bubble.mood}` : ''}`} style={{ left: `${percent}%`, transform: `translateX(-${percent}%)` }} onClick={onBee} aria-label="Talk to Bee" title="Talk to Bee"><Bee size={24} /></button>
          : <span className="lp-trail__bee" style={{ left: `${percent}%`, transform: `translateX(-${percent}%)` }}><Bee size={24} /></span>}
        {bubble && (
          <div key={bubble.key} className={`lp-buddy lp-buddy--${bubble.mood}`} style={{ '--p': percent / 100, left: `${percent}%`, transform: `translateX(-${percent}%)` }} role="status" aria-live="polite">
            <p>{bubble.text}</p>
            {onBubbleClose && <button type="button" className="lp-buddy__close" onClick={onBubbleClose} aria-label="Close Bee's message">×</button>}
          </div>
        )}
      </div>
    </nav>
  );
}

/** A red-pen tick that draws itself. */
export function RedTick({ size = 56, className = '' }) {
  return (
    <svg className={`lp-tick ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path pathLength="100" d="M8 36 C 14 40, 20 46, 25 54 C 33 36, 44 20, 58 8" />
    </svg>
  );
}

export function RedCross({ size = 40 }) {
  return (
    <svg className="lp-cross" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path pathLength="100" d="M10 10 C 20 20, 28 28, 38 39" />
      <path pathLength="100" d="M38 9 C 28 20, 19 29, 9 38" />
    </svg>
  );
}

/** A rubber stamp, slightly crooked, as a teacher would press it. */
export function Stamp({ top = 'LEARNDA', label, bottom = '', tone = 'red' }) {
  return (
    <div className={`lp-stamp lp-stamp--${tone}`} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <path id="lp-stamp-top" d="M 30 100 A 70 70 0 0 1 170 100" />
          <path id="lp-stamp-bottom" d="M 36 108 A 64 64 0 0 0 164 108" />
          {/* Uneven ink: a rubber stamp never prints a perfect edge. */}
          <filter id="lp-stamp-rough">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.6" />
          </filter>
        </defs>
        <g filter="url(#lp-stamp-rough)">
          <circle cx="100" cy="100" r="92" className="lp-stamp__ring" />
          <circle cx="100" cy="100" r="80" className="lp-stamp__ring lp-stamp__ring--thin" />
          <text className="lp-stamp__arc"><textPath href="#lp-stamp-top" startOffset="50%" textAnchor="middle">{top}</textPath></text>
          <text x="100" y="112" textAnchor="middle" className="lp-stamp__label">{label}</text>
          {bottom && <text className="lp-stamp__arc"><textPath href="#lp-stamp-bottom" startOffset="50%" textAnchor="middle">{bottom}</textPath></text>}
        </g>
      </svg>
    </div>
  );
}

/** Tally marks, bundled in fives like on a chalkboard. */
export function Tally({ count }) {
  const groups = [];
  for (let left = count; left > 0; left -= 5) groups.push(Math.min(5, left));
  return (
    <span className="lp-tally" aria-label={`${count} in a row`}>
      {groups.map((n, g) => (
        <svg key={g} width="30" height="24" viewBox="0 0 30 24" aria-hidden="true">
          {Array.from({ length: Math.min(n, 4) }).map((_, i) => <line key={i} x1={4 + i * 6} y1="3" x2={3 + i * 6} y2="21" />)}
          {n === 5 && <line x1="0" y1="17" x2="28" y2="6" />}
        </svg>
      ))}
    </span>
  );
}

export function Star({ filled = true, size = 22 }) {
  return (
    <svg className={`lp-star${filled ? ' is-filled' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.6l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.9l-5.8 3.2 1.4-6.4L2.7 9.3l6.5-.7z" />
    </svg>
  );
}

// ---- Kindergarten ----

const STICKERS = [
  // sun
  <g key="sun"><circle cx="32" cy="32" r="13" fill="#fab82c" />{Array.from({ length: 8 }).map((_, i) => <rect key={i} x="30" y="4" width="4" height="10" rx="2" fill="#fab82c" transform={`rotate(${i * 45} 32 32)`} />)}</g>,
  // fish
  <g key="fish"><path d="M10 32 C 20 16, 42 16, 50 32 C 42 48, 20 48, 10 32 Z" fill="#3e7fdd" /><path d="M48 32 L 60 22 L 60 42 Z" fill="#3e7fdd" /><circle cx="22" cy="29" r="3" fill="#fff" /></g>,
  // flower
  <g key="flower">{Array.from({ length: 6 }).map((_, i) => <circle key={i} cx="32" cy="18" r="9" fill="#fb6334" transform={`rotate(${i * 60} 32 32)`} />)}<circle cx="32" cy="32" r="8" fill="#fab82c" /></g>,
  // drum
  <g key="drum"><rect x="16" y="18" width="32" height="34" rx="6" fill="#c4441a" /><ellipse cx="32" cy="18" rx="16" ry="6" fill="#f4ede0" stroke="#8a5a00" strokeWidth="2" /><path d="M16 28 L 48 44 M48 28 L16 44" stroke="#fab82c" strokeWidth="3" /></g>,
  // leaf
  <g key="leaf"><path d="M12 52 C 12 24, 30 10, 54 10 C 54 36, 38 52, 12 52 Z" fill="#73a24b" /><path d="M14 50 C 26 38, 36 28, 50 14" stroke="#ecf4e3" strokeWidth="3" fill="none" /></g>,
  // star
  <g key="star"><path d="M32 6l7.5 16 17.5 2-13 12 3.6 17.4L32 44.6 16.4 53.4 20 36 7 24l17.5-2z" fill="#fab82c" stroke="#8a5a00" strokeWidth="2" strokeLinejoin="round" /></g>,
];

export function Sticker({ n, size = 64, earned = true }) {
  return (
    <svg className={`lp-sticker${earned ? ' is-earned' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {earned ? STICKERS[n % STICKERS.length] : <circle cx="32" cy="32" r="24" className="lp-sticker__slot" />}
    </svg>
  );
}

export const AREA_INFO = {
  language_literacy: { label: 'Talk and words', tone: 'blue' },
  numeracy: { label: 'Numbers', tone: 'amber' },
  creative_arts: { label: 'Make and sing', tone: 'orange' },
  our_world_our_people: { label: 'Our world', tone: 'green' },
};

export function AreaIcon({ area, size = 40 }) {
  const common = { width: size, height: size, viewBox: '0 0 48 48', 'aria-hidden': true, className: 'lp-area-icon' };
  if (area === 'language_literacy') {
    return <svg {...common}><path d="M8 10h32a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H22l-9 8v-8H8a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z" /><path className="lp-area-icon__cut" d="M13 20h22M13 26h14" /></svg>;
  }
  if (area === 'numeracy') {
    return <svg {...common}><path className="lp-area-icon__cut lp-area-icon__wire" d="M4 16h40M4 32h40" />{[10, 18, 26].map((x) => <circle key={`a${x}`} cx={x} cy="16" r="5" />)}{[14, 22].map((x) => <circle key={`b${x}`} cx={x} cy="32" r="5" />)}</svg>;
  }
  if (area === 'creative_arts') {
    return <svg {...common}><path d="M30 6l12 12-22 22H8V28z" /><path className="lp-area-icon__cut" d="M26 10l12 12" /></svg>;
  }
  return <svg {...common}><path d="M24 6l18 16h-6v20H12V22H6z" /><rect className="lp-area-icon__cut-fill" x="20" y="30" width="8" height="12" /></svg>;
}
