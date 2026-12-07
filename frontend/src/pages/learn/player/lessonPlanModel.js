// Builds a lesson plan in the layout Ghanaian teachers use for the
// standards-based curriculum: header fields, then a three-phase table
// (Starter, Main, Plenary/Reflection) with learner activities and resources.
// Pure: no React, no network. The page, the PDF and the Word file all render
// this one model, so they always match.
//
// Only the layout follows the national template. Every sentence here is
// Learnda's own or comes from our lesson; curriculum wording is not copied.
// Fields we have no source for (week ending, day, class size) stay blank for
// the teacher to fill in; we never guess a teaching week.
import { buildLessonSteps, lessonLevel } from './buildLessonSteps';
import { lessonSchedule } from '../lessonSchedule';

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
// "1. Number" -> "Number"
const unnumbered = (value) => text(value).replace(/^\d+(\.\d+)*\.?\s+/, '');

// The six core competencies of the national curriculum, by name only.
const COMPETENCIES = {
  CP: 'Critical thinking and problem solving',
  CI: 'Creativity and innovation',
  CC: 'Communication and collaboration',
  CG: 'Cultural identity and global citizenship',
  PL: 'Personal development and leadership',
  DL: 'Digital literacy',
};

const SUBJECT_COMPETENCIES = [
  [/math/, ['CP', 'CC']],
  [/science|integrated/, ['CP', 'CI']],
  [/english|literacy|language|french|reading/, ['CC', 'CG']],
  [/computing|ict|digital/, ['DL', 'CP']],
  [/creative|arts|design/, ['CI', 'CC']],
  [/religious|rme|moral/, ['PL', 'CG']],
  [/history|social|our_world|owop|citizenship|geography/, ['CG', 'CC']],
  [/physical|pe\b|health/, ['PL', 'CC']],
];

const SUBJECT_RESOURCES = [
  [/math/, ['Counters or bottle tops', 'Number cards', 'Chalkboard or whiteboard']],
  [/science|integrated/, ['Real objects from the topic', 'Pictures or charts', 'Notebook for observations']],
  [/english|literacy|reading|language|french/, ['Word cards', 'A short reading text', 'Chalkboard or whiteboard']],
  [/computing|ict|digital/, ['A computer, tablet or phone', 'Pictures of the devices discussed']],
  [/creative|arts|design/, ['Drawing paper and crayons', 'Local materials for making']],
  [/history|social|our_world|owop|religious|rme|moral/, ['Pictures or a story from the community', 'Chalkboard or whiteboard']],
];

const pick = (table, slug, fallback) => (table.find(([re]) => re.test(slug)) || [null, fallback])[1];

// Suggested phase times for one class period.
function periodFor(level) {
  if (level === 'kg') return { total: 30, starter: 5, main: 20, plenary: 5 };
  return { total: 60, starter: 10, main: 40, plenary: 10 };
}

function schoolPhases(lesson, steps, title) {
  const objectives = (lesson.objectives || lesson.metadata?.objectives || []).map(text).filter(Boolean);
  const checks = steps.filter((s) => s.kind === 'check').map((s) => s.exercise);
  const words = steps.find((s) => s.kind === 'words')?.terms || [];
  const points = steps.find((s) => s.kind === 'recap')?.points || [];
  // Most checks stay with the part they test; the last two close the lesson.
  const exit = checks.length > 2 ? checks.slice(-2) : [];
  const exitIds = new Set(exit.map((ex) => ex.id));
  const ask = (ex) => (ex.type === 'true_false' ? `True or false: ${ex.prompt}` : ex.prompt);

  const starter = [
    `Learners share what they already know about ${title.toLowerCase()} and give an example from home or school.`,
    objectives[0] ? `Teacher tells learners today's goal: ${objectives[0].replace(/\.$/, '')}.` : null,
    words.length ? `Introduce the key words: ${words.slice(0, 4).map((w) => w.term).join(', ')}.` : null,
  ].filter(Boolean);

  const main = [];
  steps.forEach((s) => {
    if (s.kind === 'read') main.push(`${s.heading || `Part ${s.page}`}: learners explore this part together, discuss it in pairs and explain it in their own words.`);
    if (s.kind === 'check' && !exitIds.has(s.exercise.id)) main.push(`Check: ${ask(s.exercise)}`);
  });
  if (!main.length) main.push('Learners work through the lesson together and explain each idea in their own words.');

  const plenary = [
    ...points.slice(0, 3).map((p) => `Learners recap: ${p}`),
    ...exit.map((ex) => `Exit question: ${ask(ex)}`),
    'Learners say one thing they learned and one question they still have.',
  ];
  return { starter, main, plenary };
}

function kgPhases(steps) {
  const intro = steps.find((s) => s.kind === 'kg-intro') || {};
  const activities = steps.filter((s) => s.kind === 'activity').map((s) => s.activity);
  const words = steps.find((s) => s.kind === 'kg-finish')?.words || [];
  const song = activities.find((a) => a.song_lines?.length);
  const starter = [
    song ? `Sing together: "${song.song_lines[0]}"` : 'Learners sit in a circle and greet one another by name.',
    intro.note ? text(intro.note) : null,
  ].filter(Boolean);
  const main = activities.map((a) => `${a.heading}: ${(a.steps || []).slice(0, 3).join(' ')}`.trim());
  const plenary = [
    words.length ? `Say the new words together: ${words.join(', ')}.` : null,
    'Learners show or tell a friend what they did today.',
  ].filter(Boolean);
  return { starter, main, plenary, materials: intro.materials || [] };
}

export function buildLessonPlan(lesson, { lessonNumber, lessonCount, subjectName, className } = {}) {
  const meta = lesson?.metadata || {};
  const level = lessonLevel(lesson);
  const steps = buildLessonSteps(lesson);
  const schedule = lessonSchedule(lesson);
  const slug = String(meta.subject_slug || '').toLowerCase();
  const title = text(lesson.title);
  const period = periodFor(level);
  const phases = level === 'kg' ? kgPhases(steps) : schoolPhases(lesson, steps, title);

  const objectives = (lesson.objectives || meta.objectives || []).map(text).filter(Boolean);
  const keyWords = level === 'kg'
    ? (meta.new_words || []).map(text).filter(Boolean)
    : (steps.find((s) => s.kind === 'words')?.terms || []).map((w) => w.term);
  const resources = [...new Set([
    ...(phases.materials || []),
    ...pick(SUBJECT_RESOURCES, slug, ['Chalkboard or whiteboard', 'Pictures or real objects']),
    'This Learnda lesson on a phone, tablet or projector',
  ])];
  const references = (meta.curriculum_references || [])
    .filter((r) => r && /^https?:\/\//i.test(r.url || ''))
    .map((r) => ({ title: text(r.title) || r.url, url: r.url }));
  const indicators = (meta.indicator_codes || []).map(text).filter(Boolean);

  const header = [
    ['Week ending', ''],
    ['Day', ''],
    ['Subject', text(subjectName || meta.subject_name)],
    ['Duration', `${period.total} minutes`],
    ['Strand', unnumbered(meta.strand)],
    ['Sub-strand', unnumbered(meta.sub_strand)],
    ['Class', text(className || meta.class_level_code)],
    ['Class size', ''],
    ['Term', schedule.term || text(meta.term)],
    ['Lesson', lessonNumber ? (lessonCount ? `${lessonNumber} of ${lessonCount}` : String(lessonNumber)) : ''],
    ['Content standard', text(meta.content_standard_code)],
    ['Indicator(s)', indicators.join(', ')],
  ];

  return {
    title,
    header,
    performanceIndicator: objectives.length
      ? objectives.map((o) => `Learners can ${o.charAt(0).toLowerCase()}${o.slice(1).replace(/\.$/, '')}.`)
      : [`Learners can explain the main ideas of ${title.toLowerCase()}.`],
    competencies: pick(SUBJECT_COMPETENCIES, slug, ['CC', 'CP']).map((code) => `${COMPETENCIES[code]} (${code})`),
    keyWords,
    resources,
    references,
    phases: [
      { name: 'Phase 1: Starter', minutes: period.starter, purpose: 'Preparing learners for the lesson', activities: phases.starter, resources: keyWords.length ? ['Word cards'] : [] },
      { name: 'Phase 2: Main', minutes: period.main, purpose: 'New learning, with checks along the way', activities: phases.main, resources: resources.slice(0, 3) },
      { name: 'Phase 3: Plenary / Reflection', minutes: period.plenary, purpose: 'Learners reflect on what they learned', activities: phases.plenary, resources: [] },
    ],
    scheduleVerified: schedule.verified,
    scheduleSource: schedule.source,
  };
}

export const planFileName = (plan, header) => {
  const cls = header.find(([k]) => k === 'Class')?.[1] || '';
  return `Lesson plan - ${cls ? `${cls} - ` : ''}${plan.title}`.replace(/[\\/:*?"<>|]+/g, '').slice(0, 120);
};
