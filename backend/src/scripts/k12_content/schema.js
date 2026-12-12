'use strict';
/**
 * Structured-output schemas for generated topic content. Structured outputs
 * accept no length or count constraints, so counts (3–5 chunks, 4–6
 * exercises, ...) are stated in the prompt and checked in validate.js.
 */

const str = { type: 'string' };
const strArray = { type: 'array', items: str };
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });

const question = (types, extra = {}) => obj({
  type: { type: 'string', enum: types },
  prompt: str,
  options: strArray, // 4 for multiple_choice, ["True","False"] for true_false
  answer: str,
  explanation: str,
  ...extra,
});

// B1–SHS3: lesson + practice set + Arena items.
const SCHOOL_SCHEMA = obj({
  lesson: obj({
    title: str,
    description: str,
    objectives: strArray,
    chunks: { type: 'array', items: obj({ heading: str, paragraphs: strArray }) },
    key_terms: { type: 'array', items: obj({ term: str, meaning: str }) },
    summary_points: strArray,
    // Learners pick, never type: typed answers rarely match the expected wording.
    exercises: { type: 'array', items: question(['multiple_choice', 'true_false']) },
  }),
  practice: obj({
    title: str,
    description: str,
    questions: {
      type: 'array',
      items: question(['multiple_choice', 'true_false'], {
        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
        indicator_code: str,
      }),
    },
  }),
  arena: {
    type: 'array',
    items: question(['multiple_choice', 'true_false'], {
      round: { type: 'string', enum: ['general', 'speed', 'true_false', 'problem', 'riddle'] },
      time_limit_seconds: { type: 'integer' },
    }),
  },
});

// KG: parent/teacher-guided activities, no quizzes (learnda-dev-guide.md §4.1).
const KG_SCHEMA = obj({
  lesson: obj({
    title: str,
    description: str,
    objectives: strArray,
    note_for_adult: str,
    story_opening: str,
    teaching: strArray,
    home_connection: str,
    activities: {
      type: 'array',
      items: obj({
        heading: str,
        learning_area: { type: 'string', enum: ['language_literacy', 'numeracy', 'creative_arts', 'our_world_our_people'] },
        materials: strArray,
        steps: strArray,
        song_or_rhyme: str, // "" when the activity has none
      }),
    },
    new_words: strArray,
  }),
});

module.exports = { SCHOOL_SCHEMA, KG_SCHEMA };
