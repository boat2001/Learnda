// Shared drawing kit for Learnda lesson diagrams (SVG, no dependencies).
//
// Every picture is drawn for one level band. The band sets the canvas width
// and the smallest text, so the picture stays readable in the lesson player
// on a phone (about 320px wide), and it sets what the picture may contain.
// See README.md in this folder for the rules behind each band.
const fs = require('fs');
const path = require('path');

const C = {
  paper: '#fbf7ef', ink: '#1f3049', soft: '#5a6a82', faint: '#a9b3c2', line: '#e2d8c4',
  blue: '#3e7fdd', blueInk: '#2257b8', blueTint: '#e3edfb',
  green: '#73a24b', greenInk: '#4f7a2e', greenTint: '#e8f1df',
  orange: '#f7811f', orangeInk: '#b5560a', orangeTint: '#fff0e0',
  yellow: '#fab82c', yellowInk: '#a87a0e', yellowTint: '#fff6dc',
  red: '#e0533d', redInk: '#a73420', redTint: '#fde6e2',
  white: '#ffffff',
};

// Text sizes are in canvas units. Rendered size on a 320px-wide phone
// figure = size * 320 / width; `min` keeps every label at 12px or more there.
const LEVELS = {
  kg: { name: 'Kindergarten', width: 480, min: 30, body: 34, big: 56, stroke: 4, radius: 22 },
  lower_primary: { name: 'Lower Primary (B1–B3)', width: 520, min: 26, body: 30, big: 52, stroke: 3.5, radius: 18 },
  upper_primary: { name: 'Upper Primary (B4–B6)', width: 600, min: 24, body: 28, big: 46, stroke: 3, radius: 16 },
  jhs: { name: 'JHS', width: 640, min: 24, body: 26, big: 42, stroke: 3, radius: 14 },
  shs: { name: 'SHS', width: 640, min: 22, body: 24, big: 36, stroke: 2.5, radius: 12 },
};

const levelForClass = (code) => {
  const c = String(code || '').toUpperCase();
  if (/^KG/.test(c)) return 'kg';
  if (/^B[1-3]$/.test(c)) return 'lower_primary';
  if (/^B[4-6]$/.test(c)) return 'upper_primary';
  if (/^JHS/.test(c)) return 'jhs';
  if (/^SHS/.test(c)) return 'shs';
  throw new Error(`Unknown class ${code}`);
};

const FONT = `font-family="'Nunito','Segoe UI',Roboto,Arial,sans-serif"`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// `*x*` in a label becomes an italic x (variables), everything else is escaped.
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<tspan font-style="italic">$1</tspan>');

function canvas(levelKey) {
  const L = LEVELS[levelKey];
  if (!L) throw new Error(`Unknown level ${levelKey}`);
  const parts = [];
  const add = (s) => { parts.push(s); return s; };

  const api = {
    L, C, W: L.width,
    add,
    /** Text. `size` below the level minimum is refused, so nothing gets too small. */
    text(x, y, s, { size = L.body, fill = C.ink, weight = 700, anchor = 'middle', italic = false } = {}) {
      if (size < L.min) throw new Error(`Text "${s}" is ${size}, under the ${L.name} minimum of ${L.min}`);
      // y is the visual middle of the line: shift by ~0.35em to the baseline.
      return add(`<text x="${x}" y="${(y + size * 0.35).toFixed(1)}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}>${rich(s)}</text>`);
    },
    rect(x, y, w, h, { fill = C.white, stroke = C.ink, sw = L.stroke, r = L.radius, dash = '' } = {}) {
      return add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
    },
    /** A rounded box with a centred label. */
    chip(cx, cy, w, h, label, { fill = C.white, stroke = C.ink, size = L.body, color = C.ink, weight = 800, dash = '' } = {}) {
      api.rect(cx - w / 2, cy - h / 2, w, h, { fill, stroke, dash });
      if (label !== '') api.text(cx, cy, label, { size, fill: color, weight });
    },
    /** Downward or rightward arrow from (x1,y1) to (x2,y2). */
    arrow(x1, y1, x2, y2, color = C.soft, sw = L.stroke + 1) {
      const a = Math.atan2(y2 - y1, x2 - x1), h = 10 + sw;
      const p = (t) => `${(x2 - h * Math.cos(a + t)).toFixed(1)} ${(y2 - h * Math.sin(a + t)).toFixed(1)}`;
      add(`<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`);
      return add(`<path d="M${p(0.5)} L${x2} ${y2} L${p(-0.5)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`);
    },
    line(x1, y1, x2, y2, { color = C.line, sw = 2, dash = '' } = {}) {
      return add(`<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`);
    },
    /** A numbered step badge. */
    badge(cx, cy, n, color = C.blue) {
      const r = L.min * 0.75;
      add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`);
      return api.text(cx, cy, String(n), { size: L.min, fill: C.white, weight: 800 });
    },

    // ---------- objects ----------
    counter(cx, cy, r = 14) {
      return add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.orange}" stroke="${C.orangeInk}" stroke-width="2.5"/><circle cx="${cx - r * 0.3}" cy="${cy - r * 0.3}" r="${r * 0.28}" fill="#fff" opacity=".55"/>`);
    },
    /** Counters in rows of `perRow`, centred on cx, bottom row resting at `base`. */
    counters(n, cx, base, { r = 14, perRow = 6 } = {}) {
      const d = r * 2 + 3;
      let left = n, row = 0;
      while (left > 0) {
        const k = Math.min(perRow, left);
        const start = cx - ((k - 1) * d) / 2;
        for (let i = 0; i < k; i++) api.counter(start + i * d, base - r - row * (d - 4), r);
        left -= k; row += 1;
      }
    },
    /** A cloth bag holding an unknown number, labelled with `label` (default x). */
    bag(cx, base, { w = 48, h = 58, label = '*x*' } = {}) {
      const x = cx - w / 2, top = base - h;
      add(`<path d="M${x + 8} ${top + 15} Q${x} ${base} ${cx} ${base} Q${x + w} ${base} ${x + w - 8} ${top + 15} Z" fill="${C.green}" stroke="${C.greenInk}" stroke-width="2.5"/>`);
      add(`<path d="M${x + 12} ${top + 15} L${x + 16} ${top + 2} L${x + w - 16} ${top + 2} L${x + w - 12} ${top + 15}" fill="${C.green}" stroke="${C.greenInk}" stroke-width="2.5" stroke-linejoin="round"/>`);
      add(`<path d="M${x + 10} ${top + 16} H${x + w - 10}" stroke="${C.greenInk}" stroke-width="3" stroke-linecap="round"/>`);
      if (label) add(`<text x="${cx}" y="${base - 14}" ${FONT} font-size="${Math.round(w * 0.55)}" font-weight="800" fill="#fff" text-anchor="middle">${rich(label)}</text>`);
    },
    /** A closed mystery box with a question mark (primary unknowns). */
    box(cx, base, s = 56) {
      const x = cx - s / 2, y = base - s;
      add(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="8" fill="${C.blue}" stroke="${C.blueInk}" stroke-width="3"/>`);
      add(`<path d="M${x} ${y + s * 0.3} H${x + s}" stroke="${C.blueInk}" stroke-width="3"/>`);
      add(`<text x="${cx}" y="${y + s * 0.84}" ${FONT} font-size="${Math.round(s * 0.55)}" font-weight="900" fill="#fff" text-anchor="middle">?</text>`);
    },
    mango(cx, cy, s = 1) {
      add(`<g transform="translate(${cx} ${cy}) scale(${s})">`
        + `<path d="M-2 -24 Q-26 -22 -26 2 Q-24 26 2 26 Q26 24 24 -2 Q22 -26 -2 -24 Z" fill="${C.yellow}" stroke="${C.orangeInk}" stroke-width="3"/>`
        + `<path d="M4 -22 Q-6 4 14 18" fill="none" stroke="${C.orange}" stroke-width="5" opacity=".5" stroke-linecap="round"/>`
        + `<path d="M-2 -24 Q8 -40 24 -34 Q12 -22 -2 -24 Z" fill="${C.green}" stroke="${C.greenInk}" stroke-width="2.5"/>`
        + `<circle cx="-12" cy="-8" r="5" fill="#fff" opacity=".5"/></g>`);
    },
    /** Algebra tile: kind 'x' (long), '+' or '-' (unit). Returns the tile's width. */
    tile(x, cy, kind, { s = 34, mark = false, ghost = false } = {}) {
      if (kind === 'x') {
        const w = s * 2.6;
        add(`<rect x="${x}" y="${cy - s * 0.6}" width="${w}" height="${s * 1.2}" rx="7" fill="${C.green}" stroke="${C.greenInk}" stroke-width="2.5"/>`);
        add(`<text x="${x + w / 2}" y="${cy + s * 0.3}" ${FONT} font-size="${Math.round(s * 0.85)}" font-weight="800" font-style="italic" fill="#fff" text-anchor="middle">x</text>`);
        return w;
      }
      const pos = kind === '+';
      const fill = ghost ? 'none' : pos ? C.yellow : C.red;
      const stroke = ghost ? C.faint : mark ? C.blue : pos ? C.yellowInk : C.redInk;
      add(`<rect x="${x}" y="${cy - s / 2}" width="${s}" height="${s}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${mark ? 4 : 2.5}"${ghost ? ' stroke-dasharray="5 4"' : ''}/>`);
      add(`<text x="${x + s / 2}" y="${cy + s * 0.28}" ${FONT} font-size="${Math.round(s * 0.75)}" font-weight="800" fill="${ghost ? C.faint : pos ? C.ink : '#fff'}" text-anchor="middle">${pos ? '+' : '−'}</text>`);
      return s;
    },
    /** A level balance. Returns the pan geometry so callers can load the pans. */
    balance({ cx = L.width / 2, beamY = 120, spread = 155, panW = 200, panY = 250, standBottom = 330 } = {}) {
      const lx = cx - spread, rx = cx + spread;
      add(`<rect x="${cx - 8}" y="${beamY + 8}" width="16" height="${standBottom - beamY - 8}" rx="4" fill="${C.soft}"/>`);
      add(`<rect x="${cx - 70}" y="${standBottom}" width="140" height="18" rx="9" fill="${C.ink}"/>`);
      add(`<path d="M${cx - 22} ${beamY + 12} L${cx} ${beamY - 18} L${cx + 22} ${beamY + 12} Z" fill="${C.ink}"/>`);
      add(`<rect x="${lx - 30}" y="${beamY - 6}" width="${2 * spread + 60}" height="12" rx="6" fill="${C.ink}"/>`);
      add(`<circle cx="${cx}" cy="${beamY}" r="7" fill="${C.yellow}" stroke="${C.ink}" stroke-width="2"/>`);
      for (const px of [lx, rx]) {
        add(`<circle cx="${px}" cy="${beamY}" r="6" fill="${C.yellow}"/>`);
        add(`<path d="M${px} ${beamY + 2} L${px - panW / 2 + 6} ${panY} M${px} ${beamY + 2} L${px + panW / 2 - 6} ${panY}" stroke="${C.soft}" stroke-width="2.5"/>`);
        add(`<path d="M${px - panW / 2} ${panY} Q${px} ${panY + 38} ${px + panW / 2} ${panY} Z" fill="${C.blueTint}" stroke="${C.blue}" stroke-width="3" stroke-linejoin="round"/>`);
      }
      return { left: lx, right: rx, base: panY, labelY: panY + 58 };
    },

    /** Finish: wrap in a full SVG document with the given height and accessible title. */
    done(height, title) {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${height}" viewBox="0 0 ${L.width} ${height}" role="img" aria-labelledby="t">
<title id="t">${esc(title)}</title>
<rect width="${L.width}" height="${height}" rx="18" fill="${C.paper}"/>
${parts.join('\n')}
</svg>
`;
    },
  };
  return api;
}

function save(dir, name, svgText) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, svgText);
  return file;
}

module.exports = { C, LEVELS, levelForClass, canvas, save };
