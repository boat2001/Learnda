// Turns a lesson payload into the ordered steps the lesson player walks
// through. Pure: no React, no network.
//
// School lessons (B1–SHS3):  intro -> read/check pages -> key words -> recap -> finish
//   Each exercise is placed after the page it checks, spread evenly so a
//   learner never reads more than one page without trying something.
// Kindergarten:              intro (grown-up note, gather things) -> one step
//   per activity -> finish (stickers and new words)
import { getLevelGroup } from '../../../constants/education';

const SUMMARY_HEADING = /^key words and summary$/i;

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

const htmlToText = (html) => {
  if (typeof DOMParser === 'undefined') return text(String(html).replace(/<[^>]+>/g, ' '));
  return text(new DOMParser().parseFromString(String(html), 'text/html').body.textContent);
};

const chunkHtml = (chunk) => (chunk.paragraphs || []).map((p) => p.body_html || '').join('');

/** List items of every <ul>/<ol> in an HTML fragment, as text. */
const listItems = (html) => {
  if (typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return [...doc.querySelectorAll('li')].map((li) => ({ text: text(li.textContent), strong: text(li.querySelector('strong')?.textContent) }));
};

export function lessonLevel(lesson) {
  const code = lesson?.metadata?.class_level_code || lesson?.class_level_code || lesson?.level || '';
  const group = getLevelGroup(String(code).toUpperCase());
  if (group === 'KINDERGARTEN') return 'kg';
  if (group === 'PRIMARY') return 'primary';
  if (group === 'SHS') return 'shs';
  return 'jhs';
}

// ---------- school lessons ----------

function keyTermsOf(lesson, summaryChunk) {
  const fromMeta = (lesson?.metadata?.key_terms || [])
    .map((k) => ({ term: text(k.term), meaning: text(k.meaning) }))
    .filter((k) => k.term && k.meaning);
  if (fromMeta.length || !summaryChunk) return fromMeta;
  // Older imports: "<li><strong>term</strong>: meaning</li>" in the summary chunk.
  return listItems(chunkHtml(summaryChunk))
    .filter((li) => li.strong)
    .map((li) => ({ term: li.strong, meaning: text(li.text.slice(li.strong.length).replace(/^\s*:\s*/, '')) }));
}

function summaryPointsOf(lesson, summaryChunk) {
  const fromMeta = (lesson?.metadata?.summary_points || []).map(text).filter(Boolean);
  if (fromMeta.length || !summaryChunk) return fromMeta;
  // Older imports: the list after "Remember:" in the summary chunk.
  const html = chunkHtml(summaryChunk);
  const at = html.search(/Remember:/i);
  return at < 0 ? [] : listItems(html.slice(at)).map((li) => li.text).filter(Boolean);
}

function exercisesOf(lesson) {
  return (Array.isArray(lesson?.exercises) ? lesson.exercises : [])
    .map((ex, i) => ({
      id: ex.id || `exercise-${i + 1}`,
      type: ex.type === 'true_false' || ex.type === 'short_answer' ? ex.type : 'multiple_choice',
      prompt: text(ex.prompt),
      options: (ex.options || []).map(text).filter(Boolean),
      correctAnswer: text(ex.correctAnswer || ex.answer),
      explanation: text(ex.explanation),
    }))
    .filter((ex) => ex.prompt && ex.correctAnswer);
}

function schoolSteps(lesson) {
  const chunks = lesson?.lesson_document?.chunks || [];
  const summaryChunk = chunks.find((c) => SUMMARY_HEADING.test(text(c.heading)));
  const pages = chunks.filter((c) => c !== summaryChunk && chunkHtml(c).trim());
  const exercises = exercisesOf(lesson);
  const terms = keyTermsOf(lesson, summaryChunk);
  const points = summaryPointsOf(lesson, summaryChunk);

  const steps = [{ kind: 'intro' }];
  const after = pages.map(() => []);
  exercises.forEach((ex, j) => {
    const at = pages.length ? Math.min(pages.length - 1, Math.floor((j * pages.length) / exercises.length)) : 0;
    if (after[at]) after[at].push(ex);
  });
  let checkNumber = 0;
  pages.forEach((chunk, i) => {
    steps.push({ kind: 'read', id: chunk.id || `chunk_${i}`, heading: text(chunk.heading), html: chunkHtml(chunk), illustration: chunk.illustration || null, page: i + 1, pages: pages.length });
    after[i].forEach((exercise) => {
      checkNumber += 1;
      steps.push({ kind: 'check', id: exercise.id, exercise, number: checkNumber, total: exercises.length });
    });
  });
  if (!pages.length) exercises.forEach((exercise, j) => steps.push({ kind: 'check', id: exercise.id, exercise, number: j + 1, total: exercises.length }));
  if (terms.length) steps.push({ kind: 'words', terms });
  if (points.length) steps.push({ kind: 'recap', points });
  steps.push({ kind: 'finish' });
  return steps;
}

// ---------- kindergarten ----------

const AREA_BY_LABEL = {
  'language and literacy': 'language_literacy',
  numeracy: 'numeracy',
  'creative arts': 'creative_arts',
  'our world, our people': 'our_world_our_people',
};

/** Fallback for KG lessons imported before metadata.kg existed: read the activity HTML. */
function kgFromChunks(lesson) {
  const chunks = lesson?.lesson_document?.chunks || [];
  const note = chunks.find((c) => /^for the adult$/i.test(text(c.heading)));
  const activities = chunks
    .filter((c) => c !== note && !/^new words$/i.test(text(c.heading)))
    .map((c) => {
      if (typeof DOMParser === 'undefined') return null;
      const doc = new DOMParser().parseFromString(chunkHtml(c), 'text/html');
      const ems = [...doc.querySelectorAll('p > em')];
      const area = AREA_BY_LABEL[text(ems[0]?.textContent).toLowerCase()] || 'our_world_our_people';
      const needs = [...doc.querySelectorAll('p')].find((p) => /^you need:/i.test(text(p.textContent)));
      const songEm = ems.length > 1 ? ems[ems.length - 1] : null;
      return {
        heading: text(c.heading),
        learning_area: area,
        materials: needs ? text(needs.textContent).replace(/^you need:\s*/i, '').split(/,\s*/).filter(Boolean) : [],
        steps: [...doc.querySelectorAll('li')].map((li) => text(li.textContent)).filter(Boolean),
        song_lines: songEm ? songEm.innerHTML.split(/<br\s*\/?>/i).map(htmlToText).filter(Boolean) : [],
      };
    })
    .filter(Boolean);
  return { note_for_adult: note ? htmlToText(chunkHtml(note)) : '', activities };
}

function kgSteps(lesson) {
  const kg = lesson?.metadata?.kg?.activities?.length ? lesson.metadata.kg : kgFromChunks(lesson);
  const materials = [...new Set(kg.activities.flatMap((a) => a.materials || []))];
  const steps = [{ kind: 'kg-intro', note: kg.note_for_adult, materials }];
  kg.activities.forEach((activity, i) => steps.push({ kind: 'activity', id: `activity_${i}`, activity, number: i + 1, total: kg.activities.length }));
  steps.push({ kind: 'kg-finish', words: (lesson?.metadata?.new_words || []).map(text).filter(Boolean) });
  return steps;
}

export function buildLessonSteps(lesson) {
  return lessonLevel(lesson) === 'kg' ? kgSteps(lesson) : schoolSteps(lesson);
}

/** Stars for one check: 3 on the first try, 1 on the second, none after. */
export const starsForTries = (tries, correct) => (!correct ? 0 : tries <= 1 ? 3 : tries === 2 ? 1 : 0);
