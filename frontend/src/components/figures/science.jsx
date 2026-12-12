// Science figures: the things that are hard to picture from words alone.
import { Arrow, Curve, Fig, Icon, Label, Lines, tone } from './kit';

/** Particles in a solid, a liquid and a gas, with the changes between them. */
export function StatesOfMatter({ title, changes = true }) {
  const seeded = (n) => { let s = n; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  const r = seeded(7);
  const solid = Array.from({ length: 16 }, (_, i) => ({ x: 22 + (i % 4) * 26, y: 22 + Math.floor(i / 4) * 26 }));
  const liquid = Array.from({ length: 14 }, (_, i) => ({ x: 18 + (i % 5) * 24 + r() * 8, y: 46 + Math.floor(i / 5) * 24 + r() * 6 }));
  const gas = Array.from({ length: 7 }, () => ({ x: 14 + r() * 100, y: 14 + r() * 100 }));
  const boxes = [
    { name: 'Solid', note: 'packed tight,\nonly vibrate', dots: solid, x: 40 },
    { name: 'Liquid', note: 'close, but slide\npast each other', dots: liquid, x: 255 },
    { name: 'Gas', note: 'far apart,\nmove fast everywhere', dots: gas, x: 470 },
  ];
  return (
    <Fig h={changes ? 320 : 250} title={title}>
      {boxes.map((b, i) => (
        <g key={b.name}>
          <rect x={b.x} y={40} width="130" height="130" rx="10" className="f-box f-fill-paper" />
          {b.dots.map((d, k) => <circle key={k} cx={b.x + d.x} cy={40 + d.y} r="10" className={`f-fill-${i === 2 ? 'orange' : 'blue'}`} />)}
          {i === 1 && <rect x={b.x} y={74} width="130" height="96" rx="10" className="f-fill-blue f-see-through" />}
          <Label x={b.x + 65} y={28} size={17}>{b.name}</Label>
          <Lines x={b.x + 65} y={205} text={b.note} size={13} className="f-soft" />
        </g>
      ))}
      {changes && (
        <g>
          <Curve d="M175 78Q212 52 250 78" className="f-stroke-red" />
          <Curve d="M250 140Q212 166 175 140" className="f-stroke-blue" />
          <Curve d="M390 78Q427 52 465 78" className="f-stroke-red" />
          <Curve d="M465 140Q427 166 390 140" className="f-stroke-blue" />
          <Label x={212} y={58} size={12} className="f-text-red">melting</Label>
          <Label x={212} y={174} size={12} className="f-text-blue">freezing</Label>
          <Label x={427} y={58} size={12} className="f-text-red">evaporating</Label>
          <Label x={427} y={174} size={12} className="f-text-blue">condensing</Label>
          <Label x={320} y={300} size={13} weight={700} className="f-soft">Heating (red) speeds particles up; cooling (blue) slows them down</Label>
        </g>
      )}
    </Fig>
  );
}

/** Why we have day and night: the earth spins, so one side faces the sun. */
export function DayNight({ title, seasons = false }) {
  if (seasons) {
    return (
      <Fig h={340} title={title}>
        <ellipse cx="320" cy="180" rx="250" ry="105" className="f-stroke-soft" strokeWidth="2" strokeDasharray="6 6" fill="none" />
        <Icon name="sun" x={320} y={180} s={1.8} />
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * 2 * Math.PI;
          const x = 320 + 250 * Math.cos(a);
          const y = 180 + 105 * Math.sin(a);
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="22" className="f-fill-blue" />
              <line x1={x - 8} y1={y - 28} x2={x + 8} y2={y + 28} className="f-stroke-ink" strokeWidth="2.5" />
            </g>
          );
        })}
        <Lines x={320} y={24} text="The earth goes round the sun once a year (revolution), tilted on its axis" size={13} />
        <Label x={320} y={328} size={13} weight={700} className="f-soft">The tilt changes how much sunlight each place gets: seasons</Label>
      </Fig>
    );
  }
  return (
    <Fig h={300} title={title}>
      {[0, 1, 2, 3, 4].map((i) => <Arrow key={i} x1={40} y1={70 + i * 40} x2={250} y2={70 + i * 40} className="f-stroke-amber" />)}
      <Icon name="sun" x={40} y={150} s={2.4} />
      <circle cx="400" cy="150" r="100" className="f-fill-blue" />
      <path d="M400 50A100 100 0 0 1 400 250Z" className="f-fill-night" />
      <path d="M360 90q20 20 0 40q-20 10-10 40M420 70q-10 30 20 40" className="f-stroke-green" strokeWidth="10" fill="none" strokeLinecap="round" />
      <Curve d="M300 40Q400 0 500 40" className="f-stroke-ink" />
      <Label x={400} y={18} size={13}>The earth spins (rotates) once every 24 hours</Label>
      <Label x={350} y={280} size={16} className="f-text-amber">Day</Label>
      <Label x={455} y={280} size={16}>Night</Label>
      <Label x={580} y={150} size={13} weight={700} className="f-soft">Facing away</Label>
    </Fig>
  );
}

/** The planets in order from the sun (not to scale). */
export function SolarSystem({ title, which = 'all' }) {
  const all = [
    { n: 'Mercury', r: 6, c: 'grey' }, { n: 'Venus', r: 9, c: 'amber' }, { n: 'Earth', r: 10, c: 'blue' }, { n: 'Mars', r: 8, c: 'red' },
    { n: 'Jupiter', r: 26, c: 'orange' }, { n: 'Saturn', r: 22, c: 'amber' }, { n: 'Uranus', r: 15, c: 'sky' }, { n: 'Neptune', r: 15, c: 'blue' },
  ];
  const list = which === 'inner' ? all.slice(0, 4) : which === 'outer' ? all.slice(4) : all;
  const gap = 520 / list.length;
  return (
    <Fig h={240} title={title}>
      <path d="M0 6A120 120 0 0 1 0 214Z" className="f-fill-amber" />
      {list.map((p, i) => {
        const x = 110 + gap * i + gap / 2;
        return (
          <g key={p.n}>
            {p.n === 'Saturn' && <ellipse cx={x} cy={110} rx={p.r * 1.7} ry={p.r * 0.45} className="f-stroke-amber" strokeWidth="3" fill="none" />}
            <circle cx={x} cy={110} r={p.r * (which === 'all' ? 1 : 1.5)} className={`f-fill-${p.c === 'sky' ? 'blue' : p.c}`} />
            <Label x={x} y={180} size={13}>{p.n}</Label>
            <Label x={x} y={200} size={12} weight={700} className="f-soft">{all.indexOf(p) + 1}</Label>
          </g>
        );
      })}
      <Label x={360} y={226} size={12} weight={700} className="f-soft">{which === 'inner' ? 'Inner planets: small and rocky' : which === 'outer' ? 'Outer planets: giant, mostly gas and ice' : 'Sizes and distances are not to scale'}</Label>
    </Fig>
  );
}

/** A circuit: cell, switch, bulb(s) and wires; open or closed, series or parallel, LED bias. */
export function Circuit({ title, closed = true, parallel = false, led = null }) {
  const lit = closed;
  const wire = 'f-stroke-ink';
  return (
    <Fig h={300} title={title}>
      <path d={`M120 70H520V230H120Z`} className={wire} strokeWidth="4" fill="none" />
      {parallel && <path d="M220 70V230M420 70V230" className={wire} strokeWidth="4" fill="none" />}
      <rect x="100" y="120" width="40" height="60" className="f-fill-paper" />
      <line x1="104" y1="135" x2="136" y2="135" className="f-stroke-ink" strokeWidth="4" />
      <line x1="112" y1="150" x2="128" y2="150" className="f-stroke-ink" strokeWidth="8" />
      <line x1="104" y1="165" x2="136" y2="165" className="f-stroke-ink" strokeWidth="4" />
      <Label x={70} y={154} size={13} anchor="end">Cell</Label>
      <rect x="290" y="226" width="60" height="10" className="f-fill-paper" />
      <circle cx="290" cy="230" r="5" className="f-fill-ink" />
      <circle cx="350" cy="230" r="5" className="f-fill-ink" />
      <line x1="290" y1="230" x2={closed ? 350 : 340} y2={closed ? 230 : 200} className="f-stroke-ink" strokeWidth="4" strokeLinecap="round" />
      <Label x={320} y={262} size={13}>{`Switch ${closed ? 'closed' : 'open'}`}</Label>
      {(parallel ? [220, 420] : [320]).map((x) => (
        <g key={x}>
          {led ? (
            <g transform={`translate(${parallel ? x : 320} 70)`}>
              <rect x="-24" y="-16" width="48" height="32" className="f-fill-paper" />
              <path d={led === 'forward' ? 'M-14-14L14 0L-14 14Z' : 'M14-14L-14 0L14 14Z'} className="f-fill-red" />
              <line x1={led === 'forward' ? 14 : -14} y1="-14" x2={led === 'forward' ? 14 : -14} y2="14" className="f-stroke-ink" strokeWidth="4" />
              {led === 'forward' && closed && <path d="M4-20l8-10M12-18l8-10" className="f-stroke-red" strokeWidth="2.5" />}
            </g>
          ) : (
            <g transform={`translate(${parallel ? x : 320} 70)`}>
              {lit && <circle r="34" className="f-fill-amber f-glow" />}
              <circle r="18" className={lit ? 'f-fill-amber' : 'f-fill-paper'} />
              <circle r="18" className="f-ring-ink" fill="none" strokeWidth="3" />
              <path d="M-12-12L12 12M12-12L-12 12" className="f-stroke-ink" strokeWidth="3" />
            </g>
          )}
        </g>
      ))}
      {closed && !led && <Curve d="M160 90Q120 70 170 70" className="f-stroke-orange" />}
      <Lines x={320} y={150} text={led ? (led === 'forward' ? 'Forward bias:\ncurrent flows, the LED lights' : 'Reverse bias:\nno current, the LED stays off') : closed ? (parallel ? 'Parallel: each bulb has\nits own path to the cell' : 'Closed circuit:\ncurrent flows, the bulb lights') : 'Open circuit:\nthe gap stops the current'} size={15} />
    </Fig>
  );
}

/** A lever: fulcrum, effort and load; class 1, 2 or 3. */
export function Lever({ title, cls = 1 }) {
  const pos = { 1: { f: 320, e: 560, l: 100 }, 2: { f: 90, e: 560, l: 320 }, 3: { f: 90, e: 320, l: 560 } }[cls];
  const example = { 1: 'like a see-saw or scissors', 2: 'like a wheelbarrow or bottle opener', 3: 'like a broom or tweezers' }[cls];
  return (
    <Fig h={280} title={title}>
      <rect x="60" y="150" width="520" height="14" rx="5" className="f-fill-soil" />
      <path d={`M${pos.f - 28} 210L${pos.f} 164L${pos.f + 28} 210Z`} className="f-fill-navy-solid" />
      <rect x={pos.l - 34} y={92} width="68" height="58" rx="6" className="f-fill-grey" />
      <Arrow x1={pos.e} y1={60} x2={pos.e} y2={144} className="f-stroke-red" width={5} />
      <Label x={pos.f} y={236} size={15}>Fulcrum</Label>
      <Label x={pos.l} y={84} size={15}>Load</Label>
      <Label x={pos.e} y={48} size={15} className="f-text-red">Effort</Label>
      <Label x={320} y={268} size={14} weight={700} className="f-soft">{`Class ${cls} lever: ${example}`}</Label>
    </Fig>
  );
}

/** Pulley and inclined plane: less force over a longer distance. */
export function Machines({ title, kind = 'pulley' }) {
  if (kind === 'incline') {
    return (
      <Fig h={260} title={title}>
        <path d="M60 220H560V80Z" className="f-fill-tint f-ring-soil" strokeWidth="3" />
        <g transform="translate(330 150) rotate(-15.6)">
          <rect x="-30" y="-46" width="60" height="44" rx="5" className="f-fill-grey" />
        </g>
        <Arrow x1={300} y1={170} x2={420} y2={136} className="f-stroke-red" width={5} />
        <Label x={360} y={190} size={14} className="f-text-red">Small push</Label>
        <Arrow x1={590} y1={220} x2={590} y2={86} className="f-stroke-soft" both />
        <Label x={600} y={150} anchor="start" size={12} className="f-soft">height</Label>
        <Label x={310} y={248} size={13} weight={700} className="f-soft">A longer slope means less effort to raise the same load</Label>
      </Fig>
    );
  }
  return (
    <Fig h={300} title={title}>
      <rect x="180" y="20" width="280" height="12" className="f-fill-soil" />
      <line x1="320" y1="32" x2="320" y2="60" className="f-stroke-ink" strokeWidth="4" />
      <circle cx="320" cy="84" r="26" className="f-fill-grey" />
      <circle cx="320" cy="84" r="6" className="f-fill-ink" />
      <path d="M294 84V200M346 84V250" className="f-stroke-ink" strokeWidth="3" fill="none" />
      <rect x="264" y="200" width="60" height="50" rx="5" className="f-fill-amber" />
      <Label x={294} y={232} size={14}>Load</Label>
      <Arrow x1={346} y1={200} x2={346} y2={270} className="f-stroke-red" width={5} />
      <Label x={360} y={268} anchor="start" size={14} className="f-text-red">Pull down</Label>
      <Lines x={520} y={150} text={'A pulley changes\nthe direction\nof the force:\npull down to lift up'} size={14} />
    </Fig>
  );
}

/** Forces on an object: balanced (no change) or unbalanced (speeds up). */
export function Forces({ title, left = 40, right = 40, up = null, down = null }) {
  const net = right - left;
  return (
    <Fig h={280} title={title}>
      <rect x="250" y="100" width="140" height="90" rx="10" className="f-fill-amber" />
      <line x1="80" y1="190" x2="560" y2="190" className="f-stroke-soil" strokeWidth="5" />
      <Arrow x1={250} y1={145} x2={250 - left * 2.4} y2={145} className="f-stroke-blue" width={6} />
      <Arrow x1={390} y1={145} x2={390 + right * 2.4} y2={145} className="f-stroke-red" width={6} />
      <Label x={250 - left * 1.2} y={130} size={15} className="f-text-blue">{`${left} N`}</Label>
      <Label x={390 + right * 1.2} y={130} size={15} className="f-text-red">{`${right} N`}</Label>
      {up != null && <><Arrow x1={320} y1={100} x2={320} y2={30} className="f-stroke-green" width={5} /><Label x={330} y={48} anchor="start" size={13} className="f-text-green">{up}</Label></>}
      {down != null && <><Arrow x1={320} y1={190} x2={320} y2={260} className="f-stroke-purple" width={5} /><Label x={330} y={248} anchor="start" size={13} className="f-text-purple">{down}</Label></>}
      <Label x={320} y={152} size={16}>{net === 0 ? 'Balanced' : 'Unbalanced'}</Label>
      <Label x={320} y={226} size={14} weight={700} className="f-soft">{net === 0 ? 'Equal and opposite: no change in motion' : `Overall ${Math.abs(net)} N to the ${net > 0 ? 'right' : 'left'}: it speeds up that way`}</Label>
    </Fig>
  );
}

/** A plant or animal cell with its parts. */
export function Cell({ title, kind = 'animal' }) {
  const plant = kind === 'plant';
  const bacteria = kind === 'bacteria';
  const mito = plant ? [445, 160] : [390, 200];
  // [name, x, y, side]: each part points to a label in the left or right column
  const parts = bacteria
    ? [['Cell wall', 152, 118, 'L'], ['Cell membrane', 168, 175, 'L'], ['DNA (no nucleus)', 250, 150, 'L'], ['Flagellum', 500, 152, 'R']]
    : plant
      ? [['Cell wall', 142, 70, 'L'], ['Nucleus', 290, 105, 'L'], ['Cell membrane', 156, 160, 'L'], ['Cytoplasm', 210, 235, 'L'], ['Chloroplast', 440, 100, 'R'], ['Mitochondrion', mito[0], mito[1], 'R'], ['Vacuole', 380, 200, 'R']]
      : [['Nucleus', 290, 110, 'L'], ['Cytoplasm', 230, 205, 'L'], ['Cell membrane', 481, 110, 'R'], ['Mitochondrion', mito[0], mito[1], 'R']];
  const placed = ['L', 'R'].flatMap((side) => {
    const list = parts.filter((p) => p[3] === side).sort((m, n) => m[2] - n[2]);
    const step = 220 / list.length;
    return list.map(([name, x, y], i) => ({ name, x, y, side, ly: 45 + step * (i + 0.5) }));
  });
  return (
    <Fig h={300} title={title}>
      {bacteria ? (
        <g>
          <rect x="150" y="90" width="300" height="130" rx="65" className="f-fill-green f-see-through f-ring-green" strokeWidth="6" />
          <path d="M220 150q30-40 60 0t60 0" className="f-stroke-purple" strokeWidth="4" fill="none" />
          <path d="M450 155q18-16 32 0t28 0" className="f-stroke-green" strokeWidth="3" fill="none" />
        </g>
      ) : plant ? (
        <g>
          <rect x="140" y="40" width="360" height="220" rx="14" className="f-fill-green f-see-through f-ring-green" strokeWidth="8" />
          <rect x="154" y="54" width="332" height="192" rx="10" className="f-fill-paper f-ring-green" strokeWidth="2" />
          <rect x="250" y="150" width="150" height="80" rx="30" className="f-fill-sky f-see-through" />
          {[[190, 90], [440, 100], [455, 215], [190, 215]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="20" ry="10" className="f-fill-green" />)}
        </g>
      ) : (
        <ellipse cx="320" cy="150" rx="170" ry="115" className="f-fill-tint f-ring-orange" strokeWidth="4" />
      )}
      {!bacteria && <circle cx="310" cy="112" r="36" className="f-fill-purple" />}
      {!bacteria && <ellipse cx={mito[0]} cy={mito[1]} rx="22" ry="11" className="f-fill-orange" />}
      {placed.map(({ name, x, y, side, ly }) => (
        <g key={name}>
          <line x1={x} y1={y} x2={side === 'R' ? 524 : 116} y2={ly} className="f-stroke-soft" strokeWidth="1.5" />
          <circle cx={x} cy={y} r="3" className="f-fill-ink" />
          <Label x={side === 'R' ? 530 : 110} y={ly + 4} anchor={side === 'R' ? 'start' : 'end'} size={13}>{name}</Label>
        </g>
      ))}
    </Fig>
  );
}

/** An atom: nucleus and electron shells (2, 8, 8 ...). */
export function Atom({ title, name = 'Sodium', protons = 11, shells }) {
  const filled = shells || (() => { const out = []; let left = protons; [2, 8, 8, 2].forEach((cap) => { if (left > 0) { out.push(Math.min(cap, left)); left -= cap; } }); return out; })();
  return (
    <Fig h={320} title={title}>
      {filled.map((n, s) => {
        const r = 50 + s * 38;
        return (
          <g key={s}>
            <circle cx="230" cy="160" r={r} className="f-stroke-soft" strokeWidth="2" fill="none" />
            {Array.from({ length: n }, (_, k) => {
              const a = (k / n) * 2 * Math.PI;
              return <circle key={k} cx={230 + r * Math.cos(a)} cy={160 + r * Math.sin(a)} r="8" className="f-fill-blue" />;
            })}
          </g>
        );
      })}
      <circle cx="230" cy="160" r="28" className="f-fill-red" />
      <Label x={230} y={166} size={14} className="f-on-dark">{`${protons}+`}</Label>
      <Label x={500} y={80} size={22}>{name}</Label>
      <Lines x={500} y={150} text={`${protons} protons in the nucleus\n${protons} electrons in shells\nArrangement: ${filled.join(', ')}`} size={14} gap={1.6} />
      <Label x={500} y={230} size={12} weight={700} className="f-soft">Red: nucleus · Blue: electrons</Label>
    </Fig>
  );
}

/** Ionic bonding (electron given) or covalent bonding (electrons shared). */
export function Bonding({ title, kind = 'ionic' }) {
  return (
    <Fig h={260} title={title}>
      <circle cx="200" cy="120" r="70" className="f-stroke-soft" strokeWidth="2" fill="none" />
      <circle cx={kind === 'ionic' ? 440 : 320} cy="120" r="70" className="f-stroke-soft" strokeWidth="2" fill="none" />
      <circle cx="200" cy="120" r="24" className="f-fill-purple" />
      <circle cx={kind === 'ionic' ? 440 : 320} cy="120" r="24" className="f-fill-green" />
      <Label x={200} y={126} size={15} className="f-on-dark">{kind === 'ionic' ? 'Na' : 'H'}</Label>
      <Label x={kind === 'ionic' ? 440 : 320} y={126} size={15} className="f-on-dark">{kind === 'ionic' ? 'Cl' : 'Cl'}</Label>
      {kind === 'ionic' ? (
        <g>
          <circle cx="270" cy="120" r="8" className="f-fill-blue" />
          <Curve d="M280 110Q320 70 362 108" className="f-stroke-orange" />
          <Lines x={320} y={220} text={'Sodium gives one electron to chlorine:\nNa⁺ and Cl⁻ attract each other'} size={14} />
        </g>
      ) : (
        <g>
          <circle cx="260" cy="110" r="8" className="f-fill-blue" />
          <circle cx="260" cy="132" r="8" className="f-fill-blue" />
          <Lines x={320} y={220} text={'Two atoms share a pair of electrons:\na covalent bond'} size={14} />
        </g>
      )}
    </Fig>
  );
}

/** The parts of a flowering plant. */
export function PlantParts({ title, photosynthesis = false }) {
  return (
    <Fig h={340} title={title}>
      <rect x="0" y="250" width="640" height="90" className="f-fill-soil f-see-through" />
      <path d="M260 250V100" className="f-stroke-green" strokeWidth="10" strokeLinecap="round" />
      <path d="M260 180C200 170 180 140 190 120C230 120 255 150 260 180zM260 150C320 140 340 110 330 90C290 92 265 120 260 150z" className="f-fill-green" />
      {[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={260 + 22 * Math.cos((i / 5) * 2 * Math.PI)} cy={84 + 22 * Math.sin((i / 5) * 2 * Math.PI)} rx="16" ry="11" transform={`rotate(${i * 72} ${260 + 22 * Math.cos((i / 5) * 2 * Math.PI)} ${84 + 22 * Math.sin((i / 5) * 2 * Math.PI)})`} className="f-fill-red" />)}
      <circle cx="260" cy="84" r="10" className="f-fill-amber" />
      <path d="M260 250q-30 30-60 50M260 250q0 40 10 70M260 250q30 30 70 40M230 275q-10 10-30 10M285 275q10 15 30 12" className="f-stroke-soil" strokeWidth="5" fill="none" strokeLinecap="round" />
      {[['Flower', 84, 'makes seeds'], ['Leaf', 140, photosynthesis ? 'makes food' : 'makes food using sunlight'], ['Stem', 210, 'holds the plant up,\ncarries water'], ['Roots', 290, 'take in water,\nhold the plant firm']].map(([name, y, note]) => (
        <g key={name}>
          <line x1={name === 'Leaf' ? 320 : 275} y1={y} x2={400} y2={y} className="f-stroke-soft" strokeWidth="1.5" />
          <Label x={410} y={y + 2} anchor="start" size={15}>{name}</Label>
          <Lines x={410} y={y + 22} text={note} size={12} anchor="start" className="f-soft" weight={700} />
        </g>
      ))}
      {photosynthesis && (
        <g>
          <Icon name="sun" x={70} y={50} s={1.3} />
          <Arrow x1={95} y1={70} x2={180} y2={120} className="f-stroke-amber" />
          <Label x={70} y={170} size={13} className="f-text-blue">carbon dioxide in</Label>
          <Arrow x1={110} y1={160} x2={185} y2={140} className="f-stroke-blue" />
          <Label x={120} y={320} size={13} className="f-text-blue">water in through roots</Label>
          <Arrow x1={350} y1={110} x2={380} y2={60} className="f-stroke-green" />
          <Label x={380} y={42} size={13} anchor="start" className="f-text-green">oxygen out</Label>
        </g>
      )}
    </Fig>
  );
}

/** The digestive system as a path food takes. */
export function Digestion({ title }) {
  const stops = [['Mouth', 'teeth chew, saliva starts digestion'], ['Gullet (oesophagus)', 'squeezes food down'], ['Stomach', 'acid and churning'], ['Small intestine', 'food absorbed into blood'], ['Large intestine', 'water absorbed'], ['Rectum and anus', 'waste leaves the body']];
  return (
    <Fig h={360} title={title}>
      <path d="M150 40V100Q150 120 170 130Q220 150 200 190Q130 210 150 240Q220 250 160 270Q120 290 170 300Q230 300 220 330" className="f-stroke-orange" strokeWidth="18" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
      <ellipse cx="190" cy="150" rx="40" ry="26" className="f-fill-red" />
      {stops.map(([name, note], i) => {
        const y = 40 + i * 56;
        const ax = [150, 150, 210, 160, 150, 220][i];
        const ay = [40, 100, 150, 240, 285, 330][i];
        return (
          <g key={name}>
            <circle cx={ax} cy={ay} r="7" className="f-fill-navy-solid" />
            <line x1={ax + 8} y1={ay} x2={300} y2={y} className="f-stroke-soft" strokeWidth="1.5" />
            <circle cx={310} cy={y} r="12" className={`f-fill-${tone(i)}`} />
            <Label x={310} y={y + 5} size={12} className="f-on-dark">{i + 1}</Label>
            <Label x={330} y={y} anchor="start" size={15}>{name}</Label>
            <Label x={330} y={y + 18} anchor="start" size={12} weight={700} className="f-soft">{note}</Label>
          </g>
        );
      })}
    </Fig>
  );
}

/** The heart pumps blood round two loops: to the lungs and to the body. */
export function Circulation({ title }) {
  return (
    <Fig h={340} title={title}>
      <Icon name="lungs" x={320} y={50} s={1.6} />
      <Label x={420} y={54} anchor="start" size={14}>Lungs: blood picks up oxygen</Label>
      <Icon name="heart" x={320} y={170} s={2.6} />
      <Label x={320} y={176} size={13} className="f-on-dark">Heart</Label>
      <rect x="220" y="270" width="200" height="50" rx="14" className="f-fill-tint f-ring-orange" />
      <Label x={320} y={300} size={14}>Body: cells use oxygen</Label>
      <Curve d="M290 140Q230 100 290 80" className="f-stroke-blue" width={5} />
      <Curve d="M350 80Q410 100 350 140" className="f-stroke-red" width={5} />
      <Curve d="M370 200Q470 240 400 280" className="f-stroke-red" width={5} />
      <Curve d="M240 280Q170 240 270 200" className="f-stroke-blue" width={5} />
      <Label x={120} y={150} size={13} className="f-text-blue">Blue: low in oxygen</Label>
      <Label x={520} y={150} size={13} className="f-text-red">Red: rich in oxygen</Label>
    </Fig>
  );
}

/** Kinds of teeth and what each does. */
export function Teeth({ title }) {
  const kinds = [['Incisors', 'cut and bite', 'M-10 30V-10Q0-22 10-10V30Z'], ['Canines', 'tear', 'M-10 30V-6L0-26L10-6V30Z'], ['Premolars', 'crush and grind', 'M-14 30V-10Q-7-20 0-12Q7-20 14-10V30Z'], ['Molars', 'grind (largest)', 'M-18 30V-10Q-12-20-6-12Q0-20 6-12Q12-20 18-10V30Z']];
  return (
    <Fig h={220} title={title}>
      {kinds.map(([name, job, d], i) => (
        <g key={name} transform={`translate(${80 + i * 160} 80)`}>
          <path d={d} transform="scale(1.6)" className="f-fill-paper f-outline" strokeWidth="2" />
          <path d="M-20 52h40" className="f-stroke-red" strokeWidth="10" strokeLinecap="round" />
          <Label x={0} y={100} size={16}>{name}</Label>
          <Label x={0} y={122} size={13} weight={700} className="f-soft">{job}</Label>
        </g>
      ))}
    </Fig>
  );
}

/** Light: reflection in a plane mirror, refraction into water, or a shadow. */
export function Light({ title, kind = 'reflection' }) {
  if (kind === 'refraction') {
    return (
      <Fig h={300} title={title}>
        <rect x="0" y="150" width="640" height="150" className="f-fill-blue f-see-through" />
        <line x1="320" y1="20" x2="320" y2="280" className="f-stroke-soft" strokeDasharray="6 6" strokeWidth="2" />
        <Arrow x1={160} y1={30} x2={320} y2={150} className="f-stroke-amber" width={4} />
        <Arrow x1={320} y1={150} x2={400} y2={280} className="f-stroke-amber" width={4} />
        <Label x={500} y={140} size={14}>Air</Label>
        <Label x={500} y={176} size={14}>Water</Label>
        <Lines x={140} y={230} text={'Light slows down in water\nand bends towards the normal'} size={13} />
        <Label x={332} y={36} anchor="start" size={12} className="f-soft">normal</Label>
      </Fig>
    );
  }
  if (kind === 'shadow') {
    return (
      <Fig h={260} title={title}>
        <Icon name="bulb" x={70} y={130} s={1.6} />
        <path d="M90 120L600 20M90 140L600 240" className="f-stroke-amber" strokeWidth="2" strokeDasharray="6 5" />
        <rect x="270" y="86" width="40" height="88" rx="4" className="f-fill-soil" />
        <path d="M310 86L600 30V230L310 174Z" className="f-fill-ink f-see-through" />
        <rect x="596" y="20" width="10" height="220" className="f-fill-grey" />
        <Label x={290} y={222} size={14}>Opaque object</Label>
        <Label x={500} y={136} size={14} className="f-on-dark">Shadow</Label>
        <Label x={320} y={250} size={13} weight={700} className="f-soft">Light travels in straight lines, so it cannot bend round the object</Label>
      </Fig>
    );
  }
  return (
    <Fig h={280} title={title}>
      <rect x="120" y="220" width="400" height="14" className="f-fill-sky f-ring-blue" strokeWidth="2" />
      <line x1="320" y1="40" x2="320" y2="220" className="f-stroke-soft" strokeDasharray="6 6" strokeWidth="2" />
      <Arrow x1={170} y1={60} x2={320} y2={218} className="f-stroke-amber" width={4} />
      <Arrow x1={320} y1={218} x2={470} y2={60} className="f-stroke-amber" width={4} />
      <path d="M300 182A40 40 0 0 1 320 178" className="f-stroke-orange" strokeWidth="3" fill="none" />
      <path d="M320 178A40 40 0 0 1 340 182" className="f-stroke-green" strokeWidth="3" fill="none" />
      <Label x={230} y={170} size={13} className="f-text-orange">angle i</Label>
      <Label x={410} y={170} size={13} className="f-text-green">angle r</Label>
      <Label x={330} y={36} anchor="start" size={12} className="f-soft">normal</Label>
      <Label x={320} y={262} size={14}>Angle of incidence = angle of reflection</Label>
    </Fig>
  );
}

/** Three ways heat moves: conduction, convection, radiation. */
export function HeatTransfer({ title }) {
  return (
    <Fig h={280} title={title}>
      <g>
        <rect x="30" y="100" width="170" height="18" rx="6" className="f-fill-grey" />
        <Icon name="fire" x={45} y={140} s={1.1} />
        {[0, 1, 2, 3].map((i) => <Arrow key={i} x1={60 + i * 34} y1={92} x2={88 + i * 34} y2={92} className="f-stroke-red" width={2.5} />)}
        <Label x={115} y={40} size={16}>Conduction</Label>
        <Lines x={115} y={220} text={'through solids,\nparticle to particle'} size={12} className="f-soft" />
      </g>
      <g>
        <path d="M250 70H390V200H250Z" className="f-fill-blue f-see-through f-ring-blue" strokeWidth="3" />
        <Curve d="M300 190Q280 130 300 90Q320 80 340 90Q360 130 340 185" className="f-stroke-red" />
        <Icon name="fire" x={320} y={222} s={0.9} />
        <Label x={320} y={40} size={16}>Convection</Label>
        <Lines x={320} y={258} text={'warm liquid or gas rises,\ncool sinks: a current'} size={12} className="f-soft" />
      </g>
      <g>
        <Icon name="sun" x={460} y={130} s={1.2} />
        {[-30, 0, 30].map((dy) => <path key={dy} d={`M490 ${130 + dy}q10-8 20 0t20 0t20 0t20 0`} className="f-stroke-amber" strokeWidth="3" fill="none" />)}
        <Icon name="person" x={600} y={130} />
        <Label x={530} y={40} size={16}>Radiation</Label>
        <Lines x={530} y={220} text={'travels as rays,\neven through empty space'} size={12} className="f-soft" />
      </g>
    </Fig>
  );
}

/** The greenhouse effect: heat trapped by gases in the air. */
export function Greenhouse({ title }) {
  return (
    <Fig h={300} title={title}>
      <path d="M0 300V230Q320 180 640 230V300Z" className="f-fill-green" />
      <path d="M0 140Q320 60 640 140" className="f-stroke-grey" strokeWidth="18" fill="none" opacity="0.5" />
      <Label x={320} y={62} size={13}>Greenhouse gases</Label>
      <Icon name="sun" x={60} y={50} s={1.4} />
      <Arrow x1={90} y1={70} x2={260} y2={210} className="f-stroke-amber" width={4} />
      <Arrow x1={300} y1={210} x2={370} y2={120} className="f-stroke-red" width={4} />
      <Arrow x1={370} y1={120} x2={430} y2={210} className="f-stroke-red" width={4} dashed />
      <Arrow x1={470} y1={210} x2={520} y2={20} className="f-stroke-red" width={2} dashed />
      <Icon name="factory" x={150} y={240} />
      <Icon name="car" x={560} y={250} />
      <Lines x={320} y={275} text="Some heat escapes to space; the gases trap the rest and warm the earth" size={12} className="f-on-dark" />
    </Fig>
  );
}

/** The pH scale from acid to alkali. */
export function PH({ title }) {
  const colours = ['#d7263d', '#e8492c', '#f26b21', '#f7931e', '#fbb03b', '#fcd839', '#c4d93a', '#7fbf3f', '#3fa34d', '#2a9d8f', '#2f80c4', '#3a5fc8', '#4b3fae', '#5b2c8f', '#4a1f73'];
  const examples = [[1, 'lemon juice'], [3, 'vinegar'], [7, 'pure water'], [9, 'baking soda'], [12, 'soap'], [14, 'drain cleaner']];
  return (
    <Fig h={220} title={title}>
      {colours.map((c, i) => <rect key={i} x={20 + i * 40} y={60} width="40" height="50" fill={c} />)}
      {colours.map((_, i) => <Label key={i} x={40 + i * 40} y={92} size={14} className="f-on-dark">{i}</Label>)}
      <Label x={120} y={40} size={16} className="f-text-red">Acids</Label>
      <Label x={320} y={40} size={16}>Neutral</Label>
      <Label x={520} y={40} size={16} className="f-text-purple">Bases (alkalis)</Label>
      {examples.map(([v, ex]) => <Label key={ex} x={40 + v * 40} y={136 + (v % 2) * 22} size={12} weight={700} className="f-soft">{ex}</Label>)}
    </Fig>
  );
}

/** The same weight pressing on a big area and a small area. */
export function Pressure({ title }) {
  return (
    <Fig h={250} title={title}>
      <rect x="40" y="200" width="560" height="20" className="f-fill-soil f-see-through" />
      <rect x="80" y="150" width="180" height="50" rx="4" className="f-fill-grey" />
      <rect x="430" y="60" width="50" height="140" rx="4" className="f-fill-grey" />
      {[100, 140, 180, 220].map((x) => <Arrow key={x} x1={x} y1={204} x2={x} y2={222} className="f-stroke-red" width={2} />)}
      {[440, 470].map((x) => <Arrow key={x} x1={x} y1={204} x2={x} y2={236} className="f-stroke-red" width={4} />)}
      <Lines x={170} y={110} text={'Large area:\nlow pressure'} size={14} />
      <Lines x={540} y={110} text={'Small area:\nhigh pressure'} size={14} anchor="start" />
      <Label x={320} y={30} size={18}>Pressure = Force ÷ Area</Label>
    </Fig>
  );
}

/** Magnets: like poles repel, unlike poles attract. */
export function Magnets({ title }) {
  const bar = (x, y, left) => (
    <g>
      <rect x={x} y={y} width="70" height="36" className={left === 'N' ? 'f-fill-red' : 'f-fill-blue'} />
      <rect x={x + 70} y={y} width="70" height="36" className={left === 'N' ? 'f-fill-blue' : 'f-fill-red'} />
      <Label x={x + 35} y={y + 24} size={16} className="f-on-dark">{left}</Label>
      <Label x={x + 105} y={y + 24} size={16} className="f-on-dark">{left === 'N' ? 'S' : 'N'}</Label>
    </g>
  );
  return (
    <Fig h={240} title={title}>
      {bar(40, 50, 'N')}{bar(300, 50, 'N')}
      <Arrow x1={190} y1={68} x2={290} y2={68} className="f-stroke-green" both />
      <Label x={520} y={74} anchor="start" size={15} className="f-text-green">Attract</Label>
      {bar(40, 150, 'N')}{bar(300, 150, 'S')}
      <Arrow x1={240} y1={168} x2={190} y2={168} className="f-stroke-red" />
      <Arrow x1={250} y1={168} x2={295} y2={168} className="f-stroke-red" />
      <Label x={520} y={174} anchor="start" size={15} className="f-text-red">Repel</Label>
    </Fig>
  );
}

/** Soil in layers, from topsoil down to bedrock. */
export function SoilLayers({ title }) {
  const layers = [['Topsoil', 'dark, rich in humus; most roots', 'soil'], ['Subsoil', 'less humus, more clay and minerals', 'amber'], ['Weathered rock', 'broken pieces of the rock below', 'grey'], ['Bedrock', 'solid rock', 'navy-solid']];
  return (
    <Fig h={300} title={title}>
      <path d="M40 40q20-20 30 0q10-26 24 0q14-20 26 0q12-24 26 0" className="f-stroke-green" strokeWidth="6" fill="none" />
      {layers.map(([name, note, c], i) => (
        <g key={name}>
          <rect x="40" y={44 + i * 62} width="240" height="62" className={`f-fill-${c}`} opacity={1 - i * 0.05} />
          <Label x={300} y={70 + i * 62} anchor="start" size={16}>{name}</Label>
          <Label x={300} y={92 + i * 62} anchor="start" size={13} weight={700} className="f-soft">{note}</Label>
        </g>
      ))}
    </Fig>
  );
}

/** Filtration and evaporation: separating a mixture. */
export function Separation({ title, kind = 'filtration' }) {
  if (kind === 'evaporation') {
    return (
      <Fig h={280} title={title}>
        <path d="M220 120Q320 200 420 120Z" className="f-fill-paper f-outline" strokeWidth="3" />
        <path d="M245 132Q320 180 395 132Z" className="f-fill-blue f-see-through" />
        <Icon name="fire" x={320} y={240} s={1.3} />
        <Icon name="steam" x={320} y={80} s={1.4} />
        <Lines x={520} y={140} text={'Heat the salty water:\nthe water evaporates,\nthe salt is left behind'} size={14} />
      </Fig>
    );
  }
  return (
    <Fig h={320} title={title}>
      <path d="M130 40H290L230 130V170H190V130Z" className="f-fill-paper f-outline" strokeWidth="3" />
      <path d="M142 46H278L220 120H200Z" className="f-fill-soil f-see-through" />
      <path d="M160 220H260V300H160Z" className="f-fill-paper f-outline" strokeWidth="3" />
      <rect x="162" y="250" width="96" height="48" className="f-fill-blue f-see-through" />
      {[0, 1, 2].map((i) => <circle key={i} cx={210} cy={185 + i * 12} r="3.5" className="f-fill-blue" />)}
      <Label x={330} y={70} anchor="start" size={14}>Mixture of sand and water</Label>
      <Label x={330} y={120} anchor="start" size={14}>Filter paper: the sand (residue) stays</Label>
      <Label x={330} y={270} anchor="start" size={14}>Clear water (filtrate) passes through</Label>
    </Fig>
  );
}
