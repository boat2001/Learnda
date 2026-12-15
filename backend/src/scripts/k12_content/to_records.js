'use strict';
/**
 * Maps a generated draft (generate_k12_content.js) onto Lesson and TextItem
 * fields. Pure: no database access, so the mapping can be tested directly.
 *
 * Arena items become ArenaItem rows (arenaRecords). Short answers too long to
 * type in a timed round are left out.
 */
const {
  safeText,
  toSlug,
  buildLessonDocument,
  countLessonWords,
  firstLessonExcerpt,
  normalizeLessonExercises,
  normalizePracticeOutput,
  normalizePictures: pictures,
} = require('../import_pipeline/content_builders');
const { ROUNDS, isPlayable } = require('../../services/arena/engine');

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LEARNING_AREA_NAMES = {
  language_literacy: 'Language and literacy',
  numeracy: 'Numeracy',
  creative_arts: 'Creative arts',
  our_world_our_people: 'Our world, our people',
};

// Key terms and summary points close the lesson as a final chunk.
function summaryChunk(lesson) {
  const paragraphs = [];
  if (lesson.key_terms?.length) {
    paragraphs.push(`<ul>${lesson.key_terms.map((k) => `<li><strong>${k.term}</strong>: ${k.meaning}</li>`).join('')}</ul>`);
  }
  if (lesson.summary_points?.length) {
    paragraphs.push(`<p><strong>Remember:</strong></p><ul>${lesson.summary_points.map((point) => `<li>${point}</li>`).join('')}</ul>`);
  }
  return paragraphs.length ? { heading: 'Key words and summary', paragraphs } : null;
}

// KG activities become lesson chunks for the adult to follow. KG text is plain
// (not HTML), so it is escaped.
function kgChunks(lesson) {
  const chunks = [{ heading: 'For the adult', paragraphs: [`<p>${escapeHtml(lesson.note_for_adult)}</p>`] }];
  if (lesson.story_opening) chunks.push({ heading: 'Our story', paragraphs: [`<p>${escapeHtml(lesson.story_opening)}</p>`] });
  if (lesson.teaching?.length) chunks.push({ heading: 'Let us find out', paragraphs: lesson.teaching.map((line) => `<p>${escapeHtml(line)}</p>`) });
  for (const activity of lesson.activities) {
    const paragraphs = [`<p><em>${escapeHtml(LEARNING_AREA_NAMES[activity.learning_area] || activity.learning_area)}</em></p>`];
    if (activity.materials.length) paragraphs.push(`<p><strong>You need:</strong> ${activity.materials.map(escapeHtml).join(', ')}</p>`);
    paragraphs.push(`<ol>${activity.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>`);
    if (safeText(activity.song_or_rhyme)) {
      paragraphs.push(`<p><em>${escapeHtml(activity.song_or_rhyme.trim()).replace(/\r?\n/g, '<br>')}</em></p>`);
    }
    chunks.push({ heading: activity.heading, paragraphs });
  }
  if (lesson.home_connection) chunks.push({ heading: 'Try it in your day', paragraphs: [`<p>${escapeHtml(lesson.home_connection)}</p>`] });
  if (lesson.new_words.length) chunks.push({ heading: 'New words', paragraphs: [`<p>${lesson.new_words.map(escapeHtml).join(', ')}</p>`] });
  return chunks;
}

function kgStructure(lesson) {
  return {
    note_for_adult: safeText(lesson.note_for_adult),
    story_opening: safeText(lesson.story_opening),
    teaching: (lesson.teaching || []).map(safeText).filter(Boolean),
    home_connection: safeText(lesson.home_connection),
    // Pictures are optional: a stack for the story, each activity and the home idea.
    story_illustrations: pictures(lesson.story_illustration, lesson.story_illustrations || []),
    home_illustrations: pictures(lesson.home_illustrations || []),
    activities: lesson.activities.map((activity) => ({
      heading: safeText(activity.heading),
      learning_area: activity.learning_area,
      materials: activity.materials.map(safeText).filter(Boolean),
      steps: activity.steps.map(safeText).filter(Boolean),
      // Line breaks matter here: the player sings the song line by line.
      song_lines: String(activity.song_or_rhyme || '').split(/\r?\n/).map(safeText).filter(Boolean),
      illustrations: pictures(activity.illustration, activity.illustrations || []),
    })),
  };
}

function sourceMetadata(draft, file) {
  return {
    source: 'k12_generated',
    k12_topic_id: draft.topic_id,
    class_level_code: draft.context.class_level_code,
    subject_slug: draft.context.subject_slug,
    term: draft.context.term,
    // Preserve sourced weekly/daily placement when supplied; never guess it.
    schedule: draft.context.schedule || null,
    strand: draft.context.strand || null,
    sub_strand: draft.context.sub_strand || null,
    content_standard_code: draft.context.content_standard_code,
    indicator_codes: draft.context.indicator_codes,
    variant: draft.context.variant,
    // Official documents the content was grounded in; learner pages link to these.
    curriculum_references: draft.grounding_sources,
    draft_file: file,
    generation: { model: draft.generation?.model, generated_at: draft.generation?.generated_at },
  };
}

function lessonRecord(draft, { learningUnitId, lessonNumber, creatorId, file }) {
  const { lesson } = draft.generated;
  const kg = draft.kind === 'kg_lesson';
  const chunks = kg ? kgChunks(lesson) : [...lesson.chunks, summaryChunk(lesson)].filter(Boolean);
  const lessonDocument = { ...buildLessonDocument({ title: lesson.title, chunks }, lessonNumber), source: 'k12_generated' };
  const wordCount = countLessonWords(lessonDocument);
  const minutes = Math.max(kg ? 10 : 6, Math.round(wordCount / 160));
  const { context } = draft;
  return {
    title: safeText(lesson.title),
    description: safeText(lesson.description) || firstLessonExcerpt(lessonDocument),
    learning_unit_id: learningUnitId,
    class_level_code: context.class_level_code,
    lesson_number: lessonNumber,
    status: 'pending',
    is_premium: false,
    creator_id: creatorId,
    depth_level: 'basic',
    tags: [...new Set(['lesson', 'k12', context.subject_slug, context.class_level_code.toLowerCase()])],
    word_count: wordCount,
    duration_minutes: minutes,
    reading_time: minutes,
    slug: toSlug(context.class_level_code, context.subject_slug, lessonNumber, lesson.title),
    source: 'k12_generated',
    lesson_document: lessonDocument,
    // Kindergarten has no quizzes (learnda-dev-guide.md §4.1).
    exercises: kg ? [] : normalizeLessonExercises(lesson.exercises),
    objectives: lesson.objectives.map(safeText).filter(Boolean),
    metadata: {
      ...sourceMetadata(draft, file),
      key_terms: lesson.key_terms || [],
      new_words: lesson.new_words || [],
      summary_points: (lesson.summary_points || []).map(safeText).filter(Boolean),
      // The lesson player shows KG activities as interactive cards, so it
      // needs their structure, not only the HTML chunks.
      kg: kg ? kgStructure(lesson) : null,
    },
  };
}

function practiceRecord(draft, { learningUnitId, creatorId, file }) {
  const { practice } = draft.generated;
  const normalized = normalizePracticeOutput(practice);
  // normalizePracticeOutput keeps the common fields; restore the K12 extras.
  const questions = normalized.questions.map((question, i) => ({
    ...question,
    difficulty: practice.questions[i].difficulty,
    indicator_code: practice.questions[i].indicator_code,
  }));
  const minutes = Math.max(15, Math.round(questions.length * 1.5));
  const { context } = draft;
  return {
    subtype: 'quiz',
    title: normalized.title,
    description: normalized.description,
    body: normalized.description,
    category: 'quiz',
    status: 'pending',
    is_premium: false,
    creator_id: creatorId,
    depth_level: 'basic',
    tags: [...new Set(['quiz', 'k12', context.subject_slug, context.class_level_code.toLowerCase()])],
    reading_time: minutes,
    questions,
    sections: {},
    // subjects.js /:slug/practice scopes on metadata.class_level_code and learning_unit_id.
    metadata: { ...sourceMetadata(draft, file), learning_unit_id: learningUnitId, questions, time_limit_minutes: minutes },
  };
}

// Time limits outside this range make a round unplayable or dull.
const clampSeconds = (value) => Math.min(90, Math.max(8, Math.round(Number(value) || 15)));

function arenaRecords(draft, { learningUnitId }) {
  const { context } = draft;
  return (draft.generated?.arena || [])
    .map((item, position) => ({ item, position }))
    .filter(({ item }) => isPlayable(item))
    .map(({ item, position }) => ({
      k12_topic_id: draft.topic_id,
      position,
      class_level_code: context.class_level_code,
      level_group: context.level_group,
      subject_slug: context.subject_slug,
      learning_unit_id: learningUnitId,
      topic_title: safeText(context.topic_title) || null,
      round: ROUNDS[item.round] ? item.round : 'general',
      type: item.type,
      prompt: String(item.prompt).trim(),
      options: item.type === 'short_answer' ? [] : item.options.map((option) => String(option).trim()),
      answer: String(item.answer).trim(),
      explanation: safeText(item.explanation) || null,
      time_limit_seconds: clampSeconds(item.time_limit_seconds),
    }));
}

module.exports = { lessonRecord, practiceRecord, arenaRecords, escapeHtml };
