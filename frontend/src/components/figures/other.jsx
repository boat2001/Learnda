// Figures for computing, English and other languages, the arts and technical drawing.
import { Arrow, Box, Fig, Icon, Label, Lines, tone } from './kit';

// ---------- computing ----------

/** Input, processing, output and storage. */
export function IPO({ title }) {
  const parts = [['Input', 'keyboard, mouse,\nmicrophone, scanner', 120], ['Process', 'the CPU follows\ninstructions', 320], ['Output', 'screen, printer,\nspeakers', 520]];
  return (
    <Fig h={300} title={title}>
      {parts.map(([name, note, x], i) => (
        <g key={name}>
          <Box x={x - 85} y={40} w={170} h={110} label={name} sub={note} fill="tint" className={`f-ring-${tone(i)}`} size={18} />
          {i < 2 && <Arrow x1={x + 85} y1={95} x2={x + 115} y2={95} className="f-stroke-ink" width={4} />}
        </g>
      ))}
      <Box x={235} y={210} w={170} h={70} label="Storage" sub="hard disk, flash drive" fill="tint" className="f-ring-purple" size={16} />
      <Arrow x1={300} y1={152} x2={300} y2={208} className="f-stroke-ink" />
      <Arrow x1={340} y1={208} x2={340} y2={152} className="f-stroke-ink" />
    </Fig>
  );
}

/** Network layouts: star, bus and ring. */
export function Network({ title, kinds = ['star', 'bus', 'ring'] }) {
  const cw = 640 / kinds.length;
  return (
    <Fig h={260} title={title}>
      {kinds.map((k, i) => {
        const cx = cw * i + cw / 2;
        const pcs = Array.from({ length: 5 }, (_, j) => ({ x: cx + 70 * Math.cos(-Math.PI / 2 + (j * 2 * Math.PI) / 5), y: 120 + 70 * Math.sin(-Math.PI / 2 + (j * 2 * Math.PI) / 5) }));
        return (
          <g key={k}>
            {k === 'star' && pcs.map((p, j) => <line key={j} x1={cx} y1={120} x2={p.x} y2={p.y} className="f-stroke-blue" strokeWidth="3" />)}
            {k === 'ring' && <polygon points={pcs.map((p) => `${p.x},${p.y}`).join(' ')} className="f-stroke-blue" strokeWidth="3" fill="none" />}
            {k === 'bus' && <line x1={cx - 90} y1={150} x2={cx + 90} y2={150} className="f-stroke-blue" strokeWidth="5" />}
            {k === 'bus' ? [-80, -40, 0, 40, 80].map((dx, j) => (
              <g key={j}><line x1={cx + dx} y1={150} x2={cx + dx} y2={j % 2 ? 180 : 112} className="f-stroke-blue" strokeWidth="3" /><Icon name="computer" x={cx + dx} y={j % 2 ? 196 : 96} s={0.6} /></g>
            )) : pcs.map((p, j) => <Icon key={j} name="computer" x={p.x} y={p.y} s={0.62} />)}
            {k === 'star' && <rect x={cx - 18} y={108} width="36" height="24" rx="4" className="f-fill-orange" />}
            <Label x={cx} y={240} size={16}>{`${k[0].toUpperCase()}${k.slice(1)}`}</Label>
          </g>
        );
      })}
    </Fig>
  );
}

/** A flowchart with a decision (selection) and a loop back (iteration). */
export function Flowchart({ title, steps = ['Start', 'Read the mark', 'Is mark ≥ 50?', 'Print "Pass"', 'Print "Try again"', 'Stop'] }) {
  return (
    <Fig h={420} title={title}>
      <rect x="250" y="10" width="140" height="44" rx="22" className="f-fill-green" />
      <Label x={320} y={37} size={15} className="f-on-dark">{steps[0]}</Label>
      <Arrow x1={320} y1={54} x2={320} y2={84} className="f-stroke-ink" />
      <path d="M260 86H400L380 130H240Z" className="f-fill-tint f-ring-blue" strokeWidth="3" />
      <Label x={320} y={113} size={14}>{steps[1]}</Label>
      <Arrow x1={320} y1={130} x2={320} y2={158} className="f-stroke-ink" />
      <path d="M320 160L410 210L320 260L230 210Z" className="f-fill-tint f-ring-orange" strokeWidth="3" />
      <Label x={320} y={215} size={13}>{steps[2]}</Label>
      <Arrow x1={230} y1={210} x2={150} y2={290} className="f-stroke-ink" />
      <Arrow x1={410} y1={210} x2={490} y2={290} className="f-stroke-ink" />
      <Label x={170} y={240} size={13} className="f-text-green">Yes</Label>
      <Label x={470} y={240} size={13} className="f-text-red">No</Label>
      <rect x="80" y="292" width="140" height="44" rx="6" className="f-fill-tint f-ring-green" strokeWidth="3" />
      <Label x={150} y={319} size={13}>{steps[3]}</Label>
      <rect x="420" y="292" width="140" height="44" rx="6" className="f-fill-tint f-ring-red" strokeWidth="3" />
      <Label x={490} y={319} size={13}>{steps[4]}</Label>
      <path d="M150 336V376H310M490 336V376H330" className="f-stroke-ink" strokeWidth="3" fill="none" />
      <rect x="250" y="368" width="140" height="44" rx="22" className="f-fill-red" />
      <Label x={320} y={395} size={15} className="f-on-dark">{steps[5]}</Label>
      <Lines x={560} y={60} text={'Oval: start/stop\nParallelogram: input\nRectangle: process\nDiamond: decision'} size={12} gap={1.5} className="f-soft" />
    </Fig>
  );
}

/** Binary place values: each column doubles. */
export function Binary({ title, value = 13 }) {
  const bits = value.toString(2).padStart(8, '0').split('');
  return (
    <Fig h={230} title={title}>
      {bits.map((b, i) => {
        const place = 2 ** (7 - i);
        const x = 40 + i * 70;
        return (
          <g key={i}>
            <Label x={x + 30} y={40} size={14} className="f-soft">{place}</Label>
            <rect x={x} y={56} width="60" height="60" rx="10" className={b === '1' ? 'f-fill-orange' : 'f-fill-tint f-ring-grey'} />
            <Label x={x + 30} y={98} size={30} className={b === '1' ? 'f-on-dark' : ''}>{b}</Label>
          </g>
        );
      })}
      <Label x={320} y={160} size={18}>{bits.map((b, i) => (b === '1' ? 2 ** (7 - i) : null)).filter(Boolean).join(' + ')} = {value}</Label>
      <Label x={320} y={196} size={14} weight={700} className="f-soft">{`${value} in base ten is ${value.toString(2)} in binary`}</Label>
    </Fig>
  );
}

/** A neural network: inputs, hidden layer, output. */
export function NeuralNet({ title }) {
  const layers = [[3, 'Inputs'], [4, 'Hidden layer'], [2, 'Outputs']];
  const pos = layers.map(([n], l) => Array.from({ length: n }, (_, i) => ({ x: 120 + l * 200, y: 150 + (i - (n - 1) / 2) * 60 })));
  return (
    <Fig h={300} title={title}>
      {pos.slice(1).map((layer, l) => layer.map((b, j) => pos[l].map((a, i) => <line key={`${l}${i}${j}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="f-stroke-soft" strokeWidth="1.5" />)))}
      {pos.map((layer, l) => layer.map((p, i) => <circle key={`${l}${i}`} cx={p.x} cy={p.y} r="20" className={`f-fill-${tone(l)}`} />))}
      {layers.map(([, name], l) => <Label key={name} x={120 + l * 200} y={282} size={14}>{name}</Label>)}
      <Label x={320} y={24} size={13} weight={700} className="f-soft">Each line has a weight; training adjusts the weights</Label>
    </Fig>
  );
}

/** A spreadsheet grid with a formula. */
export function Spreadsheet({ title }) {
  const cols = ['A', 'B', 'C', 'D'];
  const data = [['Item', 'Price', 'Qty', 'Total'], ['Pens', '2', '5', '=B2*C2'], ['Books', '8', '3', '=B3*C3']];
  return (
    <Fig h={240} title={title}>
      <rect x="40" y="16" width="560" height="34" rx="6" className="f-fill-tint f-ring-grey" />
      <Label x={60} y={39} anchor="start" size={14} className="f-text-blue">fx</Label>
      <Label x={100} y={39} anchor="start" size={14}>=B2*C2</Label>
      {cols.map((c, i) => <Label key={c} x={130 + i * 120} y={76} size={13} className="f-soft">{c}</Label>)}
      {data.map((row, r) => (
        <g key={r}>
          <Label x={56} y={110 + r * 40} size={13} className="f-soft">{r + 1}</Label>
          {row.map((cell, c) => {
            const active = r === 1 && c === 3;
            return (
              <g key={c}>
                <rect x={70 + c * 120} y={86 + r * 40} width="120" height="40" className={active ? 'f-fill-tint f-ring-green' : 'f-cellbox f-fill-paper'} strokeWidth={active ? 3 : 1} />
                <Label x={130 + c * 120} y={111 + r * 40} size={13} weight={r === 0 ? 800 : 600}>{cell.startsWith('=') ? (r === 1 ? '10' : '24') : cell}</Label>
              </g>
            );
          })}
        </g>
      ))}
      <Label x={320} y={226} size={13} weight={700} className="f-soft">Cell D2 holds a formula: it multiplies B2 by C2</Label>
    </Fig>
  );
}

// ---------- English and other languages ----------

/** A sentence split into coloured parts with their names. */
export function SentenceParts({ title, parts, span }) {
  const widths = parts.map((p) => Math.max(70, p.text.length * 10 + 30));
  const total = widths.reduce((a, b) => a + b, 0) + (parts.length - 1) * 10;
  const lefts = widths.map((_, i) => (640 - total) / 2 + widths.slice(0, i).reduce((a, b) => a + b + 10, 0));
  return (
    <Fig h={span ? 240 : 190} title={title}>
      {parts.map((p, i) => {
        const w = widths[i];
        const left = lefts[i];
        return (
          <g key={i}>
            <rect x={left} y={50} width={w} height={54} rx="12" className={`f-fill-${p.tone || tone(i)}`} />
            <Label x={left + w / 2} y={84} size={17} className="f-on-dark">{p.text}</Label>
            <path d={`M${left + 8} 116q${w / 2 - 8} 14 ${w - 16} 0`} className={`f-stroke-${p.tone || tone(i)}`} strokeWidth="3" fill="none" />
            <Label x={left + w / 2} y={150} size={14}>{p.role}</Label>
          </g>
        );
      })}
      {span && (() => {
        const x1 = lefts[span.from] + 4;
        const x2 = lefts[span.to] + widths[span.to] - 4;
        return (
          <g>
            <path d={`M${x1} 172v12H${x2}v-12`} className={`f-stroke-${span.tone || 'ink'}`} strokeWidth="3" fill="none" />
            <Label x={(x1 + x2) / 2} y={210} size={15} className={span.tone ? `f-text-${span.tone}` : ''}>{span.label}</Label>
          </g>
        );
      })()}
    </Fig>
  );
}

/** Word building: prefix + root + suffix. */
export function WordParts({ title, prefix = 'un', root = 'help', suffix = 'ful', meaning = 'not giving help' }) {
  const parts = [[prefix, 'prefix', 'blue'], [root, 'root word', 'orange'], [suffix, 'suffix', 'green']].filter(([t]) => t);
  return (
    <Fig h={210} title={title}>
      {parts.map(([t, role, c], i) => {
        const x = 320 + (i - (parts.length - 1) / 2) * 170;
        return (
          <g key={role}>
            <rect x={x - 70} y={40} width="140" height="60" rx="12" className={`f-fill-${c}`} />
            <Label x={x} y={80} size={24} className="f-on-dark">{t}</Label>
            <Label x={x} y={126} size={14}>{role}</Label>
            {i < parts.length - 1 && <Label x={x + 85} y={80} size={24}>+</Label>}
          </g>
        );
      })}
      <Label x={320} y={172} size={20}>{`${prefix}${root}${suffix}`}</Label>
      <Label x={320} y={198} size={13} weight={700} className="f-soft">{meaning}</Label>
    </Fig>
  );
}

/** Active to passive voice: the object moves to the front. */
export function Voice({ title, active = ['Ama', 'wrote', 'the letter'], passive = ['The letter', 'was written', 'by Ama'] }) {
  const row = (words, y, roles) => words.map((w, i) => (
    <g key={i}>
      <rect x={60 + i * 180} y={y} width="160" height="48" rx="12" className={`f-fill-${roles[i]}`} />
      <Label x={140 + i * 180} y={y + 30} size={16} className="f-on-dark">{w}</Label>
    </g>
  ));
  return (
    <Fig h={250} title={title}>
      <Label x={30} y={60} anchor="start" size={13} className="f-soft">Active</Label>
      {row(active, 70, ['blue', 'orange', 'green'])}
      <Arrow x1={140} y1={122} x2={480} y2={168} className="f-stroke-blue" dashed />
      <Arrow x1={500} y1={122} x2={160} y2={168} className="f-stroke-green" dashed />
      <Label x={30} y={164} anchor="start" size={13} className="f-soft">Passive</Label>
      {row(passive, 172, ['green', 'orange', 'blue'])}
    </Fig>
  );
}

/** Direct speech in a bubble, reported speech underneath. */
export function Speech({ title, direct = 'I am tired.', reported = 'Kofi said that he was tired.', speaker = 'Kofi' }) {
  return (
    <Fig h={250} title={title}>
      <Icon name="person" x={80} y={120} s={1.8} />
      <Label x={80} y={180} size={14}>{speaker}</Label>
      <path d="M140 40H600V120H200L160 150V120H140Z" className="f-fill-paper f-outline" strokeWidth="3" />
      <Label x={370} y={88} size={20}>{`"${direct}"`}</Label>
      <Label x={370} y={30} size={12} className="f-soft">Direct speech: the exact words, in quotation marks</Label>
      <rect x="140" y="170" width="460" height="56" rx="12" className="f-fill-tint f-ring-blue" />
      <Label x={370} y={204} size={17}>{reported}</Label>
      <Label x={370} y={246} size={12} className="f-soft">Reported speech: no quotation marks; the tense moves back</Label>
    </Fig>
  );
}

/** A paragraph as a burger: topic sentence, details, concluding sentence. */
export function Paragraph({ title, layers = ['Topic sentence: the main idea', 'Detail or example', 'Detail or example', 'Detail or example', 'Concluding sentence'] }) {
  const n = layers.length;
  return (
    <Fig h={60 + n * 54} title={title}>
      {layers.map((l, i) => {
        const bun = i === 0 || i === n - 1;
        return (
          <g key={i}>
            <rect x={bun ? 120 : 140} y={20 + i * 54} width={bun ? 400 : 360} height="46" rx={bun ? 23 : 8} className={bun ? 'f-fill-amber' : `f-fill-${['green', 'red', 'soil'][(i - 1) % 3]}`} />
            <Label x={320} y={49 + i * 54} size={15} className={bun ? 'f-no-halo' : 'f-on-dark'}>{l}</Label>
          </g>
        );
      })}
    </Fig>
  );
}

/** A letter's layout: where each part goes (formal or informal). */
export function LetterLayout({ title, formal = true }) {
  const blocks = formal
    ? [["Writer's address", 400, 30, 200, 60], ['Date', 400, 96, 200, 26], ["Recipient's address", 40, 134, 220, 60], ['Salutation: Dear Sir/Madam,', 40, 204, 280, 26], ['Heading', 220, 238, 200, 26], ['Body: paragraphs', 40, 272, 560, 70], ['Yours faithfully,\nname and signature', 400, 352, 200, 52]]
    : [["Writer's address", 400, 30, 200, 60], ['Date', 400, 96, 200, 26], ['Dear Kwame,', 40, 134, 200, 26], ['Body: friendly paragraphs', 40, 170, 560, 110], ['Your loving friend,\nname', 360, 292, 240, 52]];
  return (
    <Fig h={formal ? 420 : 360} title={title}>
      <rect x="20" y="14" width="600" height={formal ? 400 : 340} rx="8" className="f-fill-paper f-outline" strokeWidth="2" />
      {blocks.map(([label, x, y, w, h], i) => (
        <g key={label}>
          <rect x={x} y={y} width={w} height={h} rx="6" className={`f-fill-tint f-ring-${tone(i)}`} />
          <Lines x={x + w / 2} y={y + h / 2} text={label} size={13} />
        </g>
      ))}
    </Fig>
  );
}

/** Phonics: sounds in boxes that blend into a word. */
export function SoundBoxes({ title, sounds = ['c', 'a', 't'], word }) {
  const w = 90;
  const x0 = 320 - (sounds.length * (w + 10)) / 2;
  return (
    <Fig h={220} title={title}>
      {sounds.map((s, i) => (
        <g key={i}>
          <rect x={x0 + i * (w + 10)} y={30} width={w} height={80} rx="14" className={`f-fill-tint f-ring-${tone(i)}`} strokeWidth="3" />
          <Label x={x0 + i * (w + 10) + w / 2} y={84} size={36}>{s}</Label>
          <circle cx={x0 + i * (w + 10) + w / 2} cy={130} r="7" className={`f-fill-${tone(i)}`} />
        </g>
      ))}
      <Arrow x1={x0 + w / 2} y1={150} x2={x0 + (sounds.length - 1) * (w + 10) + w / 2} y2={150} className="f-stroke-ink" />
      <Label x={320} y={196} size={30} className="f-text-orange">{word || sounds.join('')}</Label>
    </Fig>
  );
}

/** Word classes: a sentence with each word tagged. */
export function WordClasses({ title, words = [['The', 'determiner'], ['clever', 'adjective'], ['girl', 'noun'], ['ran', 'verb'], ['quickly', 'adverb'], ['home', 'noun']] }) {
  return <SentenceParts title={title} parts={words.map(([text, role], i) => ({ text, role, tone: tone(i) }))} />;
}

// ---------- arts, music and technical drawing ----------

/** The colour wheel: primary, secondary and complementary colours. */
export function ColourWheel({ title }) {
  const colours = [['Red', '#e53935'], ['Orange', '#fb8c00'], ['Yellow', '#fdd835'], ['Green', '#43a047'], ['Blue', '#1e88e5'], ['Purple', '#8e24aa']];
  return (
    <Fig h={320} title={title}>
      {colours.map(([name, c], i) => {
        const a1 = (i / 6) * 2 * Math.PI - Math.PI / 2 - Math.PI / 6;
        const a2 = a1 + Math.PI / 3;
        const am = (a1 + a2) / 2;
        return (
          <g key={name}>
            <path d={`M220 160L${220 + 130 * Math.cos(a1)} ${160 + 130 * Math.sin(a1)}A130 130 0 0 1 ${220 + 130 * Math.cos(a2)} ${160 + 130 * Math.sin(a2)}Z`} fill={c} />
            <Label x={220 + 150 * Math.cos(am)} y={160 + 150 * Math.sin(am) + 5} size={13}>{name}</Label>
          </g>
        );
      })}
      <circle cx="220" cy="160" r="40" className="f-fill-paper" />
      <Lines x={500} y={110} text={'Primary: red,\nyellow, blue'} size={14} />
      <Lines x={500} y={180} text={'Secondary: mix two\nprimaries'} size={14} />
      <Lines x={500} y={250} text={'Complementary:\nopposite each other'} size={14} />
    </Fig>
  );
}

/** Note values: one whole note = 2 halves = 4 crotchets = 8 quavers. */
export function NoteValues({ title }) {
  const rows = [[1, 'Semibreve', '4 beats'], [2, 'Minim', '2 beats'], [4, 'Crotchet', '1 beat'], [8, 'Quaver', '½ beat']];
  return (
    <Fig h={300} title={title}>
      {rows.map(([n, name, beats], r) => {
        const y = 40 + r * 66;
        const w = 440 / n;
        return (
          <g key={name}>
            <Label x={20} y={y + 6} anchor="start" size={14}>{name}</Label>
            <Label x={20} y={y + 24} anchor="start" size={12} weight={700} className="f-soft">{beats}</Label>
            {Array.from({ length: n }, (_, i) => {
              const cx = 170 + w * i + w / 2;
              return (
                <g key={i}>
                  <ellipse cx={cx} cy={y + 10} rx="10" ry="7.5" transform={`rotate(-20 ${cx} ${y + 10})`} className={n <= 2 ? 'f-ring-ink f-fill-paper' : 'f-fill-ink'} strokeWidth="3" />
                  {n > 1 && <line x1={cx + 9} y1={y + 8} x2={cx + 9} y2={y - 26} className="f-stroke-ink" strokeWidth="2.5" />}
                  {n === 8 && <path d={`M${cx + 9} ${y - 26}q10 8 8 20`} className="f-stroke-ink" strokeWidth="2.5" fill="none" />}
                </g>
              );
            })}
          </g>
        );
      })}
    </Fig>
  );
}

/** Orthographic projection: front, side and top views of a block. */
export function Orthographic({ title }) {
  return (
    <Fig h={300} title={title}>
      <g transform="translate(70 60)">
        <path d="M0 60L60 30L160 30L100 60Z" className="f-fill-sky" />
        <path d="M100 60L160 30V130L100 160Z" className="f-fill-grey" />
        <path d="M0 60H100V160H0Z" className="f-fill-amber" />
        <path d="M0 60H40V100H0Z" className="f-fill-paper f-outline" />
        <Label x={50} y={190} size={14}>The object</Label>
      </g>
      <g transform="translate(330 150)">
        <rect width="100" height="100" className="f-fill-amber f-outline" /><rect width="40" height="40" className="f-fill-paper f-outline" />
        <Label x={50} y={124} size={13}>Front view</Label>
      </g>
      <g transform="translate(470 150)">
        <rect width="60" height="100" className="f-fill-grey f-outline" />
        <Label x={30} y={124} size={13}>Side view</Label>
      </g>
      <g transform="translate(330 20)">
        <rect width="100" height="60" className="f-fill-sky f-outline" />
        <Label x={50} y={84} size={13}>Top (plan)</Label>
      </g>
    </Fig>
  );
}

/** A population pyramid: age groups by number of people. */
export function PopulationPyramid({ title, shape = 'young' }) {
  const groups = ['0–14', '15–29', '30–44', '45–59', '60–74', '75+'];
  const sizes = shape === 'young' ? [100, 80, 58, 38, 20, 8] : [52, 60, 64, 62, 50, 30];
  return (
    <Fig h={300} title={title}>
      {groups.map((g, i) => {
        const y = 230 - i * 36;
        const w = sizes[i] * 1.8;
        return (
          <g key={g}>
            <rect x={320 - 24 - w} y={y} width={w} height="30" className="f-fill-blue" />
            <rect x={320 + 24} y={y} width={w} height="30" className="f-fill-orange" />
            <Label x={320} y={y + 20} size={11}>{g}</Label>
          </g>
        );
      })}
      <Label x={180} y={24} size={15} className="f-text-blue">Males</Label>
      <Label x={460} y={24} size={15} className="f-text-orange">Females</Label>
      <Label x={320} y={290} size={13} weight={700} className="f-soft">{shape === 'young' ? 'Wide base: many children, a growing population' : 'Narrow base: fewer births, an ageing population'}</Label>
    </Fig>
  );
}

/** A simple map with a key, a scale and a north arrow. */
export function MapKey({ title }) {
  return (
    <Fig h={300} title={title}>
      <rect x="20" y="20" width="420" height="260" rx="8" className="f-fill-green f-see-through" />
      <path d="M20 200Q140 160 220 210T440 180" className="f-stroke-blue" strokeWidth="12" fill="none" />
      <path d="M60 40L400 260" className="f-stroke-grey" strokeWidth="8" />
      <Icon name="house" x={120} y={100} />
      <Icon name="house" x={160} y={90} />
      <Icon name="tree" x={330} y={80} />
      <Icon name="tree" x={370} y={100} />
      <path d="M400 60l12 30h-24z" className="f-fill-red" />
      <Label x={400} y={50} size={14}>N</Label>
      <line x1="40" y1="260" x2="160" y2="260" className="f-stroke-ink" strokeWidth="4" />
      <Label x={100} y={252} size={12}>0 — 1 km</Label>
      <rect x="460" y="20" width="160" height="200" rx="8" className="f-fill-paper f-outline" />
      <Label x={540} y={46} size={15}>Key</Label>
      {[['house', 'Houses'], ['tree', 'Forest']].map(([ic, l], i) => <g key={l}><Icon name={ic} x={488} y={80 + i * 40} s={0.6} /><Label x={510} y={85 + i * 40} anchor="start" size={13}>{l}</Label></g>)}
      <line x1="474" y1="160" x2="500" y2="160" className="f-stroke-blue" strokeWidth="8" /><Label x={510} y={165} anchor="start" size={13}>River</Label>
      <line x1="474" y1="196" x2="500" y2="196" className="f-stroke-grey" strokeWidth="6" /><Label x={510} y={201} anchor="start" size={13}>Road</Label>
    </Fig>
  );
}
