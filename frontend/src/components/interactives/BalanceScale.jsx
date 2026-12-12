// A market balance scale for solving equations by doing (lesson page widget).
//
// Closed boxes hold x stones each; loose stones are little pebble pals that
// smile while the scale is level and look worried when it tips. The learner
// flicks stones (and pairs of boxes) off the pans, keeping it level, until one
// box sits alone against stones and pops open to show x. A puzzle can ask for
// a guess first, so the learner commits before they work it out.
//
// Rules live in balanceModel.js; this file only draws and reacts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bee } from '../../pages/learn/player/marks';
import { playUiSound } from '../../utils/uiSounds';
import { canTake, share, shareGroups, sideText, startState, starsForMoves, status, take, tilt, weight } from './balanceModel';
import './BalanceScale.css';

const PIVOT = { x: 300, y: 104 };
const ARM = 200;
const HANG = 136;
const ROW_W = 180;
const BOX = { w: 46, h: 42 };
const STONE = { w: 30, h: 27 };
const AWNING = ['#f7811f', '#fab82c', '#73a24b', '#fab82c', '#3e7fdd'];

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const pick = (list, seed) => list[Math.abs(seed) % list.length];

/** Item positions on a pan, boxes first, rows stacking upward from the rim. */
function layout(pan) {
  const items = [
    ...Array.from({ length: pan.b }, () => ({ kind: 'box', ...BOX })),
    ...Array.from({ length: pan.s }, () => ({ kind: 'stone', ...STONE })),
  ];
  const rows = [];
  let row = [];
  let width = 0;
  items.forEach((item) => {
    if (row.length && width + item.w > ROW_W) { rows.push(row); row = []; width = 0; }
    row.push(item);
    width += item.w;
  });
  if (row.length) rows.push(row);
  const out = [];
  let bottom = 0;
  rows.forEach((r) => {
    let x = -r.reduce((n, i) => n + i.w, 0) / 2;
    r.forEach((item) => { out.push({ kind: item.kind, cx: x + item.w / 2, by: bottom }); x += item.w; });
    bottom -= Math.max(...r.map((i) => i.h)) + 2;
  });
  return out;
}

function Pebble({ cx, by, mood, look }) {
  const eye = look * 2;
  return (
    <g transform={`translate(${cx} ${by - 13})`}>
      <ellipse className="bs-pebble__shadow" cx="0" cy="11" rx="12" ry="3" />
      <ellipse className="bs-pebble" rx="14" ry="12" />
      <ellipse className="bs-pebble__shine" cx="-5" cy="-5" rx="5" ry="3" />
      <circle className="bs-face" cx={-4.5 + eye} cy="-1" r="2" />
      <circle className="bs-face" cx={4.5 + eye} cy="-1" r="2" />
      {mood === 'happy'
        ? <path className="bs-mouth" d={`M${-4 + eye} 4q${4} 4 8 0`} />
        : <ellipse className="bs-face" cx={eye} cy="5" rx="2" ry="2.4" />}
    </g>
  );
}

function Crate({ cx, by, open, value }) {
  return (
    <g transform={`translate(${cx} ${by})`} className={open ? 'bs-crate is-open' : 'bs-crate'}>
      <rect className="bs-crate__body" x="-20" y="-40" width="40" height="40" rx="5" />
      <path className="bs-crate__band" d="M-20 -14h40M-6 -40v40" />
      {open && <text className="bs-crate__value" x="0" y="-11" textAnchor="middle">{value}</text>}
      <g className="bs-crate__lid">
        <rect x="-22" y="-46" width="44" height="10" rx="4" />
        {!open && <text className="bs-crate__x" x="0" y="-15" textAnchor="middle">x</text>}
      </g>
    </g>
  );
}

function Equation({ L, R, level }) {
  const part = (text) => text.split(/(x)/).map((bit, i) => (bit === 'x' ? <i key={i} className="bs-eq__x">x</i> : bit));
  return (
    <p className="bs-eq" aria-label={`${sideText(L)} ${level ? 'equals' : 'does not equal'} ${sideText(R)}`}>
      <span>{part(sideText(L))}</span>
      <span className={level ? 'bs-eq__rel' : 'bs-eq__rel is-off'}>{level ? '=' : '≠'}</span>
      <span>{part(sideText(R))}</span>
    </p>
  );
}

const LINES = {
  start: ['Tap a stone to flick it off. Keep the scale level!', 'Flick stones off, but don’t let the scale tip!'],
  level: ['Level again. Nice balancing!', 'Steady! Keep going.', 'Perfectly level. You’re a natural.'],
  tipped: (heavy) => `Whoa, it’s tipping! The ${heavy} side is heavier now. Take one off it.`,
  wrong: ['Oops, that made it tip even more!', 'Uh-oh, that side was already the light one.'],
  stuck: 'Oh no, the scale is stuck and can’t level again. Tap “Start again”.',
  boxStays: 'The boxes stay on: we want to find what’s inside! Boxes come off only when both pans have one.',
  share: (n) => `Share both sides into ${n} equal groups to open a box.`,
};

export default function BalanceScale({ puzzles, result, onDone, onCelebrate }) {
  const already = Boolean(result?.done);
  const [index, setIndex] = useState(already ? puzzles.length - 1 : 0);
  const puzzle = puzzles[index];
  const [phase, setPhase] = useState(() => (already ? 'solved' : puzzle.guesses ? 'guess' : 'play'));
  const [guess, setGuess] = useState(null);
  const [state, setState] = useState(() => {
    if (!already) return startState(puzzle);
    const s = startState(puzzle);
    return { ...s, L: s.L.b ? { b: 1, s: 0 } : { b: 0, s: s.x }, R: s.L.b ? { b: 0, s: s.x } : { b: 1, s: 0 } };
  });
  const [wrong, setWrong] = useState(0);
  const [flyers, setFlyers] = useState([]);
  const [line, setLine] = useState(() => (already ? { tone: 'good', head: 'Solved!', text: `Each box holds ${puzzle.x} stones. Play again if you like.` } : null));
  const moves = useRef(0);
  const beam = useRef(null);
  const pans = { L: useRef(null), R: useRef(null) };
  const angle = useRef({ a: 0, v: 0, raf: 0 });

  const d = tilt(state);
  const where = status(state);
  const level = d === 0;
  const lastPuzzle = index === puzzles.length - 1;

  // ---- the beam swings to its new angle with a little springy wobble ----
  const place = useCallback((a) => {
    const r = (a * Math.PI) / 180;
    beam.current?.setAttribute('transform', `rotate(${a} ${PIVOT.x} ${PIVOT.y})`);
    pans.L.current?.setAttribute('transform', `translate(${PIVOT.x - ARM * Math.cos(r)} ${PIVOT.y - ARM * Math.sin(r)})`);
    pans.R.current?.setAttribute('transform', `translate(${PIVOT.x + ARM * Math.cos(r)} ${PIVOT.y + ARM * Math.sin(r)})`);
  }, []);
  useEffect(() => {
    const target = -Math.max(-15, Math.min(15, d * 3.5));
    const spring = angle.current;
    cancelAnimationFrame(spring.raf);
    if (reducedMotion()) { spring.a = target; spring.v = 0; place(target); return undefined; }
    const step = () => {
      spring.v = (spring.v + (target - spring.a) * 0.07) * 0.86;
      spring.a += spring.v;
      if (Math.abs(target - spring.a) < 0.02 && Math.abs(spring.v) < 0.02) { spring.a = target; place(target); return; }
      place(spring.a);
      spring.raf = requestAnimationFrame(step);
    };
    spring.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(spring.raf);
  }, [d, place]);

  const say = (tone, head, text = '') => setLine({ tone, head, text });

  const guessVerdict = (n) => {
    if (n == null) return '';
    if (n === puzzle.x) return ` You guessed ${n} before any working. Great instinct!`;
    const boxes = puzzle.L.b + puzzle.R.b;
    if (boxes > 1 && n === puzzle.x * Math.max(puzzle.L.b, puzzle.R.b)) return ` You guessed ${n}: that’s all the boxes together. One box is half of that.`;
    const heavier = weight(puzzle.L, n) > weight(puzzle.R, n) ? 'left' : 'right';
    return ` You guessed ${n}. With ${n} in each box, the ${heavier} side would be heavier.`;
  };

  const finishPuzzle = (next, wrongNow) => {
    setPhase('solved');
    playUiSound('lessonCardFlip');
    window.setTimeout(() => playUiSound('success'), 350);
    onCelebrate?.();
    say('good', `x = ${next.x}! The box is open.`, `It holds ${next.x} stones.${guessVerdict(guess)}${lastPuzzle ? '' : ' Ready for the next scale?'}`);
    if (lastPuzzle && !already) {
      const stars = starsForMoves(wrongNow);
      onDone?.({ done: true, correct: true, tries: wrongNow === 0 ? 1 : 2, stars });
    }
  };

  const tap = (side, kind) => {
    if (phase !== 'play') return;
    if (!canTake(state, side, kind)) {
      if (kind === 'box') { playUiSound('answerRetry'); say('', 'Not that one!', LINES.boxStays); }
      return;
    }
    const before = layout(state[side]);
    const moved = take(state, side, kind);
    const next = moved.state;
    const wrongNow = wrong + (moved.wrong ? 1 : 0);
    if (moved.wrong) setWrong(wrongNow);
    moves.current += 1;
    if (!reducedMotion()) {
      const from = [...before].reverse().find((item) => item.kind === kind);
      if (from) setFlyers((list) => [...list, { id: `${Date.now()}-${moves.current}`, side, kind, ...from }]);
    }
    setState(next);
    const now = status(next);
    const seed = moves.current;
    if (now === 'solved') { finishPuzzle(next, wrongNow); return; }
    if (now === 'share') { playUiSound('answerRight'); say('good', 'Level, and the boxes are on their own!', LINES.share(shareGroups(next))); return; }
    if (now === 'stuck') { playUiSound('answerMissed'); say('warn', 'Stuck!', LINES.stuck); return; }
    if (now === 'tipped') {
      playUiSound(moved.wrong ? 'answerRetry' : 'quizOptionSelect');
      const heavy = tilt(next) > 0 ? 'left' : 'right';
      say('warn', moved.wrong ? pick(LINES.wrong, seed) : 'Tip!', LINES.tipped(heavy));
      return;
    }
    playUiSound('answerRight');
    say('good', pick(LINES.level, seed));
  };

  const doShare = () => {
    playUiSound('click');
    const next = share(state);
    setState(next);
    finishPuzzle(next, wrong);
  };

  const restart = () => {
    playUiSound('lessonSwipeBack');
    setState(startState(puzzle));
    setFlyers([]);
    say('', 'Fresh start!', pick(LINES.start, moves.current));
  };

  const lockGuess = () => {
    playUiSound('beeChirp');
    setPhase('play');
    say('', `Locked in: ${guess}.`, 'Now flick stones off and see if you’re right.');
  };

  const nextPuzzle = () => {
    const upcoming = puzzles[index + 1];
    playUiSound('lessonSwipeForward');
    setIndex(index + 1);
    setGuess(null);
    setFlyers([]);
    setState(startState(upcoming));
    setPhase(upcoming.guesses ? 'guess' : 'play');
    setLine(null);
  };

  const replay = () => {
    playUiSound('lessonSwipeBack');
    setIndex(0);
    setGuess(null);
    setFlyers([]);
    setState(startState(puzzles[0]));
    setPhase(puzzles[0].guesses ? 'guess' : 'play');
    setLine(null);
  };

  const opening = phase === 'guess'
    ? { tone: '', head: 'Guess first!', text: 'No working out yet. What do you think is inside one box?' }
    : { tone: '', head: index === 0 ? 'Your turn!' : 'New scale!', text: pick(LINES.start, index) };
  const shown = line || opening;
  const mood = level ? 'happy' : 'worried';
  const look = d > 0 ? -1 : d < 0 ? 1 : 0;
  const open = phase === 'solved';
  const groups = shareGroups(state);

  const description = useMemo(() => {
    const pan = (p) => [p.b && `${p.b} ${p.b === 1 ? 'box' : 'boxes'}`, p.s && `${p.s} ${p.s === 1 ? 'stone' : 'stones'}`].filter(Boolean).join(' and ') || 'nothing';
    return `Left pan: ${pan(state.L)}. Right pan: ${pan(state.R)}. ${level ? 'The scale is level.' : `The ${d > 0 ? 'left' : 'right'} side is lower.`}`;
  }, [state, level, d]);

  const renderPan = (side) => {
    const items = layout(state[side]);
    return (
      <g ref={pans[side]} transform={`translate(${PIVOT.x + (side === 'L' ? -ARM : ARM)} ${PIVOT.y})`}>
        <path className="bs-chain" d={`M0 0L-86 ${HANG}M0 0L86 ${HANG}`} />
        <circle className="bs-hook" r="6" />
        <g transform={`translate(0 ${HANG})`}>
          {/* Every stone on a pan does the same thing, so the whole pan is a
              big tap target for small fingers. Each stone is still its own
              button for the keyboard. */}
          {phase === 'play' && state[side].s > 0 && (
            <rect className="bs-hit" x="-104" y="-150" width="208" height="176" aria-hidden="true" onClick={() => tap(side, 'stone')} />
          )}
          {items.map((item, i) => {
            const live = phase === 'play' && (item.kind === 'stone' || canTake(state, side, 'box'));
            const label = item.kind === 'stone' ? `Take a stone off the ${side === 'L' ? 'left' : 'right'} pan` : `Take a box off the ${side === 'L' ? 'left' : 'right'} pan`;
            return (
              <g key={`${item.kind}-${i}`} className={`bs-item${live ? ' is-live' : ''}`}
                role={phase === 'play' ? 'button' : undefined} tabIndex={phase === 'play' ? 0 : undefined} aria-label={phase === 'play' ? label : undefined}
                onClick={() => tap(side, item.kind)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(side, item.kind); } }}>
                {item.kind === 'stone' ? <Pebble cx={item.cx} by={item.by} mood={mood} look={look} /> : <Crate cx={item.cx} by={item.by} open={open} value={state.x} />}
              </g>
            );
          })}
          {flyers.filter((f) => f.side === side).map((f) => (
            <g key={f.id} className={`bs-fly bs-fly--${side}`} onAnimationEnd={() => setFlyers((list) => list.filter((x) => x.id !== f.id))}>
              {f.kind === 'stone' ? <Pebble cx={f.cx} by={f.by} mood="happy" look={0} /> : <Crate cx={f.cx} by={f.by} open={false} value="" />}
            </g>
          ))}
          <path className="bs-pan" d="M-96 0Q0 34 96 0Z" />
          <path className="bs-pan__rim" d="M-96 0H96" />
        </g>
      </g>
    );
  };

  return (
    <div className="bs">
      {puzzles.length > 1 && (
        <ol className="bs-dots" aria-label={`Scale ${index + 1} of ${puzzles.length}`}>
          {puzzles.map((p, i) => <li key={i} className={i < index || (i === index && open) ? 'is-done' : i === index ? 'is-now' : ''} />)}
        </ol>
      )}

      <div className="bs-stage">
        <svg className="bs-scene" viewBox="0 0 600 372" role="group" aria-label={description}>
          <g aria-hidden="true">
            {AWNING.concat(AWNING, AWNING).slice(0, 12).map((fill, i) => (
              <path key={i} d={`M${i * 50} 0h50v26q-25 16 -50 0z`} fill={fill} />
            ))}
            <rect className="bs-table" x="0" y="338" width="600" height="34" />
            <rect className="bs-table__edge" x="0" y="338" width="600" height="5" />
            <path className="bs-wood" d="M236 338h128l-20-26h-88z" />
            <rect className="bs-wood" x="292" y={PIVOT.y} width="16" height={312 - PIVOT.y} rx="4" />
            <rect className="bs-shine" x="293" y={PIVOT.y} width="5" height={312 - PIVOT.y} rx="2" />
          </g>
          <g ref={beam} aria-hidden="true">
            <rect className="bs-wood" x={PIVOT.x - ARM - 8} y={PIVOT.y - 7} width={ARM * 2 + 16} height="14" rx="7" />
            <rect className="bs-shine" x={PIVOT.x - ARM - 4} y={PIVOT.y - 6} width={ARM * 2 + 8} height="4" rx="2" />
            <path className="bs-needle" d={`M${PIVOT.x} ${PIVOT.y}l-5-36 5-9 5 9z`} />
          </g>
          {renderPan('L')}
          {renderPan('R')}
          <circle className="bs-pivot" cx={PIVOT.x} cy={PIVOT.y} r="12" aria-hidden="true" />
          <circle className="bs-pivot__dot" cx={PIVOT.x} cy={PIVOT.y} r="4.5" aria-hidden="true" />
        </svg>
        <span className={`bs-level${level ? ' is-on' : ''}`} aria-hidden="true">{level ? 'Level' : 'Tipping'}</span>
      </div>

      <Equation L={state.L} R={state.R} level={level} />

      {phase === 'guess' && puzzle.guesses && (
        <div className="bs-guess" role="group" aria-label="Your guess for one box">
          {puzzle.guesses.map((n) => (
            <button key={n} type="button" className={`bs-chip${guess === n ? ' is-picked' : ''}`} aria-pressed={guess === n}
              onClick={() => { playUiSound('quizOptionSelect'); setGuess(n); }}>{n}</button>
          ))}
        </div>
      )}

      <div className={`bs-say${shown.tone ? ` bs-say--${shown.tone}` : ''}`} role="status" aria-live="polite">
        <Bee size={46} />
        <p><strong>{shown.head}</strong> {shown.text}</p>
      </div>

      <div className="bs-actions">
        {phase === 'play' && <button type="button" className={`bs-btn bs-btn--ghost${where === 'stuck' ? ' is-urgent' : ''}`} onClick={restart}>Start again</button>}
        {phase === 'guess' && <button type="button" className="bs-btn bs-btn--go" disabled={guess == null} onClick={lockGuess}>{guess == null ? 'Pick a number' : `Lock in ${guess}`}</button>}
        {phase === 'play' && where === 'share' && <button type="button" className="bs-btn bs-btn--share" onClick={doShare}>Share into {groups} equal groups</button>}
        {open && !lastPuzzle && <button type="button" className="bs-btn bs-btn--go" onClick={nextPuzzle}>Next scale</button>}
        {open && lastPuzzle && <button type="button" className="bs-btn bs-btn--ghost" onClick={replay}>Play again</button>}
      </div>
    </div>
  );
}
