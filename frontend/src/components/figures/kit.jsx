// Shared drawing kit for lesson figures: one look for every diagram.
//
// Figures are SVG drawn in code, not image files: they stay sharp, cost no
// download, work offline in the app, follow light and dark mode, and one
// drawing can serve many lessons with different labels. Colours come from
// CSS classes in figures.css, so dark mode needs no extra code here.
import { useId } from 'react';

/** Learnda colours, by role. Use the class names in SVG: fill="currentColor" is avoided. */
export const C = {
  orange: 'f-orange', amber: 'f-amber', green: 'f-green', blue: 'f-blue', navy: 'f-navy',
  red: 'f-red', sky: 'f-sky', soil: 'f-soil', grey: 'f-grey', paper: 'f-paper', ink: 'f-ink', purple: 'f-purple',
};
export const TONES = ['orange', 'blue', 'green', 'amber', 'purple', 'red'];
export const tone = (i) => TONES[i % TONES.length];

/** The figure frame: an SVG with a title and description for screen readers. */
export function Fig({ w = 640, h = 360, title, children, className = '' }) {
  const id = `fig${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg className={`fig-svg ${className}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-labelledby={`${id}-t`}>
      <title id={`${id}-t`}>{title}</title>
      {children}
    </svg>
  );
}


/** Text with a halo so it reads over lines and shapes. */
export function Label({ x, y, children, size = 15, anchor = 'middle', weight = 800, className = '', ...rest }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} className={`f-label ${className}`} {...rest}>
      {children}
    </text>
  );
}

/** Multi-line label: lines split on \n, centred on y. */
export function Lines({ x, y, text, size = 14, anchor = 'middle', gap = 1.2, className = '', weight = 700 }) {
  const lines = String(text).split('\n');
  const top = y - ((lines.length - 1) * size * gap) / 2;
  return (
    <text x={x} textAnchor={anchor} fontSize={size} fontWeight={weight} className={`f-label ${className}`}>
      {lines.map((line, i) => <tspan key={i} x={x} y={top + i * size * gap + size * 0.35}>{line}</tspan>)}
    </text>
  );
}

/** A filled arrowhead at (x, y) pointing along (ux, uy), coloured like its line. */
function Head({ x, y, ux, uy, className, size = 11 }) {
  const fill = (className.match(/f-stroke-([a-z-]+)/) || [null, 'ink'])[1];
  const px = -uy;
  const py = ux;
  const bx = x - ux * size;
  const by = y - uy * size;
  return <path d={`M${x} ${y}L${bx + px * size * 0.55} ${by + py * size * 0.55}L${bx - px * size * 0.55} ${by - py * size * 0.55}Z`} className={`f-fill-${fill}`} />;
}

/** Straight arrow from (x1,y1) to (x2,y2), stopping short at both ends. */
export function Arrow({ x1, y1, x2, y2, gap = 0, className = '', dashed = false, both = false, width = 3 }) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const sx = x1 + ux * gap;
  const sy = y1 + uy * gap;
  const ex = x2 - ux * gap;
  const ey = y2 - uy * gap;
  const size = 8 + width * 1.2;
  return (
    <g>
      <line x1={both ? sx + ux * size * 0.8 : sx} y1={both ? sy + uy * size * 0.8 : sy} x2={ex - ux * size * 0.8} y2={ey - uy * size * 0.8}
        className={`f-arrow ${className}`} strokeWidth={width} strokeDasharray={dashed ? '6 5' : undefined} />
      <Head x={ex} y={ey} ux={ux} uy={uy} className={className} size={size} />
      {both && <Head x={sx} y={sy} ux={-ux} uy={-uy} className={className} size={size} />}
    </g>
  );
}

/** Curved arrow: a path ending in a Q (quadratic) segment; the head follows its last direction. */
export function Curve({ d, className = '', dashed = false, width = 3 }) {
  const nums = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
  const [cx, cy, ex, ey] = nums.slice(-4);
  const len = Math.hypot(ex - cx, ey - cy) || 1;
  const ux = (ex - cx) / len;
  const uy = (ey - cy) / len;
  const size = 8 + width * 1.2;
  return (
    <g>
      <path d={d} className={`f-arrow ${className}`} strokeWidth={width} fill="none" strokeDasharray={dashed ? '6 5' : undefined} />
      <Head x={ex + ux * 2} y={ey + uy * 2} ux={ux} uy={uy} className={className} size={size} />
    </g>
  );
}

/** A rounded box with a centred label. */
export function Box({ x, y, w, h, label, fill = 'paper', size = 14, r = 12, className = '', sub }) {
  // Stack the label and the sub-text as one block, centred in the box.
  const labelH = String(label).split('\n').length * size * 1.2;
  const subH = sub ? String(sub).split('\n').length * (size - 3) * 1.2 : 0;
  const top = y + h / 2 - (labelH + (sub ? 4 + subH : 0)) / 2;
  return (
    <g className={className}>
      <rect x={x} y={y} width={w} height={h} rx={r} className={`f-box f-fill-${fill}`} />
      <Lines x={x + w / 2} y={top + labelH / 2} text={label} size={size} />
      {sub && <Lines x={x + w / 2} y={top + labelH + 4 + subH / 2} text={sub} size={size - 3} weight={600} className="f-soft" />}
    </g>
  );
}

/** A filled circle node with a label under or inside. */
export function Dot({ cx, cy, r = 8, fill = 'orange' }) {
  return <circle cx={cx} cy={cy} r={r} className={`f-fill-${fill}`} />;
}

// ---------- icons: small pictograms drawn around (0,0), about 40px wide ----------

const icon = {
  sun: () => (<g><circle r="13" className="f-fill-amber" />{[...Array(8)].map((_, i) => <line key={i} x1="0" y1="-18" x2="0" y2="-23" transform={`rotate(${i * 45})`} className="f-stroke-amber" strokeWidth="3" strokeLinecap="round" />)}</g>),
  cloud: () => (<path d="M-20 8a9 9 0 0 1 2-17a12 12 0 0 1 22-3a10 10 0 0 1 16 10a8 8 0 0 1-2 10z" className="f-fill-cloud" />),
  rain: () => (<g><path d="M-20 0a9 9 0 0 1 2-17a12 12 0 0 1 22-3a10 10 0 0 1 16 10a8 8 0 0 1-2 10z" className="f-fill-cloud" />{[-12, 0, 12].map((x) => <path key={x} d={`M${x} 6l-3 9`} className="f-stroke-blue" strokeWidth="3" strokeLinecap="round" />)}</g>),
  drop: () => (<path d="M0-16C6-6 11 0 11 6a11 11 0 0 1-22 0c0-6 5-12 11-22z" className="f-fill-blue" />),
  wave: () => (<path d="M-22 0q5.5-8 11 0t11 0t11 0t11 0v10h-44z" className="f-fill-blue" />),
  leaf: () => (<g><path d="M-14 12C-16-8 0-16 16-14C14 4 2 14-14 12z" className="f-fill-green" /><path d="M-12 10L10-10" className="f-stroke-paper" strokeWidth="2" /></g>),
  plant: () => (<g><path d="M0 16V-4" className="f-stroke-green" strokeWidth="3" /><path d="M0-2C-12-4-16-14-14-18C-4-18 0-10 0-2zM0 4C10 2 16-6 14-12C4-12 0-4 0 4z" className="f-fill-green" /><rect x="-12" y="14" width="24" height="6" rx="2" className="f-fill-soil" /></g>),
  tree: () => (<g><rect x="-4" y="2" width="8" height="18" className="f-fill-soil" /><circle cy="-8" r="16" className="f-fill-green" /></g>),
  egg: () => (<g>{[-8, 0, 8].map((x, i) => <ellipse key={i} cx={x} cy={i === 1 ? -4 : 4} rx="5" ry="7" className="f-fill-paper f-outline" />)}</g>),
  larva: () => (<g>{[-12, -4, 4, 12].map((x) => <circle key={x} cx={x} cy={Math.abs(x) / 3} r="6" className="f-fill-amber f-outline" />)}<circle cx="16" cy="2" r="1.6" className="f-fill-ink" /></g>),
  pupa: () => (<g><ellipse rx="9" ry="15" className="f-fill-soil f-outline" />{[-6, 0, 6].map((y) => <path key={y} d={`M-8 ${y}q8 3 16 0`} className="f-stroke-paper" strokeWidth="1.5" fill="none" />)}</g>),
  fly: () => (<g><ellipse cx="-6" cy="-8" rx="9" ry="5" transform="rotate(-25 -6 -8)" className="f-fill-wing" /><ellipse cx="6" cy="-8" rx="9" ry="5" transform="rotate(25 6 -8)" className="f-fill-wing" /><ellipse rx="7" ry="11" className="f-fill-ink" /><circle cy="-12" r="6" className="f-fill-red" /></g>),
  mosquito: () => (<g><path d="M-16 10L-6 0M16 10L6 0M-14 14L-4 4M14 14L4 4" className="f-stroke-ink" strokeWidth="1.5" /><ellipse cx="-8" cy="-6" rx="10" ry="4" transform="rotate(-20 -8 -6)" className="f-fill-wing" /><ellipse cx="8" cy="-6" rx="10" ry="4" transform="rotate(20 8 -6)" className="f-fill-wing" /><ellipse rx="4" ry="12" className="f-fill-ink" /><path d="M0-12v-10" className="f-stroke-ink" strokeWidth="1.5" /></g>),
  grasshopper: () => (<g><ellipse rx="18" ry="6" className="f-fill-green" /><circle cx="18" cy="-3" r="5" className="f-fill-green" /><path d="M-4 0l-10-12l-4 16M4 4l2 10" className="f-stroke-green" strokeWidth="3" fill="none" /></g>),
  nymph: () => (<g><ellipse rx="11" ry="4.5" className="f-fill-green" /><circle cx="11" cy="-2" r="4" className="f-fill-green" /><path d="M-2 0l-7-8l-3 10" className="f-stroke-green" strokeWidth="2.5" fill="none" /></g>),
  butterfly: () => (<g><path d="M0 0C-8-18-24-14-20-2C-24 8-10 14 0 0zM0 0C8-18 24-14 20-2C24 8 10 14 0 0z" className="f-fill-orange" /><ellipse rx="2.5" ry="12" className="f-fill-ink" /></g>),
  frog: () => (<g><ellipse cy="4" rx="18" ry="11" className="f-fill-green" /><circle cx="-8" cy="-8" r="6" className="f-fill-green" /><circle cx="8" cy="-8" r="6" className="f-fill-green" /><circle cx="-8" cy="-9" r="2.5" className="f-fill-ink" /><circle cx="8" cy="-9" r="2.5" className="f-fill-ink" /></g>),
  tadpole: () => (<g><circle r="7" className="f-fill-ink" /><path d="M6 0q8-6 16 0q-8 6-16 0" className="f-fill-ink" /></g>),
  person: () => (<g><circle cy="-12" r="7" className="f-fill-amber" /><path d="M-11 18v-12a11 11 0 0 1 22 0v12z" className="f-fill-blue" /></g>),
  cow: () => (<g><rect x="-18" y="-8" width="32" height="16" rx="7" className="f-fill-paper f-outline" /><circle cx="-6" cy="-2" r="4" className="f-fill-ink" /><rect x="12" y="-14" width="12" height="12" rx="4" className="f-fill-paper f-outline" /><path d="M-14 8v8M-4 8v8M4 8v8M10 8v8" className="f-stroke-ink" strokeWidth="2.5" /></g>),
  grass: () => (<path d="M-16 10l4-18l3 18l4-22l3 22l4-16l3 16l4-14l3 14z" className="f-fill-green" />),
  rabbit: () => (<g><ellipse cy="6" rx="14" ry="9" className="f-fill-grey" /><circle cx="12" cy="-2" r="7" className="f-fill-grey" /><ellipse cx="10" cy="-16" rx="3" ry="9" className="f-fill-grey" /><ellipse cx="16" cy="-15" rx="3" ry="9" className="f-fill-grey" /></g>),
  snake: () => (<path d="M-20 8q8-14 16 0t16 0t10-6" className="f-stroke-green" strokeWidth="6" fill="none" strokeLinecap="round" />),
  hawk: () => (<g><path d="M-22-2q11-12 22 2q11-14 22-2q-12 2-22 10q-10-8-22-10z" className="f-fill-soil" /><circle cy="0" r="5" className="f-fill-soil" /></g>),
  lion: () => (<g><circle r="15" className="f-fill-orange" /><circle r="10" className="f-fill-amber" /><circle cx="-3.5" cy="-2" r="1.6" className="f-fill-ink" /><circle cx="3.5" cy="-2" r="1.6" className="f-fill-ink" /></g>),
  bacteria: () => (<g><rect x="-14" y="-6" width="28" height="12" rx="6" className="f-fill-green" /><path d="M14 0q6 4 10-2" className="f-stroke-green" strokeWidth="2" fill="none" /></g>),
  factory: () => (<g><path d="M-20 16V0l10 6V0l10 6V-14h8v30z" className="f-fill-grey" /><circle cx="-2" cy="-22" r="5" className="f-fill-cloud" /></g>),
  car: () => (<g><rect x="-20" y="-4" width="40" height="12" rx="4" className="f-fill-red" /><path d="M-12-4l4-8h16l4 8" className="f-fill-red" /><circle cx="-10" cy="10" r="4" className="f-fill-ink" /><circle cx="10" cy="10" r="4" className="f-fill-ink" /></g>),
  fire: () => (<path d="M0-18C10-6 12 2 10 8a10 10 0 0 1-20 0c0-6 4-8 4-14c4 4 6 4 6-12z" className="f-fill-orange" />),
  ice: () => (<rect x="-12" y="-12" width="24" height="24" rx="4" className="f-fill-sky f-outline" />),
  steam: () => (<g>{[-8, 0, 8].map((x) => <path key={x} d={`M${x} 12q-6-8 0-14t0-14`} className="f-stroke-grey" strokeWidth="3" fill="none" strokeLinecap="round" />)}</g>),
  battery: () => (<g><rect x="-16" y="-9" width="30" height="18" rx="3" className="f-fill-navy" /><rect x="14" y="-4" width="4" height="8" className="f-fill-navy" /><text x="-1" y="5" textAnchor="middle" fontSize="12" fontWeight="800" className="f-on-dark">+ −</text></g>),
  bulb: () => (<g><circle cy="-4" r="11" className="f-fill-amber" /><rect x="-6" y="6" width="12" height="8" rx="2" className="f-fill-grey" /></g>),
  computer: () => (<g><rect x="-18" y="-14" width="36" height="24" rx="3" className="f-fill-navy" /><rect x="-14" y="-10" width="28" height="16" className="f-fill-sky" /><path d="M-8 16h16M0 10v6" className="f-stroke-navy" strokeWidth="3" /></g>),
  phone: () => (<g><rect x="-10" y="-17" width="20" height="34" rx="4" className="f-fill-navy" /><rect x="-7" y="-12" width="14" height="22" className="f-fill-sky" /></g>),
  book: () => (<g><path d="M0-10q-10-6-20-2v22q10-4 20 2q10-6 20-2v-22q-10-4-20 2z" className="f-fill-blue" /><path d="M0-10v22" className="f-stroke-paper" strokeWidth="2" /></g>),
  scroll: () => (<g><rect x="-14" y="-16" width="28" height="32" rx="3" className="f-fill-paper f-outline" />{[-8, -2, 4, 10].map((y) => <path key={y} d={`M-8 ${y}h16`} className="f-stroke-grey" strokeWidth="2" />)}</g>),
  flag: () => (<g><path d="M-14-16v34" className="f-stroke-ink" strokeWidth="3" /><rect x="-14" y="-16" width="28" height="6" className="f-fill-red" /><rect x="-14" y="-10" width="28" height="6" className="f-fill-amber" /><rect x="-14" y="-4" width="28" height="6" className="f-fill-green" /><path d="M0-9l1.5 3h3l-2.5 2l1 3l-3-2l-3 2l1-3l-2.5-2h3z" className="f-fill-ink" /></g>),
  money: () => (<g><rect x="-18" y="-10" width="36" height="20" rx="3" className="f-fill-green" /><circle r="6" className="f-fill-paper" /><text y="4" textAnchor="middle" fontSize="10" fontWeight="800" className="f-label">₵</text></g>),
  stomach: () => (<path d="M-6-16c0 10 18 2 18 16c0 12-20 16-26 4c-3-6 4-8 6-14z" className="f-fill-red" />),
  heart: () => (<path d="M0 14C-20 0-16-16-6-14C-2-13 0-8 0-8C0-8 2-13 6-14C16-16 20 0 0 14z" className="f-fill-red" />),
  lungs: () => (<g><path d="M-3-14v10M3-14v10" className="f-stroke-ink" strokeWidth="2.5" /><path d="M-4-4C-16-6-18 10-14 14C-8 18-4 12-4-4zM4-4C16-6 18 10 14 14C8 18 4 12 4-4z" className="f-fill-red" /></g>),
  rock: () => (<path d="M-18 10l4-14l10-6l12 4l8 10l-4 8z" className="f-fill-grey" />),
  seed: () => (<g><ellipse rx="8" ry="11" className="f-fill-soil" /><path d="M0-6v10" className="f-stroke-paper" strokeWidth="2" /></g>),
  question: () => (<g><circle r="16" className="f-fill-amber" /><text y="7" textAnchor="middle" fontSize="20" fontWeight="800" className="f-label">?</text></g>),
  gear: () => (<g>{[...Array(8)].map((_, i) => <rect key={i} x="-3" y="-18" width="6" height="8" transform={`rotate(${i * 45})`} className="f-fill-grey" />)}<circle r="12" className="f-fill-grey" /><circle r="5" className="f-fill-paper" /></g>),
  bin: () => (<g><rect x="-12" y="-8" width="24" height="24" rx="3" className="f-fill-green" /><rect x="-15" y="-13" width="30" height="5" rx="2" className="f-fill-green" /></g>),
  brain: () => (<path d="M-14 8c-8-4-6-16 2-16c0-6 10-8 12-2c4-6 14-2 12 4c8 2 6 14-2 14c-2 6-12 6-14 0c-4 4-10 2-10 0z" className="f-fill-purple" />),
  pen: () => (<g transform="rotate(-35)"><rect x="-4" y="-18" width="8" height="28" rx="2" className="f-fill-blue" /><path d="M-4 10l4 8l4-8z" className="f-fill-ink" /></g>),
  speech: () => (<path d="M-18-14h36v22h-24l-8 8v-8h-4z" className="f-fill-paper f-outline" />),
  music: () => (<g><path d="M-6 10V-14l16-4v24" className="f-stroke-ink" strokeWidth="3" fill="none" /><ellipse cx="-10" cy="10" rx="6" ry="4.5" className="f-fill-ink" /><ellipse cx="6" cy="6" rx="6" ry="4.5" className="f-fill-ink" /></g>),
  house: () => (<g><path d="M-18 0L0-16L18 0z" className="f-fill-red" /><rect x="-14" y="0" width="28" height="18" className="f-fill-amber" /><rect x="-4" y="6" width="8" height="12" className="f-fill-soil" /></g>),
  scale: () => (<g><path d="M0-14v28M-18-8h36" className="f-stroke-ink" strokeWidth="3" /><path d="M-24 2h12l-6-10zM12 2h12l-6-10z" className="f-fill-amber" /></g>),
};
export const ICONS = Object.keys(icon);

/** A named icon at (x, y), scaled. Unknown names draw a question mark. */
export function Icon({ name, x = 0, y = 0, s = 1 }) {
  const draw = icon[name] || icon.question;
  return <g transform={`translate(${x} ${y}) scale(${s})`} aria-hidden="true">{draw()}</g>;
}

/** Evenly spaced points around a circle (first at the top, clockwise). */
export function ring(n, cx, cy, rx, ry = rx) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), a };
  });
}
