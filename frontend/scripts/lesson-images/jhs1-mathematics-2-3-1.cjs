// JHS1 Mathematics 2.3.1 "Solving Linear Equations": the three reading-page diagrams.
// Usage (from frontend/): node scripts/lesson-images/jhs1-mathematics-2-3-1.cjs
const path = require('path');
const { canvas, save } = require('./kit.cjs');

const OUT = path.join(__dirname, '..', '..', 'public', 'lesson-images', 'k12', 'jhs1-mathematics');
const LEVEL = 'jhs';

// ---------- 1. From words to equations ----------
{
  const k = canvas(LEVEL);
  const { C } = k;
  k.text(320, 40, 'Call the unknown number *x*', { size: 24, fill: C.soft, weight: 700 });
  const rows = [
    ['Three times a number', '3*x*', C.green, C.greenTint],
    ['minus 4', '− 4', C.orange, C.orangeTint],
    ['is', '=', C.blue, C.blueTint],
    ['11', '11', C.yellow, C.yellowTint],
  ];
  rows.forEach(([words, sym, stroke, fill], i) => {
    const y = 108 + i * 76;
    k.chip(184, y, 320, 60, words, { fill, stroke, size: 26, weight: 700 });
    k.arrow(360, y, 412, y, stroke);
    k.chip(510, y, 170, 60, sym, { stroke, size: 36 });
  });
  k.text(320, 418, 'Put the pieces together:', { size: 24, fill: C.soft, weight: 700 });
  k.chip(320, 476, 380, 72, '3*x* − 4 = 11', { fill: C.yellowTint, stroke: C.ink, size: 40 });
  save(OUT, 'words-to-equation.svg', k.done(540,
    'Three times a number, minus 4, is 11. Each part becomes a symbol: 3x, minus 4, equals, 11. Together: 3x − 4 = 11.'));
}

// ---------- 2. Balancing with counters ----------
{
  const k = canvas(LEVEL);
  const { C } = k;
  k.text(320, 36, 'The scale is level: both sides are equal', { size: 24, fill: C.soft, weight: 700 });
  const pan = k.balance({ cx: 320, beamY: 110, spread: 160, panW: 216, panY: 250, standBottom: 332 });
  k.bag(pan.left - 66, pan.base);
  k.bag(pan.left - 12, pan.base);
  k.counters(3, pan.left + 58, pan.base, { perRow: 2 });
  k.counters(11, pan.right, pan.base, { perRow: 6 });
  k.text(pan.left, 306, '2*x* + 3', { size: 42, weight: 800 });
  k.text(pan.right, 306, '11', { size: 42, weight: 800 });
  k.line(24, 378, 616, 378, { dash: '6 6' });
  k.counter(44, 416);
  k.text(68, 416, '= 1 counter', { size: 24, fill: C.soft, anchor: 'start' });
  k.bag(330, 444, { w: 40, h: 50 });
  k.text(362, 416, '= *x* counters', { size: 24, fill: C.soft, anchor: 'start' });
  save(OUT, 'balance-2x-plus-3.svg', k.done(456,
    'A level balance. The left pan holds two bags of x counters and 3 loose counters; the right pan holds 11 counters. So 2x + 3 = 11.'));
}

// ---------- 3. Algebra tiles and zero pairs: x − 2 = 5 ----------
{
  const k = canvas(LEVEL);
  const { C } = k;
  const S = 32, D = 38, LX = 40, RX = 360, EQ = 330;
  const header = (y, n, s) => { k.badge(36, y, n); k.text(66, y, s, { size: 26, anchor: 'start' }); };
  const tilesRow = (cy, left, rightPlus, rightMarked = 0) => {
    const w = k.tile(LX, cy, 'x', { s: S });
    left(LX + w + 16, cy);
    k.text(EQ, cy, '=', { size: 42, fill: C.soft });
    for (let i = 0; i < rightPlus; i++) k.tile(RX + i * D, cy, '+', { s: S, mark: i >= rightPlus - rightMarked });
  };
  const pairs = (x0, cy, ghost) => {
    for (let i = 0; i < 2; i++) {
      const x = x0 + i * 52;
      k.rect(x - 8, cy - 46, S + 16, 92, { fill: 'none', stroke: ghost ? C.faint : C.blue, sw: 2.5, r: 24, dash: '5 4' });
      k.tile(x, cy - 19, '-', { s: S, ghost });
      k.tile(x, cy + 19, '+', { s: S, ghost, mark: !ghost });
    }
  };

  header(36, 1, 'Start:   *x* − 2 = 5');
  tilesRow(100, (x, cy) => { k.tile(x, cy, '-', { s: S }); k.tile(x + D, cy, '-', { s: S }); }, 5);
  k.line(24, 160, 616, 160, { dash: '6 6' });

  header(194, 2, 'Add 2 to both sides');
  tilesRow(270, (x, cy) => { pairs(x, cy, false); k.text(x + 112, cy, '= 0', { size: 24, fill: C.blue, anchor: 'start', weight: 800 }); }, 7, 2);
  k.line(24, 344, 616, 344, { dash: '6 6' });

  header(378, 3, 'Zero pairs cancel:   *x* = 7');
  tilesRow(454, (x, cy) => pairs(x, cy, true), 7);

  k.line(24, 520, 616, 520, { dash: '6 6' });
  k.tile(40, 560, '+', { s: S }); k.text(82, 560, '+1', { size: 24, fill: C.soft, anchor: 'start' });
  k.tile(160, 560, '-', { s: S }); k.text(202, 560, '−1', { size: 24, fill: C.soft, anchor: 'start' });
  k.tile(280, 560, '+', { s: S, mark: true }); k.text(322, 560, 'tiles we added', { size: 24, fill: C.soft, anchor: 'start' });
  save(OUT, 'algebra-tiles-zero-pairs.svg', k.done(596,
    'Algebra tiles for x − 2 = 5. Step 1: an x tile and two −1 tiles equal five +1 tiles. Step 2: add two +1 tiles to both sides; each pairs with a −1 to make zero. Step 3: the zero pairs cancel, leaving x equal to seven +1 tiles, so x = 7.'));
}

console.log('Wrote', OUT);
