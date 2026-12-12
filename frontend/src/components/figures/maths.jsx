// Mathematics figures. Each takes numbers, so one drawing serves every class:
// a number line for B1 counting and for JHS integers, fraction bars for halves
// and for equivalent fractions, and so on.
import { Arrow, Curve, Fig, Label, Lines, tone } from './kit';

/** A number line with optional jumps (for adding, subtracting, integers). */
export function NumberLine({ title, from = 0, to = 10, step = 1, jumps = [], marks = [], note }) {
  const n = Math.round((to - from) / step);
  const x = (v) => 40 + ((v - from) / (to - from)) * 560;
  return (
    <Fig h={220} title={title}>
      <Arrow x1={20} y1={150} x2={620} y2={150} both className="f-stroke-ink" width={3} />
      {Array.from({ length: n + 1 }, (_, i) => from + i * step).map((v) => (
        <g key={v}>
          <line x1={x(v)} y1={140} x2={x(v)} y2={160} className={v === 0 ? 'f-stroke-ink' : 'f-stroke-soft'} strokeWidth={v === 0 ? 4 : 2} />
          {(n <= 20 || v % (step * 5) === 0) && <Label x={x(v)} y={185} size={14} className={v < 0 ? 'f-text-red' : ''}>{v}</Label>}
        </g>
      ))}
      {jumps.map((j, i) => {
        const a = x(j.from);
        const b = x(j.to);
        const lift = 40 + Math.min(50, Math.abs(b - a) / 5);
        return (
          <g key={i}>
            <Curve d={`M${a} 138Q${(a + b) / 2} ${138 - lift * 1.6} ${b} 138`} className={`f-stroke-${j.to >= j.from ? 'green' : 'red'}`} />
            <Label x={(a + b) / 2} y={138 - lift * 0.8 - 6} size={14} className={j.to >= j.from ? 'f-text-green' : 'f-text-red'}>{j.label || (j.to >= j.from ? `+${j.to - j.from}` : `−${j.from - j.to}`)}</Label>
          </g>
        );
      })}
      {marks.map((m, i) => <circle key={i} cx={x(m)} cy={150} r="9" className="f-fill-orange" />)}
      {note && <Label x={320} y={30} size={14} weight={700} className="f-soft">{note}</Label>}
    </Fig>
  );
}

/** Fraction bars, one per row: [{ n: 1, d: 2 }, { n: 2, d: 4 }]. Equal widths show equivalence. */
export function FractionBars({ title, rows, note }) {
  const h = 40 + rows.length * 70 + (note ? 30 : 0);
  return (
    <Fig h={h} title={title}>
      {rows.map((r, i) => {
        const y = 24 + i * 70;
        const w = 420 / r.d;
        return (
          <g key={i}>
            {Array.from({ length: r.d }, (_, k) => (
              <rect key={k} x={40 + k * w} y={y} width={w} height={46} className={k < r.n ? `f-cellbox f-fill-${tone(i)}` : 'f-cell-empty'} />
            ))}
            <rect x={40} y={y} width={420} height={46} className="f-stroke-ink" fill="none" strokeWidth="2.5" />
            <Label x={500} y={y + 22} size={22}>{r.n}</Label>
            <line x1={485} y1={y + 28} x2={515} y2={y + 28} className="f-stroke-ink" strokeWidth="2.5" />
            <Label x={500} y={y + 48} size={22}>{r.d}</Label>
            {r.label && <Label x={538} y={y + 30} size={13} anchor="start" className="f-soft">{r.label}</Label>}
          </g>
        );
      })}
      {note && <Label x={250} y={h - 14} size={14} weight={700} className="f-soft">{note}</Label>}
    </Fig>
  );
}

/** A place-value chart with a number's digits in their columns. */
export function PlaceValue({ title, number, places }) {
  const names = places || ['Millions', 'Hundred thousands', 'Ten thousands', 'Thousands', 'Hundreds', 'Tens', 'Ones'];
  const digits = String(number).replace(/\D/g, '').padStart(names.length, ' ').slice(-names.length).split('');
  const cw = 600 / names.length;
  return (
    <Fig h={220} title={title}>
      {names.map((name, i) => {
        const x = 20 + i * cw;
        return (
          <g key={name}>
            <rect x={x + 3} y={20} width={cw - 6} height={70} rx="10" className={`f-fill-${tone(names.length - 1 - i)}`} />
            <Lines x={x + cw / 2} y={55} text={name.replace(' ', '\n')} size={names.length > 6 ? 12 : 14} className="f-on-dark" />
            <rect x={x + 3} y={98} width={cw - 6} height={80} rx="10" className="f-box f-fill-paper" />
            <Label x={x + cw / 2} y={152} size={40}>{digits[i].trim()}</Label>
          </g>
        );
      })}
      <Label x={320} y={208} size={15} weight={700} className="f-soft">{Number(String(number).replace(/\D/g, '')).toLocaleString('en-GB')}</Label>
    </Fig>
  );
}

/** Rows × columns of dots: multiplication as equal rows. */
export function ArrayDots({ title, rows, cols, note }) {
  const size = Math.min(44, 520 / cols, 230 / rows);
  const w = cols * size;
  const x0 = (640 - w) / 2;
  return (
    <Fig h={rows * size + 90} title={title}>
      {Array.from({ length: rows }, (_, r) => (
        <g key={r}>
          <rect x={x0 - 6} y={20 + r * size + 2} width={w + 12} height={size - 4} rx={size / 2} className={`f-fill-tint f-ring-${tone(r)}`} />
          {Array.from({ length: cols }, (_, c) => <circle key={c} cx={x0 + c * size + size / 2} cy={20 + r * size + size / 2} r={size * 0.3} className={`f-fill-${tone(r)}`} />)}
        </g>
      ))}
      <Label x={320} y={rows * size + 56} size={22}>{note || `${rows} rows of ${cols} = ${rows} × ${cols} = ${rows * cols}`}</Label>
    </Fig>
  );
}

/** Sharing into equal groups: division. */
export function Sharing({ title, total, groups }) {
  const each = Math.floor(total / groups);
  const left = total - each * groups;
  const gw = 600 / groups;
  return (
    <Fig h={240} title={title}>
      {Array.from({ length: groups }, (_, g) => (
        <g key={g}>
          <ellipse cx={20 + gw * g + gw / 2} cy={110} rx={gw / 2 - 10} ry="70" className={`f-fill-tint f-ring-${tone(g)}`} />
          {Array.from({ length: each }, (_, k) => {
            const per = Math.ceil(Math.sqrt(each));
            return <circle key={k} cx={20 + gw * g + gw / 2 + ((k % per) - (per - 1) / 2) * 22} cy={110 + (Math.floor(k / per) - (Math.ceil(each / per) - 1) / 2) * 22} r="8" className={`f-fill-${tone(g)}`} />;
          })}
        </g>
      ))}
      <Label x={320} y={214} size={20}>{`${total} ÷ ${groups} = ${each}${left ? ` remainder ${left}` : ''}`}</Label>
    </Fig>
  );
}

/** A strip model for ratio and proportion: parts of a whole in a ratio. */
export function RatioBar({ title, parts, labels, unit }) {
  const total = parts.reduce((a, b) => a + b, 0);
  const pw = 520 / total;
  let x = 60;
  return (
    <Fig h={200} title={title}>
      {parts.map((p, i) => {
        const start = x;
        x += p * pw;
        return (
          <g key={i}>
            {Array.from({ length: p }, (_, k) => <rect key={k} x={start + k * pw} y={60} width={pw} height={56} className={`f-cellbox f-fill-${tone(i)}`} />)}
            <Label x={start + (p * pw) / 2} y={44} size={15}>{labels?.[i] || ''}</Label>
            <Label x={start + (p * pw) / 2} y={146} size={15} className="f-soft">{`${p} part${p > 1 ? 's' : ''}${unit ? ` × ${unit}` : ''}`}</Label>
          </g>
        );
      })}
      <Label x={320} y={186} size={18}>{parts.join(' : ')}</Label>
    </Fig>
  );
}

/** A 10 × 10 grid with some squares shaded: percent and hundredths. */
export function HundredGrid({ title, shaded, note }) {
  return (
    <Fig h={300} title={title}>
      {Array.from({ length: 100 }, (_, i) => (
        <rect key={i} x={170 + (i % 10) * 26} y={14 + Math.floor(i / 10) * 26} width="24" height="24" rx="3" className={i < shaded ? 'f-fill-orange' : 'f-fill-tint f-ring-grey'} />
      ))}
      <Label x={520} y={130} size={30}>{`${shaded}%`}</Label>
      <Label x={520} y={160} size={14} weight={700} className="f-soft">{`${shaded} out of 100`}</Label>
      {note && <Label x={320} y={292} size={14} weight={700} className="f-soft">{note}</Label>}
    </Fig>
  );
}

/** An angle drawn at its true size, with its name. */
export function AngleFig({ title, angles }) {
  const cw = 640 / angles.length;
  const kind = (d) => (d < 90 ? 'Acute' : d === 90 ? 'Right' : d < 180 ? 'Obtuse' : d === 180 ? 'Straight' : 'Reflex');
  return (
    <Fig h={250} title={title}>
      {angles.map((deg, i) => {
        const cx = cw * i + cw / 2 - 40;
        const cy = 170;
        const r = Math.min(110, cw - 60);
        const a = (-deg * Math.PI) / 180;
        const ex = cx + r * Math.cos(a);
        const ey = cy + r * Math.sin(a);
        const ar = 30;
        const large = deg > 180 ? 1 : 0;
        return (
          <g key={i}>
            <path d={`M${cx + ar} ${cy}A${ar} ${ar} 0 ${large} 0 ${cx + ar * Math.cos(a)} ${cy + ar * Math.sin(a)}`} className={`f-stroke-${tone(i)}`} strokeWidth="4" fill="none" />
            {deg === 90 && <path d={`M${cx + 18} ${cy}v-18h-18`} className="f-stroke-ink" strokeWidth="2" fill="none" />}
            <line x1={cx} y1={cy} x2={cx + r} y2={cy} className="f-stroke-ink" strokeWidth="4" strokeLinecap="round" />
            <line x1={cx} y1={cy} x2={ex} y2={ey} className="f-stroke-ink" strokeWidth="4" strokeLinecap="round" />
            <Label x={cw * i + cw / 2} y={215} size={16}>{kind(deg)}</Label>
            <Label x={cw * i + cw / 2} y={238} size={14} weight={700} className="f-soft">{`${deg}°`}</Label>
          </g>
        );
      })}
    </Fig>
  );
}

/** Two parallel lines cut by a transversal, with equal angles marked. */
export function ParallelLines({ title, angle = 60, pair = 'corresponding' }) {
  const t = (angle * Math.PI) / 180;
  const y1 = 110;
  const y2 = 230;
  const cx1 = 260 + (y1 - 170) / Math.tan(t) * -1;
  const cx2 = 260 + (y2 - 170) / Math.tan(t) * -1;
  const mark = (cx, cy, start, colour) => <path d={`M${cx + 26 * Math.cos(start)} ${cy - 26 * Math.sin(start)}A26 26 0 0 0 ${cx + 26 * Math.cos(start + t)} ${cy - 26 * Math.sin(start + t)}`} className={`f-stroke-${colour}`} strokeWidth="5" fill="none" />;
  const second = pair === 'alternate' ? Math.PI : 0;
  return (
    <Fig h={320} title={title}>
      <line x1="40" y1={y1} x2="600" y2={y1} className="f-stroke-blue" strokeWidth="4" />
      <line x1="40" y1={y2} x2="600" y2={y2} className="f-stroke-blue" strokeWidth="4" />
      <path d={`M560 ${y1}l-10-6v12zM560 ${y2}l-10-6v12z`} className="f-fill-blue" />
      <line x1={cx1 + 140 / Math.tan(t)} y1={y1 - 140 * 0.6} x2={cx2 - 140 / Math.tan(t)} y2={y2 + 140 * 0.6} className="f-stroke-ink" strokeWidth="4" />
      {mark(cx1, y1, 0, 'orange')}
      {mark(cx2, y2, second, 'orange')}
      <Label x={cx1 + 50} y={y1 - 30} size={16} className="f-text-orange">{`${angle}°`}</Label>
      <Label x={pair === 'alternate' ? cx2 - 54 : cx2 + 50} y={pair === 'alternate' ? y2 + 40 : y2 - 30} size={16} className="f-text-orange">{`${angle}°`}</Label>
      <Label x={320} y={300} size={15} weight={700} className="f-soft">{pair === 'alternate' ? 'Alternate angles are equal (a Z shape)' : 'Corresponding angles are equal (an F shape)'}</Label>
    </Fig>
  );
}

/** A right-angled triangle with sides named for Pythagoras or SOH-CAH-TOA. */
export function RightTriangle({ title, a = 3, b = 4, mode = 'pythagoras' }) {
  const c = Math.round(Math.hypot(a, b) * 100) / 100;
  const s = Math.min(320 / b, 220 / a);
  const x0 = 120;
  const y0 = 270;
  const X = x0 + b * s;
  const Y = y0 - a * s;
  return (
    <Fig h={320} title={title}>
      <path d={`M${x0} ${y0}H${X}L${x0} ${Y}Z`} className="f-fill-tint f-ring-blue" strokeWidth="4" />
      <path d={`M${x0 + 20} ${y0}v-20h-20`} className="f-stroke-ink" strokeWidth="2" fill="none" />
      {mode === 'pythagoras' ? (
        <>
          <Label x={x0 - 18} y={(y0 + Y) / 2} anchor="end" size={18} className="f-text-orange">{`a = ${a}`}</Label>
          <Label x={(x0 + X) / 2} y={y0 + 30} size={18} className="f-text-green">{`b = ${b}`}</Label>
          <Label x={(x0 + X) / 2 + 30} y={(y0 + Y) / 2 - 10} anchor="start" size={18} className="f-text-blue">{`c = ${c}`}</Label>
          <Label x={480} y={60} size={20}>a² + b² = c²</Label>
          <Label x={480} y={92} size={16} weight={700} className="f-soft">{`${a * a} + ${b * b} = ${a * a + b * b}`}</Label>
          <Label x={480} y={118} size={13} weight={700} className="f-soft">c is the hypotenuse, the longest side</Label>
        </>
      ) : (
        <>
          <path d={`M${X - 40} ${y0}A40 40 0 0 0 ${X - 40 * Math.cos(Math.atan(a / b))} ${y0 - 40 * Math.sin(Math.atan(a / b))}`} className="f-stroke-orange" strokeWidth="4" fill="none" />
          <Label x={X - 60} y={y0 - 12} size={18} className="f-text-orange">θ</Label>
          <Label x={x0 - 14} y={(y0 + Y) / 2} anchor="end" size={15} className="f-text-orange">Opposite</Label>
          <Label x={(x0 + X) / 2} y={y0 + 28} size={15} className="f-text-green">Adjacent</Label>
          <Label x={(x0 + X) / 2 + 24} y={(y0 + Y) / 2 - 12} anchor="start" size={15} className="f-text-blue">Hypotenuse</Label>
          <Lines x={520} y={70} text={'sin θ = O ÷ H\ncos θ = A ÷ H\ntan θ = O ÷ A'} size={16} gap={1.5} />
          <Label x={520} y={140} size={13} weight={700} className="f-soft">SOH  CAH  TOA</Label>
        </>
      )}
    </Fig>
  );
}

/** The parts of a circle. */
export function CircleParts({ title }) {
  return (
    <Fig h={300} title={title}>
      <circle cx="230" cy="150" r="120" className="f-fill-tint f-ring-blue" strokeWidth="4" />
      <line x1="110" y1="150" x2="350" y2="150" className="f-stroke-orange" strokeWidth="4" />
      <line x1="230" y1="150" x2={230 + 120 * Math.cos(-1)} y2={150 + 120 * Math.sin(-1)} className="f-stroke-green" strokeWidth="4" />
      <path d="M150 240L310 240" className="f-stroke-purple" strokeWidth="3" transform="translate(0 -30)" />
      <circle cx="230" cy="150" r="6" className="f-fill-ink" />
      <Label x={230} y={176} size={14} className="f-text-orange">Diameter</Label>
      <Label x={290} y={102} size={14} className="f-text-green">Radius</Label>
      <Label x={230} y={232} size={13} className="f-text-purple">Chord</Label>
      <Label x={230} y={18} size={14} className="f-text-blue">Circumference (all the way round)</Label>
      <Lines x={500} y={130} text={'d = 2 × r\nC = π × d\nArea = π × r²\nπ ≈ 3.14'} size={17} gap={1.6} />
    </Fig>
  );
}

/** A shape on a grid with its image after a reflection, translation, rotation or enlargement. */
export function GridTransform({ title, kind = 'reflection' }) {
  const g = 30;
  const shape = [[2, 2], [5, 2], [2, 6]];
  const image = {
    reflection: shape.map(([x, y]) => [20 - x, y]),
    translation: shape.map(([x, y]) => [x + 9, y + 2]),
    rotation: shape.map(([x, y]) => [10 + (6 - y), 2 + (x - 2)]),
    enlargement: shape.map(([x, y]) => [9 + (x - 2) * 2, 1 + (y - 2) * 1.6]),
  }[kind];
  const pts = (list) => list.map(([x, y]) => `${20 + x * g},${y * g}`).join(' ');
  return (
    <Fig h={300} title={title}>
      {Array.from({ length: 21 }, (_, i) => <line key={`v${i}`} x1={20 + i * g} y1={0} x2={20 + i * g} y2={270} className="f-grid" />)}
      {Array.from({ length: 10 }, (_, i) => <line key={`h${i}`} x1={20} y1={i * g} x2={620} y2={i * g} className="f-grid" />)}
      {kind === 'reflection' && <line x1={320} y1={0} x2={320} y2={270} className="f-stroke-red" strokeWidth="3" strokeDasharray="8 6" />}
      <polygon points={pts(shape)} className="f-fill-blue f-see-through f-ring-blue" strokeWidth="3" />
      <polygon points={pts(image)} className="f-fill-orange f-see-through f-ring-orange" strokeWidth="3" />
      {kind === 'translation' && <Arrow x1={20 + 2 * g} y1={2 * g} x2={20 + 11 * g} y2={4 * g} className="f-stroke-ink" dashed />}
      <Label x={20 + 3 * g} y={7.6 * g} size={14} className="f-text-blue">Object</Label>
      <Label x={kind === 'reflection' ? 20 + 17 * g : 20 + 14 * g} y={8.5 * g} size={14} className="f-text-orange">Image</Label>
      <Label x={320} y={292} size={14} weight={700} className="f-soft">{{
        reflection: 'Reflection: the image is the same distance from the mirror line, flipped',
        translation: 'Translation: every point slides the same way, the same distance',
        rotation: 'Rotation: the shape turns about a point; size and shape stay the same',
        enlargement: 'Enlargement: the shape grows by a scale factor; angles stay the same',
      }[kind]}</Label>
    </Fig>
  );
}

/** A compass rose, with an optional bearing measured clockwise from north. */
export function Compass({ title, bearing = null, eight = true }) {
  const points = eight ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] : ['N', 'E', 'S', 'W'];
  const step = 360 / points.length;
  const r = 120;
  const cx = bearing == null ? 320 : 240;
  const cy = 160;
  return (
    <Fig h={320} title={title}>
      <circle cx={cx} cy={cy} r={r} className="f-fill-tint f-ring-grey" strokeWidth="2" />
      {points.map((p, i) => {
        const a = ((i * step - 90) * Math.PI) / 180;
        const main = p.length === 1;
        return (
          <g key={p}>
            <line x1={cx} y1={cy} x2={cx + (main ? r : r * 0.7) * Math.cos(a)} y2={cy + (main ? r : r * 0.7) * Math.sin(a)} className={main ? 'f-stroke-ink' : 'f-stroke-soft'} strokeWidth={main ? 4 : 2} />
            <Label x={cx + (r + 22) * Math.cos(a)} y={cy + (r + 22) * Math.sin(a) + 5} size={main ? 18 : 13} className={p === 'N' ? 'f-text-red' : ''}>{p}</Label>
          </g>
        );
      })}
      {bearing != null && (() => {
        const a = ((bearing - 90) * Math.PI) / 180;
        const large = bearing > 180 ? 1 : 0;
        return (
          <g>
            <path d={`M${cx} ${cy - 50}A50 50 0 ${large} 1 ${cx + 50 * Math.cos(a)} ${cy + 50 * Math.sin(a)}`} className="f-stroke-orange" strokeWidth="4" fill="none" />
            <Arrow x1={cx} y1={cy} x2={cx + r * Math.cos(a)} y2={cy + r * Math.sin(a)} className="f-stroke-orange" width={4} />
            <Label x={500} y={130} size={26} className="f-text-orange">{String(bearing).padStart(3, '0')}°</Label>
            <Lines x={500} y={180} text={'Bearings start at North\nand turn clockwise.\nAlways use 3 figures.'} size={14} />
          </g>
        );
      })()}
    </Fig>
  );
}

/** A straight-line graph y = mx + c (and a second line for simultaneous equations). */
export function LineGraph({ title, lines = [{ m: 2, c: 1 }], range = 5 }) {
  const s = 300 / (range * 2);
  const X = (v) => 170 + (v + range) * s;
  const Y = (v) => 10 + (range - v) * s;
  const meet = lines.length === 2 && lines[0].m !== lines[1].m
    ? (() => { const x = (lines[1].c - lines[0].c) / (lines[0].m - lines[1].m); return { x, y: lines[0].m * x + lines[0].c }; })()
    : null;
  const name = (l) => `y = ${l.m === 1 ? '' : l.m === -1 ? '−' : l.m}x${l.c ? (l.c > 0 ? ` + ${l.c}` : ` − ${-l.c}`) : ''}`;
  return (
    <Fig h={320} title={title}>
      {Array.from({ length: range * 2 + 1 }, (_, i) => i - range).map((v) => (
        <g key={v}>
          <line x1={X(v)} y1={Y(range)} x2={X(v)} y2={Y(-range)} className="f-grid" />
          <line x1={X(-range)} y1={Y(v)} x2={X(range)} y2={Y(v)} className="f-grid" />
        </g>
      ))}
      <line x1={X(-range)} y1={Y(0)} x2={X(range)} y2={Y(0)} className="f-stroke-ink" strokeWidth="2.5" />
      <line x1={X(0)} y1={Y(-range)} x2={X(0)} y2={Y(range)} className="f-stroke-ink" strokeWidth="2.5" />
      <Label x={X(range) + 12} y={Y(0) + 5} size={14}>x</Label>
      <Label x={X(0)} y={Y(range) - 0} size={14} dy="-2">y</Label>
      <clipPath id="lg-clip"><rect x={X(-range)} y={Y(range)} width={range * 2 * s} height={range * 2 * s} /></clipPath>
      {lines.map((l, i) => (
        <line key={i} clipPath="url(#lg-clip)" x1={X(-range)} y1={Y(l.m * -range + l.c)} x2={X(range)} y2={Y(l.m * range + l.c)} className={`f-stroke-${tone(i === 0 ? 0 : 1)}`} strokeWidth="4" />
      ))}
      {lines.length === 1 && (
        <g>
          <path d={`M${X(0)} ${Y(lines[0].c)}h${s}v${-lines[0].m * s}`} className="f-stroke-green" strokeWidth="3" fill="none" strokeDasharray="5 4" />
          <Label x={X(0) + s / 2} y={Y(lines[0].c) + 18} size={12} className="f-text-green">1 across</Label>
          <Label x={X(1) + 8} y={Y(lines[0].c + lines[0].m / 2)} anchor="start" size={12} className="f-text-green">{`${lines[0].m} up`}</Label>
        </g>
      )}
      {meet && Math.abs(meet.x) <= range && Math.abs(meet.y) <= range && <circle cx={X(meet.x)} cy={Y(meet.y)} r="8" className="f-fill-red" />}
      <Lines x={78} y={70} text={lines.map(name).join('\n')} size={15} gap={1.6} />
      <Lines x={78} y={200} text={lines.length === 1 ? `gradient m = ${lines[0].m}\ncuts y-axis at ${lines[0].c}` : meet ? `They meet at\n(${+meet.x.toFixed(2)}, ${+meet.y.toFixed(2)})` : 'Parallel lines\nnever meet'} size={13} gap={1.4} className="f-soft" />
    </Fig>
  );
}

/** A simple bar chart: [{ label, value }]. Also pictograph-like when icons are given. */
export function BarChart({ title, data, unit = '', note }) {
  const max = Math.max(...data.map((d) => d.value));
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((n) => n * 4 >= max) || Math.ceil(max / 4);
  const top = step * 4;
  const bw = 480 / data.length;
  const Y = (v) => 250 - (v / top) * 200;
  return (
    <Fig h={300} title={title}>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line x1={90} y1={Y(step * k)} x2={590} y2={Y(step * k)} className="f-grid" />
          <Label x={80} y={Y(step * k) + 5} anchor="end" size={12} weight={700} className="f-soft">{step * k}</Label>
        </g>
      ))}
      {data.map((d, i) => (
        <g key={d.label}>
          <rect x={100 + i * bw + bw * 0.15} y={Y(d.value)} width={bw * 0.7} height={250 - Y(d.value)} rx="6" className={`f-fill-${tone(i)}`} />
          <Label x={100 + i * bw + bw / 2} y={Y(d.value) - 8} size={14}>{`${d.value}${unit}`}</Label>
          <Label x={100 + i * bw + bw / 2} y={272} size={13}>{d.label}</Label>
        </g>
      ))}
      {note && <Label x={340} y={296} size={12} weight={700} className="f-soft">{note}</Label>}
    </Fig>
  );
}

/** Probability: a spinner, or a tree for two events. */
export function Probability({ title, kind = 'spinner', sectors = ['Red', 'Blue', 'Red', 'Green'], first = ['H', 'T'], second = ['H', 'T'] }) {
  if (kind === 'tree') {
    const leaves = first.flatMap((a) => second.map((b) => `${a}${b}`));
    return (
      <Fig h={340} title={title}>
        {first.map((a, i) => {
          const y1 = 80 + i * 160;
          return (
            <g key={a}>
              <line x1={70} y1={160} x2={230} y2={y1} className="f-stroke-soft" strokeWidth="3" />
              <circle cx={250} cy={y1} r="22" className={`f-fill-${tone(i)}`} />
              <Label x={250} y={y1 + 6} size={16} className="f-on-dark">{a}</Label>
              <Label x={140} y={(160 + y1) / 2 + (y1 < 160 ? -14 : 26)} size={13} className="f-soft">{`1/${first.length}`}</Label>
              {second.map((b, j) => {
                const y2 = y1 - 50 + j * (100 / Math.max(1, second.length - 1));
                return (
                  <g key={b}>
                    <line x1={272} y1={y1} x2={430} y2={y2} className="f-stroke-soft" strokeWidth="3" />
                    <circle cx={450} cy={y2} r="20" className={`f-fill-${tone(j + 2)}`} />
                    <Label x={450} y={y2 + 5} size={15} className="f-on-dark">{b}</Label>
                    <Label x={540} y={y2 + 5} size={15}>{`${a}${b}`}</Label>
                  </g>
                );
              })}
            </g>
          );
        })}
        <Label x={320} y={334} size={13} weight={700} className="f-soft">{`${leaves.length} equally likely outcomes: P(each) = 1/${leaves.length}`}</Label>
      </Fig>
    );
  }
  const n = sectors.length;
  const colour = { Red: 'red', Blue: 'blue', Green: 'green', Yellow: 'amber', Orange: 'orange' };
  return (
    <Fig h={300} title={title}>
      {sectors.map((s, i) => {
        const a1 = (i / n) * 2 * Math.PI - Math.PI / 2;
        const a2 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
        return <path key={i} d={`M220 150L${220 + 120 * Math.cos(a1)} ${150 + 120 * Math.sin(a1)}A120 120 0 0 1 ${220 + 120 * Math.cos(a2)} ${150 + 120 * Math.sin(a2)}Z`} className={`f-fill-${colour[s] || tone(i)} f-cellbox`} />;
      })}
      <path d="M220 150L220 50" className="f-stroke-ink" strokeWidth="5" strokeLinecap="round" />
      <circle cx="220" cy="150" r="9" className="f-fill-ink" />
      {[...new Set(sectors)].map((s, i) => (
        <Label key={s} x={470} y={100 + i * 34} size={17}>{`P(${s}) = ${sectors.filter((x) => x === s).length}/${n}`}</Label>
      ))}
    </Fig>
  );
}

/** A rectangle on squared paper: area counts squares, perimeter walks the edge. */
export function AreaPerimeter({ title, w = 5, h = 3 }) {
  const s = Math.min(48, 400 / w, 200 / h);
  const x0 = (640 - w * s) / 2 - 60;
  return (
    <Fig h={h * s + 90} title={title}>
      {Array.from({ length: w * h }, (_, i) => <rect key={i} x={x0 + (i % w) * s} y={30 + Math.floor(i / w) * s} width={s} height={s} className="f-cellbox f-fill-tint f-ring-blue" />)}
      <rect x={x0} y={30} width={w * s} height={h * s} className="f-ring-orange" fill="none" strokeWidth="5" />
      <Label x={x0 + (w * s) / 2} y={22} size={15} className="f-text-orange">{`${w} units`}</Label>
      <Label x={x0 - 12} y={30 + (h * s) / 2} anchor="end" size={15} className="f-text-orange">{`${h} units`}</Label>
      <Lines x={x0 + w * s + 120} y={30 + (h * s) / 2} text={`Area = ${w} × ${h}\n= ${w * h} squares\n\nPerimeter = ${w} + ${h} + ${w} + ${h}\n= ${2 * (w + h)} units`} size={15} />
    </Fig>
  );
}

/** A clock face showing a time. */
export function Clock({ title, h = 3, m = 0 }) {
  const ma = ((m / 60) * 360 - 90) * (Math.PI / 180);
  const ha = ((((h % 12) + m / 60) / 12) * 360 - 90) * (Math.PI / 180);
  return (
    <Fig h={300} title={title}>
      <circle cx="220" cy="150" r="125" className="f-fill-paper f-ring-navy" strokeWidth="8" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = ((i / 60) * 360 - 90) * (Math.PI / 180);
        const big = i % 5 === 0;
        return <line key={i} x1={220 + (big ? 100 : 108) * Math.cos(a)} y1={150 + (big ? 100 : 108) * Math.sin(a)} x2={220 + 116 * Math.cos(a)} y2={150 + 116 * Math.sin(a)} className="f-stroke-ink" strokeWidth={big ? 3 : 1} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (((i + 1) / 12) * 360 - 90) * (Math.PI / 180);
        return <Label key={i} x={220 + 82 * Math.cos(a)} y={150 + 82 * Math.sin(a) + 6} size={18}>{i + 1}</Label>;
      })}
      <line x1="220" y1="150" x2={220 + 55 * Math.cos(ha)} y2={150 + 55 * Math.sin(ha)} className="f-stroke-orange" strokeWidth="9" strokeLinecap="round" />
      <line x1="220" y1="150" x2={220 + 92 * Math.cos(ma)} y2={150 + 92 * Math.sin(ma)} className="f-stroke-blue" strokeWidth="5" strokeLinecap="round" />
      <circle cx="220" cy="150" r="7" className="f-fill-ink" />
      <Label x={490} y={130} size={40}>{`${h}:${String(m).padStart(2, '0')}`}</Label>
      <Lines x={490} y={190} text={'Short hand: hours\nLong hand: minutes'} size={14} className="f-soft" />
    </Fig>
  );
}

/** Repeated multiplication: 2³ = 2 × 2 × 2. */
export function Powers({ title, base = 2, exp = 3 }) {
  return (
    <Fig h={200} title={title}>
      <Label x={110} y={95} size={56}>{base}<tspan fontSize="30" dy="-26">{exp}</tspan></Label>
      <Label x={110} y={140} size={13} weight={700} className="f-soft">base and index</Label>
      <Label x={215} y={92} size={36}>=</Label>
      <Label x={420} y={92} size={34}>{Array(exp).fill(base).join(' × ')}</Label>
      <Label x={420} y={140} size={20} className="f-text-orange">{`= ${base ** exp}`}</Label>
      <Label x={420} y={176} size={13} weight={700} className="f-soft">{`${base} multiplied by itself ${exp} times`}</Label>
    </Fig>
  );
}
