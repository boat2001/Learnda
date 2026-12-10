// Two ladders that make progress feel like a game.
//
// Learner categories climb with total stars (XP): a lesson earns roughly 20–40.
// Superhero levels climb with friends brought in: a friend counts once they
// have registered through your invite link and finished a lesson.

export const LEARNER_TIERS = [
  { key: 'starter', name: 'Starter', emoji: '🌱', min: 0, color: 'var(--brand-green)', line: 'Every genius started right here.' },
  { key: 'scholar', name: 'Scholar', emoji: '📚', min: 200, color: 'var(--brand-blue)', line: 'Books open, brain switched on.' },
  { key: 'achiever', name: 'Achiever', emoji: '🎯', min: 600, color: 'var(--brand-orange)', line: 'Hitting targets, lesson after lesson.' },
  { key: 'champion', name: 'Champion', emoji: '🏆', min: 1500, color: 'var(--brand-amber)', line: 'Top of the class is in sight.' },
  { key: 'mastermind', name: 'Mastermind', emoji: '🧠', min: 3500, color: '#8b5cf6', line: 'Big ideas, bigger answers.' },
  { key: 'genius', name: 'Genius', emoji: '💡', min: 7000, color: '#e11d74', line: 'The brightest bulbs on Learnda.' },
];

export const HERO_LEVELS = [
  { key: 'sidekick', name: 'Sidekick', emoji: '🐝', min: 1, color: 'var(--brand-green)', line: 'Your first friend is on board!' },
  { key: 'rising', name: 'Rising Hero', emoji: '⚡', min: 2, color: 'var(--brand-blue)', line: 'Powers are growing.' },
  { key: 'super', name: 'Super Hero', emoji: '🦸', min: 5, color: 'var(--brand-orange)', line: 'A real hero of the hive.' },
  { key: 'mega', name: 'Mega Hero', emoji: '🚀', min: 10, color: '#8b5cf6', line: 'Bringing whole classes along.' },
  { key: 'legend', name: 'Legend', emoji: '👑', min: 20, color: 'var(--brand-amber)', line: 'Learnda royalty. Forever thanked.' },
];

/**
 * Where a value sits on a ladder: the current step (or null below the first),
 * the next one, and how far along the way to it (0–100).
 */
export function placeOnLadder(ladder, value) {
  const amount = Math.max(0, Number(value) || 0);
  let index = -1;
  ladder.forEach((step, i) => { if (amount >= step.min) index = i; });
  const current = index >= 0 ? ladder[index] : null;
  const next = ladder[index + 1] || null;
  const from = current ? current.min : 0;
  const percent = next ? Math.min(100, Math.round(((amount - from) / (next.min - from)) * 100)) : 100;
  return { current, next, percent, toNext: next ? next.min - amount : 0, index };
}

export const learnerTier = (xp) => placeOnLadder(LEARNER_TIERS, xp);
export const heroLevel = (friends) => placeOnLadder(HERO_LEVELS, friends);
