// KG1 All Around Us 6.5 "Parts of a Plant": the story picture and one picture per activity.
// Usage (from frontend/): node scripts/lesson-images/kg1-all-around-us-6-5.cjs
const path = require('path');
const { canvas, save } = require('./kit.cjs');

const OUT = path.join(__dirname, '..', '..', 'public', 'lesson-images', 'k12', 'kg1-all-around-us');
const LEVEL = 'kg';
const SOIL = '#9a6a43', SOIL_DARK = '#7a4f2e', ROOT = '#6b4423', PINK = '#ec6a9c', PINK_INK = '#b8406f', FRUIT = '#e8542f';

// ---------- plant parts ----------
const leafPath = (len, wid) => `M0 0 Q${len * 0.45} ${-wid} ${len} 0 Q${len * 0.45} ${wid} 0 0 Z`;
function leaf(k, x, y, angle, len = 70, wid = 26) {
  const { C } = k;
  k.add(`<g transform="translate(${x} ${y}) rotate(${angle})"><path d="${leafPath(len, wid)}" fill="${C.green}" stroke="${C.greenInk}" stroke-width="3" stroke-linejoin="round"/><path d="M4 0 L${len - 10} 0" stroke="${C.greenInk}" stroke-width="2.5" stroke-linecap="round"/></g>`);
}
function flower(k, cx, cy, r = 15) {
  const { C } = k;
  let petals = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    petals += `<circle cx="${(cx + Math.cos(a) * r * 1.25).toFixed(1)}" cy="${(cy + Math.sin(a) * r * 1.25).toFixed(1)}" r="${r}" fill="${PINK}" stroke="${PINK_INK}" stroke-width="2.5"/>`;
  }
  k.add(petals + `<circle cx="${cx}" cy="${cy}" r="${r * 0.85}" fill="${C.yellow}" stroke="${C.orangeInk}" stroke-width="2.5"/>`);
}
function fruit(k, cx, cy, r = 17) {
  const { C } = k;
  k.add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${FRUIT}" stroke="#a8341a" stroke-width="2.5"/><circle cx="${cx - r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.25}" fill="#fff" opacity=".5"/>`
    + `<path d="M${cx - 6} ${cy - r + 1} L${cx} ${cy - r - 6} L${cx + 6} ${cy - r + 1}" fill="${C.green}" stroke="${C.greenInk}" stroke-width="2" stroke-linejoin="round"/>`);
}
function roots(k, cx, top, depth = 90, spread = 60, w = 5) {
  const d = [
    `M${cx} ${top} C${cx - 4} ${top + depth * 0.4} ${cx + 4} ${top + depth * 0.7} ${cx} ${top + depth}`,
    `M${cx} ${top + 12} C${cx - spread * 0.4} ${top + 25} ${cx - spread * 0.8} ${top + depth * 0.5} ${cx - spread} ${top + depth * 0.8}`,
    `M${cx} ${top + 12} C${cx + spread * 0.4} ${top + 25} ${cx + spread * 0.8} ${top + depth * 0.5} ${cx + spread} ${top + depth * 0.75}`,
    `M${cx - spread * 0.45} ${top + depth * 0.35} C${cx - spread * 0.4} ${top + depth * 0.6} ${cx - spread * 0.5} ${top + depth * 0.8} ${cx - spread * 0.35} ${top + depth}`,
    `M${cx + spread * 0.5} ${top + depth * 0.38} C${cx + spread * 0.55} ${top + depth * 0.6} ${cx + spread * 0.35} ${top + depth * 0.8} ${cx + spread * 0.45} ${top + depth * 0.98}`,
  ];
  k.add(d.map((p, i) => `<path d="${p}" fill="none" stroke="${ROOT}" stroke-width="${i ? w - 1.5 : w}" stroke-linecap="round"/>`).join(''));
}
/** A whole plant standing on ground level `g`, stem `h` tall. Returns key points for labels. */
function plant(k, cx, g, h = 190) {
  const { C } = k;
  const top = g - h;
  roots(k, cx, g, 95, 62);
  k.add(`<path d="M${cx} ${g} C${cx - 6} ${g - h * 0.4} ${cx + 6} ${g - h * 0.7} ${cx} ${top}" fill="none" stroke="${C.greenInk}" stroke-width="9" stroke-linecap="round"/>`);
  k.add(`<path d="M${cx} ${g} C${cx - 6} ${g - h * 0.4} ${cx + 6} ${g - h * 0.7} ${cx} ${top}" fill="none" stroke="${C.green}" stroke-width="5" stroke-linecap="round"/>`);
  leaf(k, cx, g - h * 0.28, 200);
  leaf(k, cx, g - h * 0.45, -25);
  leaf(k, cx, g - h * 0.68, 205, 60, 22);
  // a side twig carrying the fruit
  const fy = g - h * 0.3;
  k.add(`<path d="M${cx} ${fy} Q${cx + 26} ${fy - 6} ${cx + 40} ${fy + 8}" fill="none" stroke="${C.greenInk}" stroke-width="4" stroke-linecap="round"/>`);
  fruit(k, cx + 42, fy + 26);
  flower(k, cx, top - 10);
  return { flower: [cx + 32, top - 10], stem: [cx + 3, top + 40], leaf: [cx + 40, g - h * 0.45 - 20], fruit: [cx + 59, fy + 26], root: [cx + 50, g + 60] };
}
function ground(k, g, w, h) {
  k.add(`<rect x="0" y="${g}" width="${w}" height="${h - g}" fill="${SOIL}"/>`);
  k.add(`<path d="M0 ${g} H${w}" stroke="${SOIL_DARK}" stroke-width="4"/>`);
  for (let i = 0; i < 26; i++) {
    const x = (i * 73) % w + 8, y = g + 14 + ((i * 37) % (h - g - 24));
    k.add(`<circle cx="${x}" cy="${y}" r="${2 + (i % 3)}" fill="${SOIL_DARK}" opacity=".6"/>`);
  }
}
// The canvas paper has rounded corners; clip full-bleed art to them.
const clip = (k, w, h) => k.add(`<clipPath id="card"><rect width="${w}" height="${h}" rx="18"/></clipPath><g clip-path="url(#card)">`);

// ---------- story: there is more of the plant hidden in the soil ----------
{
  const k = canvas(LEVEL), W = 480, H = 400, G = 250;
  const { C } = k;
  clip(k, W, H);
  k.add(`<rect width="${W}" height="${G}" fill="#dcecfb"/>`);
  k.add(`<circle cx="408" cy="64" r="34" fill="${C.yellow}" stroke="${C.orange}" stroke-width="4"/>`);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    k.add(`<path d="M${408 + Math.cos(a) * 44} ${64 + Math.sin(a) * 44} L${408 + Math.cos(a) * 58} ${64 + Math.sin(a) * 58}" stroke="${C.orange}" stroke-width="5" stroke-linecap="round"/>`);
  }
  ground(k, G, W, H);
  // the path Abena walks on
  k.add(`<path d="M0 ${G - 2} H130 L150 ${G + 8} H0 Z" fill="#d9c7a6"/>`);
  for (let i = 0; i < 4; i++) k.add(`<ellipse cx="${22 + i * 34}" cy="${G + 2}" rx="12" ry="5" fill="#c4ae88"/>`);
  // tufts of grass
  for (const x of [190, 330, 440]) k.add(`<path d="M${x} ${G} l-8 -18 M${x} ${G} l0 -22 M${x} ${G} l8 -18" stroke="${C.green}" stroke-width="4" stroke-linecap="round"/>`);
  plant(k, 260, G, 170);
  // a gentle spotlight on the hidden part
  k.add(`<ellipse cx="260" cy="${G + 62}" rx="104" ry="70" fill="none" stroke="${C.yellow}" stroke-width="5" stroke-dasharray="10 8"/>`);
  k.add('</g>');
  save(OUT, 'plant-story.svg', k.done(H, 'A plant beside a path. Its leaves and stem are above the ground; its roots are hidden in the soil, circled.'));
}

// ---------- song: the five parts, one word each ----------
{
  const k = canvas(LEVEL), W = 480, H = 520, G = 340;
  const { C } = k;
  clip(k, W, H);
  ground(k, G, W, H);
  const p = plant(k, 150, G, 220);
  const labels = [
    ['flower', p.flower, 70, PINK],
    ['stem', p.stem, 156, C.greenInk],
    ['leaf', p.leaf, 242, C.green],
    ['fruit', p.fruit, 328, FRUIT],
    ['root', p.root, 440, ROOT],
  ];
  for (const [word, [x, y], ly, color] of labels) {
    k.add(`<path d="M${x} ${y} L330 ${ly}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="5" fill="${C.ink}"/>`);
    k.chip(396, ly, 132, 56, word, { fill: C.white, stroke: color, size: 32 });
  }
  k.add('</g>');
  save(OUT, 'plant-parts.svg', k.done(H, 'A plant with five parts labelled: flower, fruit, leaf, stem and root.'));
}

// ---------- colour the shapes: the finished paper plant ----------
{
  const k = canvas(LEVEL), W = 480, H = 380;
  const { C } = k;
  // the sheet of paper
  k.add(`<g transform="rotate(-3 200 190)"><rect x="60" y="28" width="250" height="330" rx="6" fill="#fff" stroke="${C.line}" stroke-width="3"/></g>`);
  // pencil stem line
  k.add(`<path d="M185 300 L185 110" stroke="#4a4a4a" stroke-width="4" stroke-linecap="round"/>`);
  // glued paper shapes, with cut-edge dashes
  const cut = `stroke-dasharray="7 5"`;
  k.add(`<g transform="translate(185 205) rotate(200)"><path d="${leafPath(80, 30)}" fill="${C.green}" stroke="${C.greenInk}" stroke-width="3" ${cut}/></g>`);
  k.add(`<g transform="translate(185 165) rotate(-20)"><path d="${leafPath(80, 30)}" fill="${C.green}" stroke="${C.greenInk}" stroke-width="3" ${cut}/></g>`);
  k.add(`<path d="M185 298 L150 340 M185 298 L185 345 M185 298 L222 338 M168 318 L160 340 M203 318 L212 342" stroke="${ROOT}" stroke-width="9" stroke-linecap="round"/>`);
  flower(k, 185, 92, 20);
  // three crayons, one per colour
  const crayon = (x, y, fill, ink) => k.add(`<g transform="translate(${x} ${y}) rotate(-60)"><rect x="0" y="-12" width="96" height="24" rx="4" fill="${fill}" stroke="${ink}" stroke-width="2.5"/><rect x="18" y="-12" width="14" height="24" fill="#fff" opacity=".45"/><path d="M96 -12 L122 0 L96 12 Z" fill="${fill}" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/></g>`);
  crayon(330, 340, C.green, C.greenInk);
  crayon(368, 340, PINK, PINK_INK);
  crayon(406, 340, ROOT, '#4a2e17');
  save(OUT, 'paper-plant.svg', k.done(H, 'A paper plant glued on a sheet: a pencil stem, two green paper leaves, a pink paper flower and a brown paper root, with green, pink and brown crayons.'));
}

// ---------- blend plant words: picture cards with sound buttons ----------
{
  const k = canvas(LEVEL), W = 480, H = 330;
  const { C } = k;
  const cards = [
    { cx: 84, sounds: ['s', 't', 'e', 'm'], draw: (cx) => {
      k.add(`<path d="M${cx} 150 C${cx - 5} 120 ${cx + 5} 90 ${cx} 54" stroke="${C.greenInk}" stroke-width="12" stroke-linecap="round" fill="none"/><path d="M${cx} 150 C${cx - 5} 120 ${cx + 5} 90 ${cx} 54" stroke="${C.green}" stroke-width="7" stroke-linecap="round" fill="none"/>`);
      leaf(k, cx, 98, -30, 34, 12);
    } },
    { cx: 240, sounds: ['l', 'ea', 'f'], draw: (cx) => leaf(k, cx - 48, 112, -30, 110, 40) },
    { cx: 396, sounds: ['r', 'oo', 't'], draw: (cx) => roots(k, cx, 58, 92, 50, 7) },
  ];
  // Rough bold-letter widths at 40 units, so letters sit close and each sound's mark sits under it.
  const WIDTH = { s: 20, t: 15, e: 22, m: 29, l: 11, a: 21, f: 14, r: 15, o: 23 };
  const GAP = 3;
  const span = (g) => [...g].reduce((n, ch) => n + (WIDTH[ch] || 22) + GAP, 0);
  for (const card of cards) {
    k.rect(card.cx - 72, 24, 144, 286, { fill: C.white, stroke: C.line });
    card.draw(card.cx);
    let x = card.cx - span(card.sounds.join('')) / 2;
    for (const s of card.sounds) {
      const w = span(s), mid = x + w / 2;
      let lx = x;
      for (const ch of s) { const cw = WIDTH[ch] || 22; k.text(lx + cw / 2, 214, ch, { size: 40, weight: 800 }); lx += cw + GAP; }
      if (s.length === 1) k.add(`<circle cx="${mid}" cy="262" r="7" fill="${C.blue}"/>`);
      else k.add(`<path d="M${x + 4} 262 H${x + w - 9}" stroke="${C.blue}" stroke-width="7" stroke-linecap="round"/>`);
      x += w;
    }
  }
  save(OUT, 'blend-cards.svg', k.done(H, 'Three picture cards: stem, leaf and root. Under each word, a dot marks each sound: s-t-e-m, l-ea-f, r-oo-t.'));
}

// ---------- where and how it moves: slow leaf, fast ball ----------
{
  const k = canvas(LEVEL), W = 480, H = 360, G = 270;
  const { C } = k;
  k.line(240, 24, 240, 336, { color: C.line, sw: 3, dash: '8 8' });
  k.add(`<path d="M20 ${G} H460" stroke="${SOIL}" stroke-width="6" stroke-linecap="round"/>`);
  // leaf: a swaying path down, two faded earlier positions
  k.add(`<path d="M120 36 C60 70 180 100 120 140 C60 175 180 210 122 ${G - 18}" fill="none" stroke="${C.faint}" stroke-width="4" stroke-dasharray="4 10" stroke-linecap="round"/>`);
  k.add('<g opacity=".3">'); leaf(k, 96, 56, 15, 54, 20); k.add('</g>');
  k.add('<g opacity=".55">'); leaf(k, 110, 146, -15, 54, 20); k.add('</g>');
  leaf(k, 100, G - 20, 8, 58, 22);
  k.text(120, 318, 'slow', { size: 38, weight: 900, fill: C.greenInk });
  // ball: speed lines and a low bounce trail
  k.add(`<path d="M262 ${G - 26} Q300 ${G - 70} 336 ${G - 26}" fill="none" stroke="${C.faint}" stroke-width="4" stroke-dasharray="4 10" stroke-linecap="round"/>`);
  for (const [y, len] of [[G - 46, 52], [G - 28, 70], [G - 10, 52]]) k.add(`<path d="M${372 - len} ${y} H352" stroke="${C.orange}" stroke-width="6" stroke-linecap="round"/>`);
  k.add(`<circle cx="392" cy="${G - 30}" r="30" fill="${C.blue}" stroke="${C.blueInk}" stroke-width="3.5"/><path d="M366 ${G - 44} Q392 ${G - 20} 418 ${G - 44}" fill="none" stroke="#fff" stroke-width="5"/><path d="M370 ${G - 12} Q392 ${G - 34} 414 ${G - 12}" fill="none" stroke="#fff" stroke-width="5"/>`);
  k.text(360, 318, 'fast', { size: 38, weight: 900, fill: C.orangeInk });
  save(OUT, 'slow-fast.svg', k.done(H, 'Left: a leaf drifting down slowly from side to side. Right: a ball rolling fast along the ground.'));
}

console.log('Wrote', OUT);
