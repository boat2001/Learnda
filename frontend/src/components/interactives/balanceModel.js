// The rules of the balance-scale puzzle, kept apart from React so they can be
// tested on their own.
//
// A side of the scale holds closed boxes (each weighs x stones) and loose
// stones. A lesson page describes a puzzle as two short expressions, such as
// { left: '2x + 3', right: '11' }, and the hidden x is worked out from them.
//
// The learner takes stones (and, when both sides have them, boxes) off the
// pans. The scale tips whenever the sides differ. Once one side is only boxes
// and the other only stones, and the scale is level, they share both sides
// into equal groups and the box opens.

export const LIMITS = { boxes: 5, stones: 15 };

/** "2x + 3" -> { b: 2, s: 3 }. Whole, non-negative numbers and + only. */
export function parseSide(text) {
  const source = String(text ?? '').replace(/\s+/g, '').toLowerCase();
  if (!source) return null;
  const side = { b: 0, s: 0 };
  for (const term of source.split('+')) {
    const box = term.match(/^(\d*)x$/);
    if (box) { side.b += box[1] === '' ? 1 : Number(box[1]); continue; }
    if (/^\d+$/.test(term)) { side.s += Number(term); continue; }
    return null;
  }
  return side;
}

export const weight = (side, x) => side.b * x + side.s;
export const tilt = (state) => weight(state.L, state.x) - weight(state.R, state.x);

/**
 * A playable puzzle from a lesson's spec, or null when the spec cannot be
 * played: x must come out a whole number from 1 to 20, there must be at least
 * one box, and each pan must fit on screen.
 */
export function makePuzzle(spec) {
  const L = parseSide(spec?.left);
  const R = parseSide(spec?.right);
  if (!L || !R || L.b === R.b) return null;
  const x = (R.s - L.s) / (L.b - R.b);
  if (!Number.isInteger(x) || x < 1 || x > 20) return null;
  for (const side of [L, R]) {
    if (side.b > LIMITS.boxes || side.s > LIMITS.stones) return null;
  }
  return { L, R, x, guesses: guessOptions(spec?.guess, x, L.b + R.b) };
}

/** Choices for "guess first": the lesson's own, or four made around x. */
export function guessOptions(guess, x, boxes) {
  if (Array.isArray(guess)) {
    const own = [...new Set(guess.map(Number).filter((n) => Number.isInteger(n) && n >= 0))];
    return own.includes(x) && own.length >= 2 ? own.slice(0, 4).sort((a, b) => a - b) : null;
  }
  if (!guess) return null;
  const picks = new Set([x, x + 1]);
  if (x > 1) picks.add(x - 1);
  // A tempting wrong answer: all the boxes' stones together.
  if (boxes > 1) picks.add(x * boxes);
  for (let n = x + 2; picks.size < 4; n += 1) picks.add(n);
  return [...picks].slice(0, 4).sort((a, b) => a - b);
}

export const startState = (puzzle) => ({ L: { ...puzzle.L }, R: { ...puzzle.R }, x: puzzle.x });

/** Boxes can only come off when both pans have one, so a box is never lost. */
export function canTake(state, side, kind) {
  if (kind === 'stone') return state[side].s > 0;
  return state.L.b > 0 && state.R.b > 0;
}

/**
 * Takes one stone or box off a side. A move is "wrong" when the scale was
 * already tipped and the move tips it further.
 */
export function take(state, side, kind) {
  if (!canTake(state, side, kind)) return { state, wrong: false, moved: false };
  const before = tilt(state);
  const pan = { ...state[side] };
  if (kind === 'stone') pan.s -= 1; else pan.b -= 1;
  const next = { ...state, [side]: pan };
  const after = tilt(next);
  return { state: next, wrong: before !== 0 && Math.abs(after) > Math.abs(before), moved: true };
}

/** Which side holds only boxes, when the other holds only stones. */
function boxSide(state) {
  if (state.L.b > 0 && state.L.s === 0 && state.R.b === 0) return 'L';
  if (state.R.b > 0 && state.R.s === 0 && state.L.b === 0) return 'R';
  return null;
}

/**
 * Where the puzzle stands:
 * - tipped: the sides differ
 * - stuck: tipped, and no move can bring it back
 * - level: level, keep going
 * - share: level, one side all boxes (more than one), the other all stones
 * - solved: one box alone against stones, level
 */
export function status(state) {
  const d = tilt(state);
  if (d !== 0) {
    const sides = ['L', 'R'];
    const helps = sides.some((side) => ['stone', 'box'].some((kind) => {
      const moved = take(state, side, kind);
      return moved.moved && Math.abs(tilt(moved.state)) < Math.abs(d);
    }));
    return helps ? 'tipped' : 'stuck';
  }
  const side = boxSide(state);
  if (!side) return 'level';
  return state[side].b === 1 ? 'solved' : 'share';
}

/** Shares both sides into as many groups as there are boxes. */
export function share(state) {
  const side = boxSide(state);
  if (!side || status(state) !== 'share') return state;
  const groups = state[side].b;
  const other = side === 'L' ? 'R' : 'L';
  return { ...state, [side]: { b: 1, s: 0 }, [other]: { b: 0, s: state[other].s / groups } };
}

export const shareGroups = (state) => { const side = boxSide(state); return side ? state[side].b : 0; };

/** "2x + 3" for the equation strip. */
export function sideText(side) {
  const terms = [];
  if (side.b) terms.push(`${side.b > 1 ? side.b : ''}x`);
  if (side.s || !side.b) terms.push(String(side.s));
  return terms.join(' + ');
}

/** 3 stars with no wrong moves, 2 for one or two, 1 after that. */
export const starsForMoves = (wrong) => (wrong === 0 ? 3 : wrong <= 2 ? 2 : 1);

/** A lesson page's interactive, if it is a balance puzzle that can be played. */
export function balancePuzzles(interactive) {
  if (!interactive || interactive.type !== 'balance') return [];
  const list = Array.isArray(interactive.puzzles) ? interactive.puzzles : [interactive];
  return list.map((spec) => {
    const puzzle = makePuzzle(spec);
    return puzzle ? { ...puzzle, spec } : null;
  }).filter(Boolean);
}
