// The one place that knows Learnda's payment plans: their names, prices,
// wording and what each gives. Every plan screen (the public Payment plans
// page, upgrade and checkout, feature locks, account menus) reads from here.
//
// Plans, from the founders' Learnda Vision document (December 8 pricing):
//   Open (free) · Essential GH₵10 · Plus GH₵50 · Premium GH₵100 a month.
//   Pay ahead: 3 or 6 months at 90%; a year costs ten months.
//
// The free plan is stored as "Basic Student" in the database; that name never
// changes (the server and older accounts depend on it). The paid plans are
// stored under their own names. "Serious Student" and "Master Student" are the
// old Helper and Hero plans, kept only so an old account still reads right.

export const FREE_PLAN = 'Basic Student';

export const PLAN_CATALOG = [
  {
    name: 'Basic Student',
    displayName: 'Open',
    key: 'open',
    rank: 1,
    price: 0,
    tagline: 'Start learning, free',
    description: 'Selected lessons, practice and games, free for as long as you like.',
    ctaLabel: 'Start free',
    color: '#3e7fdd',
    lead: 'Free, with no time limit:',
    perks: ['Selected lessons', 'Practice', 'Games', 'Your progress is saved'],
  },
  {
    name: 'Essential',
    displayName: 'Essential',
    key: 'essential',
    rank: 2,
    price: 10,
    tagline: 'Your whole class, covered',
    description: 'Every published lesson for your class, with practice, mock exams and offline access.',
    ctaLabel: 'Get Essential',
    color: '#159ba4',
    lead: 'Everything in Open, plus:',
    perks: [
      'All published lessons for your class',
      'Core practice and standard mock exams',
      'Basic offline access',
      'Progress for parents, when available',
    ],
  },
  {
    name: 'Plus',
    displayName: 'Plus',
    key: 'plus',
    rank: 3,
    price: 50,
    popular: true,
    tagline: 'Learn more ways, go further',
    description: 'Essential, plus videos, a study plan, detailed reports, AI help and bigger offline packs.',
    ctaLabel: 'Get Plus',
    color: '#73a24b',
    lead: 'Everything in Essential, plus:',
    perks: ['Videos, where available', 'A study plan', 'Detailed progress reports', 'AI help, within limits', 'Bigger offline packs'],
  },
  {
    name: 'Premium',
    displayName: 'Premium',
    key: 'premium',
    rank: 4,
    price: 100,
    tagline: 'Everything, ready for exams',
    description: 'Plus, with more AI help, enrichment, exam readiness reports and workshops.',
    ctaLabel: 'Get Premium',
    color: '#fab82c',
    lead: 'Everything in Plus, plus:',
    perks: ['More AI help', 'Enrichment', 'Exam readiness reports', 'Workshops, when offered'],
  },
];

// The old plans, read-only: shown right for an account still on one.
const LEGACY_PLANS = [
  { name: 'Serious Student', displayName: 'Helper', key: 'helper', rank: 2, price: 5, color: '#159ba4', tagline: 'Older plan', description: 'An older Learnda plan.', ctaLabel: 'Keep this plan', perks: [] },
  { name: 'Master Student', displayName: 'Hero', key: 'hero', rank: 3, price: 10, color: '#fab82c', tagline: 'Older plan', description: 'An older Learnda plan.', ctaLabel: 'Keep this plan', perks: [] },
];

const ALL_PLANS = [...PLAN_CATALOG, ...LEGACY_PLANS];
const squash = (value) => String(value || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

/** The plan for any spelling: database name, shown name or URL key. */
export const findPlan = (value) => {
  const wanted = squash(value);
  if (!wanted) return null;
  return ALL_PLANS.find((plan) => [plan.name, plan.displayName, plan.key].some((v) => squash(v) === wanted)) || null;
};

export const BACKEND_TO_DISPLAY = Object.fromEntries(ALL_PLANS.map((plan) => [plan.name, plan.displayName]));

export const toDisplayName = (backendName) =>
  findPlan(backendName)?.displayName || String(backendName || '');

/** Wording and colour for a plan; the free plan's when the plan is unknown. */
export const getPlanCopy = (backendName) => findPlan(backendName) || PLAN_CATALOG[0];

// Kept for older imports: the same wording, keyed by database name.
export const PLAN_COPY = Object.fromEntries(ALL_PLANS.map((plan) => [plan.name, plan]));

/** True for any paid plan (current or old), by any spelling. */
export const isPaidPlanName = (value) => {
  const plan = findPlan(value);
  return Boolean(plan && plan.price > 0);
};

/** The plan to suggest when something is locked: the first paid one. */
export const ENTRY_PAID_PLAN = 'Essential';

// How long people can pay for at once, and what it costs: 3 or 6 months at
// 90%, a year for the price of ten months. The server charges the same.
export const BILLING_DURATIONS = [
  { months: 1, label: '1 month' },
  { months: 3, label: '3 months', note: 'Save 10%' },
  { months: 6, label: '6 months', note: 'Save 10%' },
  { months: 12, label: '1 year', note: '2 months free' },
];

export const priceForMonths = (monthlyPrice, months) => {
  const monthly = Number(monthlyPrice) || 0;
  const count = Math.max(1, Number(months) || 1);
  let total = monthly * count;
  if (count === 12) total = monthly * 10;
  else if (count === 3 || count === 6) total = monthly * count * 0.9;
  return Math.round(total * 100) / 100;
};

export const formatCedis = (value) => {
  const amount = Number(value) || 0;
  return `GH₵${Number.isInteger(amount) ? amount : amount.toFixed(2).replace(/\.?0+$/, '')}`;
};
