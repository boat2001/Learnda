// General-purpose figure families, reused across subjects with different words:
// cycles, step-by-step processes, chains, comparisons, timelines, Venn
// diagrams, trees (who belongs under what) and hubs (one idea, many parts).
import { Arrow, Box, Curve, Fig, Icon, Label, Lines, ring, tone } from './kit';

/** Stages that loop back to the start: life cycles, the water cycle, the design process. */
export function Cycle({ title, stages, centre }) {
  const n = stages.length;
  const pts = ring(n, 320, 200, 210, 140);
  return (
    <Fig h={400} title={title}>
      {centre && <Lines x={320} y={200} text={centre} size={17} weight={800} className="f-soft" />}
      {pts.map((p, i) => {
        const q = pts[(i + 1) % n];
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const bend = { x: mid.x + (mid.x - 320) * 0.25, y: mid.y + (mid.y - 200) * 0.25 };
        const from = { x: p.x + (q.x - p.x) * 0.3, y: p.y + (q.y - p.y) * 0.3 };
        const to = { x: p.x + (q.x - p.x) * 0.7, y: p.y + (q.y - p.y) * 0.7 };
        return <Curve key={`a${i}`} d={`M${from.x} ${from.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}`} className="f-stroke-soft" />;
      })}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y - 10} r="34" className={`f-fill-tint f-ring-${tone(i)}`} />
          <Icon name={stages[i].icon} x={p.x} y={p.y - 10} s={1.05} />
          <Lines x={p.x} y={p.y + 40} text={stages[i].label} size={14} />
        </g>
      ))}
    </Fig>
  );
}

/** Steps in order, left to right, wrapping onto a second row when long. */
export function Flow({ title, steps, icons = true }) {
  const perRow = steps.length > 4 ? Math.ceil(steps.length / 2) : steps.length;
  const rows = Math.ceil(steps.length / perRow);
  const w = 640;
  const cell = w / perRow;
  const h = rows * 150 + 20;
  const at = (i) => {
    const row = Math.floor(i / perRow);
    const col = row % 2 === 0 ? i % perRow : perRow - 1 - (i % perRow);
    return { x: cell * col + cell / 2, y: 20 + row * 150 + 60, row };
  };
  return (
    <Fig h={h} title={title}>
      {steps.slice(1).map((_, k) => {
        const a = at(k);
        const b = at(k + 1);
        return a.row === b.row
          ? <Arrow key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} gap={Math.min(58, cell / 2 - 4)} className="f-stroke-soft" />
          : <Arrow key={k} x1={a.x} y1={a.y + 48} x2={b.x} y2={b.y - 48} className="f-stroke-soft" />;
      })}
      {steps.map((step, i) => {
        const p = at(i);
        const bw = Math.min(cell - 26, 150);
        return (
          <g key={i}>
            <rect x={p.x - bw / 2} y={p.y - 44} width={bw} height={92} rx="16" className={`f-box f-fill-tint f-ring-${tone(i)}`} />
            <circle cx={p.x - bw / 2 + 4} cy={p.y - 44} r="13" className={`f-fill-${tone(i)}`} />
            <Label x={p.x - bw / 2 + 4} y={p.y - 39} size={13} className="f-on-dark">{i + 1}</Label>
            {icons && step.icon && <Icon name={step.icon} x={p.x} y={p.y - 14} s={0.85} />}
            <Lines x={p.x} y={icons && step.icon ? p.y + 24 : p.y} text={step.label} size={13} />
          </g>
        );
      })}
    </Fig>
  );
}

/** Who eats whom: arrows point the way the energy goes. */
export function Chain({ title, links, note = 'Arrows show where the energy goes' }) {
  const cell = 640 / links.length;
  return (
    <Fig h={230} title={title}>
      {links.slice(1).map((_, i) => <Arrow key={i} x1={cell * i + cell / 2} y1={100} x2={cell * (i + 1) + cell / 2} y2={100} gap={40} className="f-stroke-green" />)}
      {links.map((link, i) => (
        <g key={i}>
          <circle cx={cell * i + cell / 2} cy={100} r="38" className={`f-fill-tint f-ring-${tone(i + 2)}`} />
          <Icon name={link.icon} x={cell * i + cell / 2} y={100} s={1.15} />
          <Lines x={cell * i + cell / 2} y={162} text={link.label} size={14} />
          {link.role && <Label x={cell * i + cell / 2} y={196} size={12} weight={700} className="f-soft">{link.role}</Label>}
        </g>
      ))}
      <Label x={320} y={24} size={13} weight={700} className="f-soft">{note}</Label>
    </Fig>
  );
}

/** Two or three things side by side, with their key features. */
export function Compare({ title, columns, vs = true }) {
  const n = columns.length;
  const cw = 640 / n;
  const rows = Math.max(...columns.map((c) => c.points.length));
  const h = 150 + rows * 46;
  return (
    <Fig h={h} title={title}>
      {columns.map((col, i) => {
        const x = i * cw;
        return (
          <g key={i}>
            <rect x={x + 10} y={10} width={cw - 20} height={h - 20} rx="18" className={`f-box f-fill-tint f-ring-${col.tone || tone(i)}`} />
            {col.icon && <Icon name={col.icon} x={x + cw / 2} y={52} s={1.1} />}
            <Lines x={x + cw / 2} y={col.icon ? 100 : 50} text={col.label} size={17} weight={800} />
            {col.points.map((pt, j) => (
              <g key={j}>
                <circle cx={x + 30} cy={140 + j * 46} r="5" className={`f-fill-${col.tone || tone(i)}`} />
                <Lines x={x + 44} y={140 + j * 46} text={pt} size={13} anchor="start" weight={700} />
              </g>
            ))}
          </g>
        );
      })}
      {vs && n === 2 && (
        <g>
          <circle cx={320} cy={56} r="18" className="f-fill-navy" />
          <Label x={320} y={61} size={13} className="f-on-dark">vs</Label>
        </g>
      )}
    </Fig>
  );
}

/** Events in order along a line, labels alternating above and below. */
export function Timeline({ title, events }) {
  const n = events.length;
  const x = (i) => 80 + (i * 480) / Math.max(1, n - 1);
  return (
    <Fig h={300} title={title}>
      <line x1="30" y1="150" x2="610" y2="150" className="f-stroke-ink" strokeWidth="5" strokeLinecap="round" />
      {events.map((ev, i) => {
        const up = i % 2 === 0;
        return (
          <g key={i}>
            <line x1={x(i)} y1={150} x2={x(i)} y2={up ? 108 : 192} className="f-stroke-soft" strokeWidth="2" />
            <circle cx={x(i)} cy={150} r="10" className={`f-fill-${tone(i)}`} />
            <Label x={x(i)} y={up ? 96 : 216} size={16}>{ev.when}</Label>
            <Lines x={x(i)} y={up ? 60 : 250} text={ev.label} size={12} />
          </g>
        );
      })}
    </Fig>
  );
}

/** Two or three overlapping sets. */
export function Venn({ title, sets, both = [], left = [], right = [] }) {
  return (
    <Fig h={330} title={title}>
      <circle cx="240" cy="175" r="135" className="f-fill-blue f-see-through" />
      <circle cx="400" cy="175" r="135" className="f-fill-orange f-see-through" />
      <Label x={170} y={30} size={16}>{sets[0]}</Label>
      <Label x={470} y={30} size={16}>{sets[1]}</Label>
      <Lines x={175} y={175} text={left.join('\n')} size={14} />
      <Lines x={320} y={175} text={both.join('\n')} size={14} weight={800} />
      <Lines x={465} y={175} text={right.join('\n')} size={14} />
    </Fig>
  );
}

/** A tree: one thing at the top, its kinds or parts below (and below again). */
export function Tree({ title, root, branches }) {
  const n = branches.length;
  const cw = 640 / n;
  const deepest = Math.max(0, ...branches.map((b) => (b.leaves || []).length));
  const h = 220 + deepest * 40;
  return (
    <Fig h={h} title={title}>
      {branches.map((_, i) => <path key={i} d={`M320 66V88H${cw * i + cw / 2}V112`} className="f-stroke-soft" strokeWidth="3" fill="none" />)}
      <Box x={320 - 120} y={14} w={240} h={52} label={root} fill="navy-solid" size={16} className="f-box-dark" />
      {branches.map((b, i) => {
        const cx = cw * i + cw / 2;
        const bw = Math.min(cw - 16, 170);
        return (
          <g key={i}>
            <Box x={cx - bw / 2} y={112} w={bw} h={58} label={b.label} fill="tint" className={`f-ring-${tone(i)}`} size={14} />
            {(b.leaves || []).map((leaf, j) => (
              <g key={j}>
                <circle cx={cx - bw / 2 + 14} cy={196 + j * 40} r="5" className={`f-fill-${tone(i)}`} />
                <Lines x={cx - bw / 2 + 26} y={196 + j * 40} text={leaf} size={13} anchor="start" />
              </g>
            ))}
          </g>
        );
      })}
    </Fig>
  );
}

/** One big idea in the middle with its parts around it. */
export function Hub({ title, centre, centreIcon, spokes }) {
  const pts = ring(spokes.length, 320, 190, 225, 135);
  return (
    <Fig h={380} title={title}>
      {pts.map((p, i) => <line key={i} x1={320} y1={190} x2={p.x} y2={p.y} className="f-stroke-soft" strokeWidth="3" strokeDasharray="2 6" strokeLinecap="round" />)}
      <circle cx="320" cy="190" r="62" className="f-fill-navy-solid" />
      {centreIcon && <Icon name={centreIcon} x={320} y={170} s={0.9} />}
      <Lines x={320} y={centreIcon ? 208 : 190} text={centre} size={15} className="f-on-dark" />
      {pts.map((p, i) => (
        <g key={i}>
          <rect x={p.x - 80} y={p.y - 30} width="160" height="60" rx="14" className={`f-box f-fill-tint f-ring-${tone(i)}`} />
          {spokes[i].icon && <Icon name={spokes[i].icon} x={p.x - 58} y={p.y} s={0.6} />}
          <Lines x={spokes[i].icon ? p.x + 12 : p.x} y={p.y} text={spokes[i].label} size={13} />
        </g>
      ))}
    </Fig>
  );
}
