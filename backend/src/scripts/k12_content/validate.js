'use strict';
/**
 * Checks generated topic content beyond what the schema guarantees: counts,
 * answer/option consistency, and wording copied from the grounding excerpts.
 * Lessons are also run through the existing importer's validators so drafts
 * stay compatible with the lesson viewer.
 */
const { validateLessonOutput, validatePracticeOutput } = require('../import_pipeline/content_builders');
const { checkCopying } = require('./grounding');

const between = (n, lo, hi) => n >= lo && n <= hi;

function checkQuestion(q, label, errors) {
  if (q.type === 'multiple_choice') {
    if (q.options.length !== 4) errors.push(`${label}: multiple_choice needs 4 options`);
    if (!q.options.map((o) => o.trim()).includes(q.answer.trim())) errors.push(`${label}: answer is not one of the options`);
    if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length) errors.push(`${label}: duplicate options`);
  }
  if (q.type === 'true_false' && (q.options.join('|') !== 'True|False' || !['True', 'False'].includes(q.answer))) {
    errors.push(`${label}: true_false must use options ["True","False"] and answer one of them`);
  }
  if (!['multiple_choice', 'true_false'].includes(q.type)) errors.push(`${label}: ${q.type} asks the learner to type; use multiple_choice or true_false`);
  if (!q.prompt.trim()) errors.push(`${label}: empty prompt`);
  if (!q.answer.trim()) errors.push(`${label}: empty answer`);
}

function validateSchool(generated, topic) {
  const errors = [];
  const { lesson, practice, arena } = generated;
  errors.push(...validateLessonOutput(lesson).map((e) => `lesson: ${e}`));
  lesson.exercises.forEach((q, i) => checkQuestion(q, `exercise ${i + 1}`, errors));
  errors.push(...validatePracticeOutput(practice).map((e) => `practice: ${e}`));
  if (!between(practice.questions.length, 8, 12)) errors.push(`practice: ${practice.questions.length} questions (expected about 10)`);
  practice.questions.forEach((q, i) => {
    checkQuestion(q, `practice ${i + 1}`, errors);
    if (q.indicator_code && !topic.indicator_codes.includes(q.indicator_code)) errors.push(`practice ${i + 1}: unknown indicator ${q.indicator_code}`);
  });
  const untested = topic.indicator_codes.filter((code) => !practice.questions.some((q) => q.indicator_code === code));
  if (untested.length) errors.push(`practice: indicators not tested: ${untested.join(', ')}`);
  if (!between(arena.length, 6, 10)) errors.push(`arena: ${arena.length} items (expected 8)`);
  arena.forEach((q, i) => checkQuestion(q, `arena ${i + 1}`, errors));
  return errors;
}

function validateKg(generated) {
  const errors = [];
  const { lesson } = generated;
  if (lesson.objectives.length < 3) errors.push('lesson: at least 3 objectives');
  if (!between(lesson.activities.length, 3, 5)) errors.push(`lesson: ${lesson.activities.length} activities (expected 3–5)`);
  if (!lesson.activities.some((a) => a.song_or_rhyme.trim())) errors.push('lesson: no song or rhyme');
  lesson.activities.forEach((a, i) => { if (!between(a.steps.length, 2, 8)) errors.push(`activity ${i + 1}: ${a.steps.length} steps`); });
  // Optional: gentle Arena questions for the KG tournament. Tap-only (no
  // typing at this age), short prompts an adult can read aloud.
  if (generated.arena) {
    const { arena } = generated;
    if (!between(arena.length, 6, 10)) errors.push(`arena: ${arena.length} items (expected 6–10)`);
    arena.forEach((q, i) => {
      checkQuestion(q, `arena ${i + 1}`, errors);
      if (!['multiple_choice', 'true_false'].includes(q.type)) errors.push(`arena ${i + 1}: KG questions must be multiple_choice or true_false`);
      if (q.prompt.split(/\s+/).length > 25) errors.push(`arena ${i + 1}: prompt too long for KG (25 words max)`);
    });
  }
  return errors;
}

// A LaTeX command whose backslash was read as a JSON escape (\frac -> form
// feed + "rac", \times -> tab + "imes") leaves a control character behind.
function checkControlCharacters(value, label, errors) {
  if (typeof value === 'string') {
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0009\u000b-\u001f]/.test(value)) errors.push(`${label}: control character (broken LaTeX escape?)`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => checkControlCharacters(v, `${label}[${i}]`, errors));
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([k, v]) => checkControlCharacters(v, label ? `${label}.${k}` : k, errors));
  }
}

function validateGenerated(generated, topic, offering, grounding) {
  const kg = offering.level_group === 'KINDERGARTEN';
  const errors = kg ? validateKg(generated) : validateSchool(generated, topic);
  checkControlCharacters(generated, '', errors);
  const copied = checkCopying(JSON.stringify(generated), grounding);
  return { errors, copied };
}

module.exports = { validateGenerated };
