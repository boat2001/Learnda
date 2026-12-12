// Full-screen confetti, made to feel like a real party.
//
// The pieces: shiny paper that glints as it turns, curly streamers that wiggle
// as they fall, twinkling glitter, hearts, stars, triangles and dots, with a
// few big emoji popping in. Party poppers fire from the corners and kick back;
// each mid-air burst starts with a bright flash.
//
// The motion: a fast blast that slows sharply in the air, then a steady fall
// while every piece sways and flips (its back a shade darker). Pieces fade
// only near the end of their own life, and the show ends once the last one
// has gone. Timing follows the clock, so it plays at the same pace anywhere.
//
// mode:
//   burst     one blast from the upper middle
//   pop       a small, quick blast (small wins)
//   cannons   a party popper in each bottom corner
//   fireworks three bursts, one after another
//   grand     poppers, then bursts across the top, then a glittering shower
//   rain      a shower from the top edge
// emojis: optional emoji mixed in with the paper (e.g. ['🎉', '⭐']).
import { useEffect, useRef, useCallback } from 'react';
import './ConfettiOverlay.css';

// Bright party colours: Learnda amber, blue, green and orange, with pink, purple and white.
const COLORS = ['#ffc83d', '#ff9f1c', '#ff5d8f', '#e83f6f', '#9b5de5', '#4d96ff', '#2ec4f1', '#3ecf8e', '#8ac926', '#ffffff'];
const GLITTER = ['#fff6c2', '#ffe066', '#ffffff', '#ffd6f0', '#c8f0ff'];
// How often each kind of piece turns up.
const SHAPES = [
  ['paper', 34], ['streamer', 18], ['dot', 10], ['triangle', 8], ['heart', 7], ['star', 8], ['glitter', 15],
];
const SHAPE_TOTAL = SHAPES.reduce((n, [, w]) => n + w, 0);

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The same colour a little darker, for the back of a flipping piece. */
function shade(hex, amount = 0.3) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `rgb(${part(16)}, ${part(8)}, ${part(0)})`;
}
const BACKS = Object.fromEntries(COLORS.map((c) => [c, shade(c)]));

const rand = (min, max) => min + Math.random() * (max - min);
const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
const DEG = Math.PI / 180;

function pickShape() {
  let roll = Math.random() * SHAPE_TOTAL;
  for (const [shape, weight] of SHAPES) { roll -= weight; if (roll <= 0) return shape; }
  return 'paper';
}

/**
 * One blast of `count` pieces from (x, y), aimed at `angle` degrees (90 is
 * straight up) within `spread` degrees, at about `speed` px per frame.
 */
function blast({ x, y, angle = 90, spread = 70, speed = 45, count, delay = 0, scale = 1, emojiList, emojiShare }) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const dir = (angle + rand(-spread / 2, spread / 2)) * DEG;
    // All-round blasts get a spread of speeds so they fill in, not form a ring.
    const v = speed * (spread >= 360 ? Math.sqrt(Math.random()) * 1.05 : rand(0.6, 1.05));
    const emoji = emojiList.length && Math.random() < emojiShare ? pickOf(emojiList) : null;
    const shape = emoji ? 'emoji' : pickShape();
    const color = shape === 'glitter' ? pickOf(GLITTER) : pickOf(COLORS);
    out.push({
      x, y,
      vx: Math.cos(dir) * v,
      vy: -Math.sin(dir) * v,
      delay,
      age: 0,
      life: rand(3000, 4600), // ms
      size: (emoji ? rand(26, 36) : shape === 'streamer' ? rand(26, 40) : shape === 'glitter' ? rand(5, 9) : rand(8, 13)) * scale,
      color,
      back: BACKS[color] || color,
      shape,
      emoji,
      spin: rand(0, Math.PI * 2),
      spinSpeed: rand(-0.12, 0.12) * (shape === 'streamer' ? 0.4 : 1),
      flip: rand(0, Math.PI * 2),
      flipSpeed: rand(0.08, 0.2),
      sway: rand(0, Math.PI * 2),
      swaySpeed: rand(0.04, 0.09),
      curl: rand(0, Math.PI * 2), // streamers wiggle along their length
      twinkle: rand(0, Math.PI * 2),
      drag: rand(0.935, 0.95),
      // Light pieces float down slower than heavy ones.
      fall: shape === 'glitter' ? rand(1.8, 2.6) : shape === 'streamer' ? rand(2.4, 3.2) : rand(3.2, 4.6),
    });
  }
  return out;
}

/** A gentle shower from the top edge. */
function shower({ width, count, delay = 0, emojiList, emojiShare }) {
  return Array.from({ length: count }, () => {
    const piece = blast({ x: rand(0, width), y: rand(-80, -10), angle: 270, spread: 30, speed: rand(1, 4), count: 1, delay: delay + rand(0, 1400), emojiList, emojiShare })[0];
    piece.life = rand(3800, 5200);
    return piece;
  });
}

/** The pieces, plus the poppers and flashes that launch them. */
function plan(mode, width, height, emojiList) {
  // Fewer pieces on small screens, so a phone isn't buried (and stays smooth).
  const room = Math.min(1, Math.max(0.45, (width * height) / (1280 * 800)));
  const n = (count) => Math.round(count * room);
  // A blast travels roughly 13 times its starting speed before the air stops it,
  // so speeds are set from the distance each blast should cover on this screen.
  const toTravel = (px) => px / 13;
  const small = Math.min(width, height);
  const e = (share) => ({ emojiList, emojiShare: emojiList.length ? share : 0 });
  const effects = [];
  const flash = (x, y, delay, radius) => effects.push({ type: 'flash', x, y, delay, age: 0, life: 320, radius });

  // Each corner popper aims up and across, to land around the middle of the screen.
  const cannonAngle = Math.atan2(height * 0.8, width * 0.42) / DEG;
  const cannonSpeed = toTravel(Math.hypot(height * 0.8, width * 0.42));
  const popperSize = Math.max(44, Math.min(72, small * 0.09));
  const cannons = (delay = 0, count = 110) => {
    effects.push(
      { type: 'popper', x: popperSize * 0.55, y: height - popperSize * 0.55, angle: cannonAngle, delay, age: 0, life: 1300, size: popperSize },
      { type: 'popper', x: width - popperSize * 0.55, y: height - popperSize * 0.55, angle: 180 - cannonAngle, delay, age: 0, life: 1300, size: popperSize, mirror: true },
    );
    flash(popperSize * 0.9, height - popperSize * 0.9, delay, popperSize * 1.3);
    flash(width - popperSize * 0.9, height - popperSize * 0.9, delay, popperSize * 1.3);
    return [
      ...blast({ x: popperSize * 0.7, y: height - popperSize * 0.7, angle: cannonAngle, spread: 34, speed: cannonSpeed, count: n(count), delay, ...e(0.07) }),
      ...blast({ x: width - popperSize * 0.7, y: height - popperSize * 0.7, angle: 180 - cannonAngle, spread: 34, speed: cannonSpeed, count: n(count), delay, ...e(0.07) }),
    ];
  };
  const burstAt = (x, y, delay, reach, count, share = 0.08) => {
    flash(x, y, delay, reach * 0.35);
    return blast({ x, y, spread: 360, speed: toTravel(reach), count, delay, ...e(share) });
  };

  let pieces;
  switch (mode) {
    case 'pop':
      pieces = burstAt(width / 2, height * 0.38, 0, small * 0.3, n(60), 0.14);
      break;
    case 'cannons':
      pieces = cannons();
      break;
    case 'fireworks':
      pieces = [0.25, 0.5, 0.75].flatMap((at, i) => burstAt(width * at, height * rand(0.3, 0.42), i * 380, small * 0.32, n(70)));
      break;
    case 'grand':
      pieces = [
        ...cannons(0, 120),
        ...[0.2, 0.5, 0.8].flatMap((at, i) => burstAt(width * at, height * 0.3, 650 + i * 260, small * 0.3, n(60))),
        ...shower({ width, count: n(90), delay: 1300, ...e(0.06) }),
      ];
      break;
    case 'rain':
      pieces = shower({ width, count: n(150), ...e(0.06) });
      break;
    case 'burst':
    default:
      flash(width / 2, height * 0.45, 0, small * 0.18);
      pieces = blast({ x: width / 2, y: height * 0.45, angle: 90, spread: 120, speed: toTravel(height * 0.5), count: n(150), ...e(0.08) });
  }
  return { pieces, effects };
}

// ------------------------------------------------------------------ drawing

function starPath(ctx, size, points = 5, inset = 0.45) {
  const outer = size / 2;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : outer * inset;
    const a = (i * Math.PI) / points - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function heartPath(ctx, s) {
  const h = s / 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.75);
  ctx.bezierCurveTo(-h * 1.3, -h * 0.1, -h * 0.6, -h * 1.05, 0, -h * 0.4);
  ctx.bezierCurveTo(h * 0.6, -h * 1.05, h * 1.3, -h * 0.1, 0, h * 0.75);
  ctx.closePath();
}

function drawPiece(ctx, p, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(p.x, p.y);
  const s = p.size;

  if (p.shape === 'emoji') {
    // Emoji pop in, then tip and sway (never flip: they would turn to slivers).
    const grow = Math.min(1, p.age / 220);
    const popIn = grow < 1 ? 0.4 + 0.75 * grow : 1 + 0.12 * Math.max(0, 1 - (p.age - 220) / 200);
    ctx.rotate(Math.sin(p.sway) * 0.35);
    ctx.scale(popIn, popIn * (0.88 + 0.12 * Math.cos(p.flip)));
    ctx.font = `${s}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.emoji, 0, 0);
    ctx.restore();
    return;
  }

  if (p.shape === 'glitter') {
    // A four-point sparkle that twinkles, with a soft glow.
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(p.twinkle));
    ctx.rotate(p.spin);
    ctx.scale(tw, tw);
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = p.color;
    starPath(ctx, s * 2.2, 4, 0.22);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (p.shape === 'streamer') {
    // A curly ribbon that wiggles along its length as it falls.
    ctx.rotate(p.spin);
    const turn = Math.cos(p.flip);
    ctx.strokeStyle = turn < 0 ? p.back : p.color;
    ctx.lineWidth = Math.max(1.5, s * 0.14 * (0.55 + 0.45 * Math.abs(turn)));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const along = (t - 0.5) * s;
      const across = Math.sin(t * Math.PI * 2.2 + p.curl) * s * 0.16;
      if (i === 0) ctx.moveTo(along, across); else ctx.lineTo(along, across);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Paper, dots, triangles, hearts and stars flip over as they fall: squashed
  // as they turn, darker when the back shows, and a bright glint face-on.
  ctx.rotate(p.spin);
  const turn = Math.cos(p.flip);
  ctx.scale(1, Math.max(0.08, Math.abs(turn)));
  ctx.fillStyle = turn < 0 ? p.back : p.color;
  if (p.shape === 'dot') { ctx.beginPath(); ctx.arc(0, 0, s / 2.6, 0, Math.PI * 2); ctx.fill(); }
  else if (p.shape === 'triangle') { ctx.beginPath(); ctx.moveTo(0, -s / 2); ctx.lineTo(s / 2, s / 2.4); ctx.lineTo(-s / 2, s / 2.4); ctx.closePath(); ctx.fill(); }
  else if (p.shape === 'heart') { heartPath(ctx, s * 1.1); ctx.fill(); }
  else if (p.shape === 'star') { starPath(ctx, s * 1.25); ctx.fill(); }
  else ctx.fillRect(-s / 2, -s / 3, s, s * 0.66);
  const glint = turn > 0 ? turn ** 10 : 0;
  if (glint > 0.05) {
    ctx.globalAlpha = opacity * glint * 0.65;
    ctx.fillStyle = '#ffffff';
    if (p.shape === 'paper') ctx.fillRect(-s / 2, -s / 3, s, s * 0.66); else ctx.fill();
  }
  ctx.restore();
}

function drawEffect(ctx, fx) {
  const t = fx.age / fx.life;
  ctx.save();
  if (fx.type === 'flash') {
    // A quick bright pop: a glowing disc and a ring that races outwards.
    // Added as light, so it brightens a dark page instead of greying it.
    const fade = (1 - t) * (1 - t);
    const r = fx.radius * (0.35 + t * 0.75);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(fx.x, fx.y, 0, fx.x, fx.y, r);
    glow.addColorStop(0, `rgba(255, 236, 170, ${0.55 * fade})`);
    glow.addColorStop(0.35, `rgba(255, 190, 70, ${0.28 * fade})`);
    glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255, 220, 140, ${0.45 * fade})`;
    ctx.lineWidth = 2 * (1 - t) + 0.5;
    ctx.beginPath(); ctx.arc(fx.x, fx.y, r * 1.2, 0, Math.PI * 2); ctx.stroke();
  } else if (fx.type === 'popper') {
    // A party popper in the corner: it springs in, kicks back as it fires,
    // then settles and fades.
    const springIn = Math.min(1, fx.age / 140);
    const kick = fx.age < 260 ? Math.sin((fx.age / 260) * Math.PI) : 0;
    const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    ctx.globalAlpha = fade;
    ctx.translate(fx.x, fx.y);
    // 🎉 points up and to the right; turn it to aim along the blast.
    const aim = (45 - fx.angle) * DEG;
    if (fx.mirror) ctx.scale(-1, 1);
    ctx.rotate(fx.mirror ? (45 - (180 - fx.angle)) * DEG : aim);
    const scale = (0.5 + 0.5 * springIn) * (1 - 0.18 * kick);
    ctx.translate(-kick * fx.size * 0.12, kick * fx.size * 0.12);
    ctx.scale(scale, scale);
    ctx.font = `${fx.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎉', 0, 0);
  }
  ctx.restore();
}

export default function ConfettiOverlay({ active, mode = 'burst', emojis = null, onDone }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const onDoneRef = useRef(onDone);
  // Callers often pass the emoji list inline; restart only when its contents change.
  const emojiKey = emojis?.join('') || '';

  useEffect(() => { onDoneRef.current = onDone; });

  const stop = useCallback(() => {
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    onDoneRef.current?.();
  }, []);

  useEffect(() => {
    if (!active) { stop(); return undefined; }
    // Reduced motion: no flying paper, just let the moment pass.
    if (prefersReducedMotion()) {
      const t = window.setTimeout(() => onDoneRef.current?.(), 50);
      return () => window.clearTimeout(t);
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    // Sharp on high-density screens, without drawing more pixels than needed.
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const emojiList = emojiKey ? [...emojiKey.matchAll(/\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu)].map((m) => m[0]) : [];
    const { pieces, effects } = plan(mode, width, height, emojiList);
    let last = null;
    let stopped = false;

    const frame = (now) => {
      if (stopped) return;
      const ms = last === null ? 16.7 : Math.min(100, now - last); // keeps pace with the clock even on a busy device
      last = now;
      const f = ms / 16.7; // frames' worth of movement at 60 fps
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const fx of effects) {
        if (fx.delay > 0) { fx.delay -= ms; alive += 1; continue; }
        fx.age += ms;
        if (fx.age > fx.life) continue;
        alive += 1;
        drawEffect(ctx, fx);
      }

      for (const p of pieces) {
        if (p.delay > 0) { p.delay -= ms; alive += 1; continue; }
        p.age += ms;
        if (p.age > p.life || p.y > height + 60) continue;
        alive += 1;
        // The blast slows sharply in the air; gravity pulls it to a steady fall.
        const keep = p.drag ** f;
        p.vx *= keep;
        p.vy = p.vy * keep + (1 - keep) * p.fall;
        p.sway += p.swaySpeed * f;
        p.flip += p.flipSpeed * f;
        p.spin += p.spinSpeed * f;
        p.curl += 0.18 * f;
        p.twinkle += 0.12 * f;
        p.x += (p.vx + Math.sin(p.sway) * (p.shape === 'glitter' ? 0.6 : 1.1)) * f;
        p.y += p.vy * f;
        const left = p.life - p.age;
        drawPiece(ctx, p, left < 700 ? left / 700 : 1);
      }

      if (alive > 0) animRef.current = requestAnimationFrame(frame);
      else { animRef.current = null; stop(); }
    };
    animRef.current = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    };
  }, [active, mode, emojiKey, stop]);

  if (!active) return null;
  return <canvas ref={canvasRef} className="confetti-overlay" aria-hidden="true" />;
}
