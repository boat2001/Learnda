// Words for the contribution wall and appeal, kept in one place.
//
// The model: Learnda is free to learn, and running it costs money every month.
// Paid plans (Essential, Plus, Premium) let families who are able to share
// those costs, and they unlock more in return.
//
// Learnda's learners are children, so the appeal speaks to the parent or
// guardian. It never asks the child for money, and it never suggests that
// learning stops if they do not pay: lessons and topic quizzes stay free.

export const APPEAL = {
  eyebrow: 'For parents and guardians',
  heading: 'Help keep Learnda free for every learner',
  paragraphs: [
    'Learnda is built in Ghana by a small team. Running it costs money every month: servers and data to deliver lessons, and teachers to write and check new lessons for every class from KG1 to SHS3.',
    'Lessons and topic quizzes will always be free. Paid plans let families who are able to share these running costs, and they give your child more to practise with.',
  ],
  costs: [
    { label: 'Servers and data', detail: 'so lessons load quickly, even on mobile data' },
    { label: 'New lessons', detail: 'written and checked by teachers, class by class' },
    { label: 'Past-paper practice', detail: 'BECE- and WASSCE-style questions with worked answers' },
  ],
  benefits: [
    'Unlimited past-paper practice',
    'Premium lessons and revision packs',
    'More resource downloads',
    'You help a learner who cannot pay keep learning',
  ],
};

const formatReset = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
};

/**
 * Headline and supporting line for each reason the wall can appear.
 *  - paper_limit: a Free Learner used this week's past papers (server 402)
 *  - premium:     content marked premium (server 403)
 *  - guest_paper: a guest wants a second paper; a free account is enough
 *  - appeal:      the occasional, dismissible "please chip in" message
 */
export const getWallCopy = (reason, allowance = null) => {
  switch (reason) {
    case 'paper_limit': {
      const limit = allowance?.limit ?? 3;
      const reset = formatReset(allowance?.resets_at);
      return {
        title: "You've used this week's free past papers",
        sub: `Free accounts get ${limit} past papers every 7 days${reset ? `, and another opens on ${reset}` : ''}. Lessons and topic quizzes stay free. Any paid plan unlocks every paper.`,
        needsAccountOnly: false,
      };
    }
    case 'premium':
      return {
        title: 'This one is part of the paid plans',
        sub: 'Premium lessons help pay for the free ones. Every other lesson and topic quiz stays free.',
        needsAccountOnly: false,
      };
    case 'guest_paper':
      return {
        title: 'Make a free account to keep practising papers',
        sub: 'Your first past paper was on us. A free account gives you 3 past papers every week, and saves your scores, streak and stars.',
        needsAccountOnly: true,
      };
    default:
      return {
        title: APPEAL.heading,
        sub: 'Essential starts at GH₵10 a month. Every plan helps, and every plan unlocks more.',
        needsAccountOnly: false,
      };
  }
};

/** Open the contribution wall from anywhere. */
export const openContributionWall = (detail = {}) => {
  window.dispatchEvent(new CustomEvent('openContributionModal', { detail }));
};
