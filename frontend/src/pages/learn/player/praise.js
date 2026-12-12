// The praise for a right answer. The answer feedback shows it and the
// progress-bar Bee says it, so both always say the same thing.
// A fixed set of sentences, so the Bee's voice for each is cached after the
// first time it is played.

const PRAISE_FIRST = ['Well done!', 'Spot on.', 'Exactly right.', "You've got it.", 'Good thinking.', 'Correct!', 'Sharp!', 'Ayekoo!'];
const PRAISE_SECOND = ['Got there!', 'Yes, that one.', 'Second time right.', 'Now you have it.'];

const pick = (list, seed) => list[Math.abs(seed) % list.length];

/** Praise for getting `step` right on try number `tries`. */
export function praiseFor(step, tries) {
  const number = Number(step?.number) || 0;
  const promptLength = String(step?.exercise?.prompt || '').length;
  return tries === 1 ? pick(PRAISE_FIRST, number + promptLength) : pick(PRAISE_SECOND, number);
}
