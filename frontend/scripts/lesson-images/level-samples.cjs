// One idea, "both sides are equal", drawn for each level band, to show how
// the same concept is pitched differently for each class. Reference only:
// these are not attached to any lesson.
// Usage (from frontend/): node scripts/lesson-images/level-samples.cjs
const path = require('path');
const { canvas, save } = require('./kit.cjs');

const OUT = path.join(__dirname, 'samples');

// KG: real objects, no symbols, one or two words, counts to 5.
{
  const k = canvas('kg');
  const { C } = k;
  k.text(240, 44, 'Same!', { size: 52, fill: C.green, weight: 900 });
  const pan = k.balance({ cx: 240, beamY: 120, spread: 118, panW: 190, panY: 270, standBottom: 350 });
  for (const px of [pan.left, pan.right]) {
    k.mango(px - 46, pan.base - 26, 0.8); k.mango(px, pan.base - 26, 0.8); k.mango(px + 46, pan.base - 26, 0.8);
  }
  k.text(pan.left, 330, '3', { size: 56, weight: 900 });
  k.text(pan.right, 330, '3', { size: 56, weight: 900 });
  save(OUT, 'kg-same.svg', k.done(390, 'A level balance with 3 mangoes on each side. Same!'));
}

// Lower primary (B1–B3): objects with numerals underneath, +, = only.
{
  const k = canvas('lower_primary');
  const { C } = k;
  k.text(260, 40, '3 and 2 make 5', { size: 30, fill: C.soft });
  const groups = [[78, 116, 3], [232, 84, 2], [420, 172, 5]];
  for (const [cx, w, n] of groups) {
    k.rect(cx - w / 2, 80, w, 92, { fill: C.orangeTint, stroke: C.orange });
    k.counters(n, cx, 140, { r: 14, perRow: 5 });
    k.text(cx, 216, String(n), { size: 52, weight: 900 });
  }
  k.text(155, 126, '+', { size: 52, fill: C.soft, weight: 900 });
  k.text(304, 126, '=', { size: 52, fill: C.soft, weight: 900 });
  k.text(155, 216, '+', { size: 52, fill: C.soft, weight: 900 });
  k.text(304, 216, '=', { size: 52, fill: C.soft, weight: 900 });
  save(OUT, 'lower-primary-3-plus-2.svg', k.done(260, '3 counters and 2 counters make 5 counters: 3 + 2 = 5.'));
}

// Upper primary (B4–B6): a mystery box stands for the unknown; symbols beside objects.
{
  const k = canvas('upper_primary');
  const { C } = k;
  k.text(300, 38, 'What is in the box?', { size: 30, weight: 800 });
  const pan = k.balance({ cx: 300, beamY: 110, spread: 148, panW: 210, panY: 250, standBottom: 330 });
  k.box(pan.left - 44, pan.base - 2, 58);
  k.counters(3, pan.left + 42, pan.base, { r: 15, perRow: 2 });
  k.counters(7, pan.right, pan.base, { r: 15, perRow: 4 });
  k.text(pan.left, 306, '? + 3', { size: 46, weight: 900 });
  k.text(pan.right, 306, '7', { size: 46, weight: 900 });
  k.chip(300, 392, 360, 58, 'Take 3 from each side', { fill: C.yellowTint, stroke: C.yellow, size: 26, weight: 800 });
  save(OUT, 'upper-primary-box-plus-3.svg', k.done(440, 'A level balance: a mystery box and 3 counters on the left, 7 counters on the right. Take 3 from each side to find what is in the box.'));
}

// SHS: the same equation solved graphically — notation, axes, an exact reading.
{
  const k = canvas('shs');
  const { C } = k;
  const X0 = 80, Y0 = 424, SX = 82, SY = 24; // origin, px per unit
  const px = (x) => X0 + x * SX, py = (y) => Y0 - y * SY;
  k.text(320, 34, 'Solve 2*x* + 3 = 11 graphically', { size: 26, weight: 800 });
  for (let x = 1; x <= 6; x++) k.line(px(x), py(0), px(x), py(14), { color: C.line, sw: 1.5 });
  for (let y = 2; y <= 14; y += 2) k.line(px(0), py(y), px(6), py(y), { color: C.line, sw: 1.5 });
  k.arrow(px(0), py(0), px(6.6), py(0), C.ink, 3);
  k.arrow(px(0), py(0), px(0), py(14.6), C.ink, 3);
  for (let x = 1; x <= 6; x++) k.text(px(x), py(0) + 24, String(x), { size: 22, fill: C.soft });
  for (let y = 2; y <= 14; y += 4) k.text(px(0) - 14, py(y), String(y), { size: 22, fill: C.soft, anchor: 'end' });
  k.text(px(6.6) + 4, py(0) + 26, '*x*', { size: 24 });
  k.text(px(0) + 16, py(14.6) + 6, '*y*', { size: 24, anchor: 'start' });
  k.add(`<path d="M${px(0)} ${py(3)} L${px(5.5)} ${py(14)}" stroke="${C.blue}" stroke-width="4" stroke-linecap="round"/>`);
  k.add(`<path d="M${px(0)} ${py(11)} L${px(6.2)} ${py(11)}" stroke="${C.orange}" stroke-width="4" stroke-linecap="round"/>`);
  k.line(px(4), py(11), px(4), py(0), { color: C.ink, sw: 2.5, dash: '6 5' });
  k.add(`<circle cx="${px(4)}" cy="${py(11)}" r="8" fill="${C.ink}"/>`);
  k.text(px(0.25), py(8.6), '*y* = 2*x* + 3', { size: 24, fill: C.blueInk, anchor: 'start' });
  k.text(px(6.2), py(11) + 24, '*y* = 11', { size: 24, fill: C.orangeInk, anchor: 'end' });
  k.text(px(4) - 12, py(11) - 24, '(4, 11)', { size: 24, anchor: 'end' });
  k.chip(px(4), py(0) + 60, 116, 40, '*x* = 4', { fill: C.yellowTint, stroke: C.ink, size: 24 });
  save(OUT, 'shs-graphical.svg', k.done(514, 'Graphs of y = 2x + 3 and y = 11 cross at (4, 11), so the solution of 2x + 3 = 11 is x = 4.'));
}

console.log('Wrote', OUT);
