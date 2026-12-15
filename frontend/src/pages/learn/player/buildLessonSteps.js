// Turns a lesson payload into the ordered steps the lesson player walks
// through. Pure: no React, no network.
//
// School lessons (B1–SHS3): intro -> all teaching -> checks -> words -> recap -> finish.
// Questions from older imports have no reliable link to a teaching page.
// Kindergarten:              intro (grown-up note, gather things) -> one step
//   per activity -> finish (stickers and new words)
import { getLevelGroup } from '../../../constants/education.js';
import { learnerRecap } from '../../../utils/learnerRecap.js';
import { balancePuzzles } from '../../../components/interactives/balanceModel.js';

export const LESSON_FLOW_VERSION = 2;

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

// ---------- pictures ----------

/** The images to swipe through on a page: a single picture (the drawing) first, then a list (photos). */
const pictureList = (one, many) => [...(one ? [one] : []), ...(Array.isArray(many) ? many : [])].filter((p) => p?.image_url);

/** Each credited photo once, in lesson order, for the finish page's picture credits. */
const creditsFor = (pictures) => pictures
  .filter((p, i, all) => p?.credit && all.findIndex((q) => q.image_url === p.image_url) === i)
  .map(({ credit, credit_url: creditUrl, license_url: licenseUrl }) => ({ credit, creditUrl, licenseUrl }));

// ---------- school lessons ----------

/**
 * A hands-on step for a page that asks for one (chunk.interactive), or null.
 * { type: 'balance', title?, intro?, puzzles: [{ left: '2x + 3', right: '11', guess?: true | [n...] }] }
 */
function playStepFor(chunk, i) {
  const spec = chunk.interactive;
  if (!spec || typeof spec !== 'object') return null;
  if (spec.type === 'balance') {
    const puzzles = balancePuzzles(spec);
    if (!puzzles.length) return null;
    return { kind: 'play', id: `play_${chunk.id || i}`, widget: 'balance', puzzles,
      title: text(spec.title) || 'Keep the scale level', intro: text(spec.intro), heading: text(chunk.heading) };
  }
  return null;
}

const GROUP_BREAKERS = new Set(['UL', 'OL', 'TABLE', 'FIGURE', 'BLOCKQUOTE', 'PRE']);

/**
 * Splits a page's HTML into bite-sized parts the learner reveals one at a
 * time. A heading stays with what follows it, a short lead-in stays with its
 * list, and a tiny last bit joins the part before it.
 */
export function splitIntoParts(html) {
  if (typeof DOMParser === 'undefined') return [String(html)];
  const body = new DOMParser().parseFromString(String(html), 'text/html').body;
  const parts = [];
  let current = [];
  let length = 0;
  body.childNodes.forEach((node) => {
    if (node.nodeType === 3 && !node.nodeValue.trim()) return;
    const tag = node.nodeType === 1 ? node.tagName : 'P';
    current.push(node.nodeType === 1 ? node.outerHTML : `<p>${node.nodeValue}</p>`);
    length += text(node.textContent).length;
    if (/^H[1-6]$/.test(tag)) return;
    if (length >= 150 || GROUP_BREAKERS.has(tag)) {
      parts.push(current.join(''));
      current = [];
      length = 0;
    }
  });
  if (current.length) {
    if (parts.length && length < 70) parts[parts.length - 1] += current.join('');
    else parts.push(current.join(''));
  }
  return parts.length ? parts : [String(html)];
}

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
  const fromMeta = (lesson?.metadata?.summary_points || []).map(text).filter(Boolean).map(learnerRecap);
  if (fromMeta.length || !summaryChunk) return fromMeta;
  // Older imports: the list after "Remember:" in the summary chunk.
  const html = chunkHtml(summaryChunk);
  const at = html.search(/Remember:/i);
  return at < 0 ? [] : listItems(html.slice(at)).map((li) => li.text).filter(Boolean).map(learnerRecap);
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
  pages.forEach((chunk, i) => {
    // `illustration` may also name a code-drawn figure; `pictures` are the images to swipe through, drawing first.
    steps.push({ kind: 'read', id: chunk.id || `chunk_${i}`, heading: text(chunk.heading), html: chunkHtml(chunk), parts: splitIntoParts(chunkHtml(chunk)), illustration: chunk.illustration || null, pictures: pictureList(chunk.illustration, chunk.illustrations), page: i + 1, pages: pages.length });
    const play = playStepFor(chunk, i);
    if (play) steps.push(play);
  });
  // Imported questions have no reliable link to a teaching page. Teach the
  // whole lesson first rather than guessing which page prepares each answer.
  if (pages.length) exercises.forEach((exercise, j) => steps.push({
    kind: 'check', id: exercise.id, exercise, number: j + 1, total: exercises.length,
    context: { heading: text(lesson.title), html: pages.map(chunkHtml).join('') },
  }));
  if (terms.length) steps.push({ kind: 'words', terms });
  if (points.length) steps.push({ kind: 'recap', points });
  steps.push({ kind: 'finish', credits: creditsFor(steps.flatMap((s) => s.pictures || [])) });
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
  const story = chunks.find((c) => /^our story$/i.test(text(c.heading)));
  const teaching = chunks.find((c) => /^let us find out$/i.test(text(c.heading)));
  const home = chunks.find((c) => /^try it in your day$/i.test(text(c.heading)));
  const activities = chunks
    .filter((c) => ![note, story, teaching, home].includes(c) && !/^new words$/i.test(text(c.heading)))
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
  return { note_for_adult: note ? htmlToText(chunkHtml(note)) : '',
    story_opening: story ? htmlToText(chunkHtml(story)) : '',
    teaching: teaching ? teaching.paragraphs.map((p) => htmlToText(p.body_html || '')).filter(Boolean) : [],
    home_connection: home ? htmlToText(chunkHtml(home)) : '', activities };
}

function kgSteps(lesson) {
  const kg = lesson?.metadata?.kg?.activities?.length ? lesson.metadata.kg : kgFromChunks(lesson);
  const materials = [...new Set(kg.activities.flatMap((a) => a.materials || []))];
  const activities = kg.activities.map((a) => ({ ...a, illustrations: pictureList(a.illustration, a.illustrations) }));
  const storyPictures = pictureList(kg.story_illustration, kg.story_illustrations);
  const homePictures = pictureList(null, kg.home_illustrations);
  // Every credited photo in the lesson, listed once on the finish page for the grown-up.
  const credits = creditsFor([...storyPictures, ...activities.flatMap((a) => a.illustrations), ...homePictures]);
  const steps = [{ kind: 'kg-intro', note: kg.note_for_adult, story: kg.story_opening || '', teaching: kg.teaching || [], materials, pictures: storyPictures }];
  activities.forEach((activity, i) => steps.push({ kind: 'activity', id: `activity_${i}`, activity, number: i + 1, total: activities.length }));
  steps.push({ kind: 'kg-finish', homeConnection: kg.home_connection || '', homePictures, credits, words: (lesson?.metadata?.new_words || []).map(text).filter(Boolean) });
  return steps;
}

export function buildLessonSteps(lesson) {
  return lessonLevel(lesson) === 'kg' ? kgSteps(lesson) : schoolSteps(lesson);
}

/** Stars for one check: 3 on the first try, 1 on the second, none after. */
export const starsForTries = (tries, correct) => (!correct ? 0 : tries <= 1 ? 3 : tries === 2 ? 1 : 0);
