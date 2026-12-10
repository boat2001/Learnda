// Friendly bits for the Past Questions and Files cards: a subject emoji, a
// colour per resource type, and a short detail line pulled from the title.

const SUBJECT_EMOJI = [
  [/home econ/i, '🍲'],
  [/math/i, '🔢'],
  [/english|literature|reading/i, '📖'],
  [/physics/i, '⚛️'],
  [/chemistry/i, '⚗️'],
  [/biology|biomedical/i, '🧬'],
  [/agri/i, '🌱'],
  [/science/i, '🔬'],
  [/geograph/i, '🗺️'],
  [/history/i, '🏛️'],
  [/social|our world|government/i, '🌍'],
  [/relig|moral/i, '🙏'],
  [/robot/i, '🤖'],
  [/comput|ict/i, '💻'],
  [/french|arabic|ghanaian|language/i, '💬'],
  [/perform|music/i, '🎭'],
  [/art|design|creative/i, '🎨'],
  [/physical/i, '⚽'],
  [/econom|account|business/i, '💼'],
  [/aviation|aerospace/i, '✈️'],
  [/tech|engineer|manufactur/i, '🛠️'],
];

export const subjectEmoji = (course = '') => SUBJECT_EMOJI.find(([pattern]) => pattern.test(course))?.[1] || '📄';

export const CATEGORY_EMOJI = {
  'past-exams': '📝',
  'answers-solutions': '✅',
  'past-quizzes': '🎯',
  'course-outlines': '🗺️',
  'learning-materials': '📘',
  'teaching-guides': '🧑‍🏫',
  'examiner-reports': '🔎',
};

/** Card icon by resource type, now that the subject is the section heading. */
export const CATEGORY_ICON = {
  exam: '📝', marking_scheme: '✅', worked_solutions: '💡', sample_questions: '🎯',
  quiz_internal: '🎯', quiz_external: '🎯', course_outline: '🗺️', curriculum_policy: '📜',
  learning_material: '📘', course_notes: '🗒️', teacher_guide: '🧑‍🏫', examiner_report: '🔎', exam_guide: '🧭',
};

const CLASS_PART = /^(KG|B|P|JHS|SHS)\s?\d(\s?[-–]\s?(KG|B|P|JHS|SHS)?\s?\d)?$/i;
const TYPE_PART = /^(syllabus|marking scheme|learning material|teaching guide|teacher edition|sample questions|examiner report|questions and answers|past (exam )?paper)$/i;

/** What is left of a title once the class, subject, exam, year and type are taken out ("Set 1", "Ga"). */
export function cardDetail(file, label = '') {
  const title = String(file.title || '');
  const course = String(file.course || '').toLowerCase();
  const parts = title.split(/\s+-\s+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return '';
  const rest = parts.filter((part) => {
    const lower = part.toLowerCase();
    return !CLASS_PART.test(part)
      && lower !== course && !course.startsWith(lower) && !lower.endsWith(course)
      && lower !== String(file.exam_series || '').toLowerCase()
      && part !== String(file.year || '')
      && lower !== label.toLowerCase()
      && !TYPE_PART.test(part);
  });
  return rest.join(' · ');
}

/**
 * "National Council for Curriculum and Assessment (NaCCA)" → "NaCCA";
 * "Ministry of Education curriculum resources (JHS)" → "Ministry of Education".
 */
export function shortPublisher(name = '') {
  const match = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(name);
  if (!match) return name;
  const [, before, inside] = match;
  return /^[A-Z][A-Za-z]{2,}[A-Z][A-Za-z]*( Ghana)?$/.test(inside) ? inside : before.replace(/\s+curriculum resources$/i, '');
}

// Kinds that are dated by their exam sitting; the rest (syllabuses, guides,
// notes) are the same document whatever year a site filed them under.
const DATED = new Set(['exam', 'marking_scheme', 'worked_solutions', 'examiner_report']);
const squash = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * What a file *is*, so copies from different sites collapse into one:
 * subject, kind, classes and sitting year, plus any detail such as "Set 1"
 * or "Paper 2". A file we can't describe falls back to its own title.
 */
export function duplicateKey(file, label = '') {
  const detail = cardDetail(file, label);
  const year = DATED.has(file.category) ? file.year || '' : '';
  if (!file.course || (DATED.has(file.category) && !year && !detail)) return `title:${squash(file.title || file.file_name)}|${year}`;
  // No exam name: some sites leave it off, and the class already tells BECE from WASSCE.
  return [squash(file.course), file.category, year, squash(detail), classSpan(file)].join('|');
}

/** The classes a file is for: "JHS 1–3", "Basic 4–6", "SHS 2". */
export function classSpan(file) {
  const levels = (file.class_levels?.length ? file.class_levels : [file.level]).filter(Boolean);
  if (!levels.length) return '';
  const split = (code) => /^([A-Z]+?)(\d+)$/.exec(String(code)) || [code, String(code), ''];
  const [, stage, first] = split(levels[0]);
  const [, lastStage, last] = split(levels[levels.length - 1]);
  const name = { B: 'Basic', KG: 'KG', JHS: 'JHS', SHS: 'SHS' }[stage] || stage;
  if (levels.length === 1 || !last) return `${name} ${first}`.trim();
  return lastStage === stage ? `${name} ${first}–${last}` : `${name} ${first} – ${lastStage} ${last}`;
}

const classCode = (code) => String(code || '').toUpperCase().replace(/\s+/g, '');

/** Whether a file is meant for `classLevel` (a syllabus for JHS 1–3 counts for JHS 3). */
export function isForClass(file, classLevel) {
  const target = classCode(classLevel);
  if (!target) return false;
  const levels = file.class_levels?.length ? file.class_levels : [file.level];
  return levels.some((level) => classCode(level) === target);
}

/** The subject key used for Learn's subject pictures and colours. */
export function subjectSlug(file) {
  if (file.subject_slug && file.subject_slug !== '_general') return file.subject_slug;
  return String(file.course || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
