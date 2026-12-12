'use strict';
/**
 * Turns questions that ask the learner to type (practice "theory" and short
 * answers, lesson short-answer checks, Arena short-answer rounds) into
 * multiple-choice questions. Typed answers rarely match the expected wording,
 * so learners now pick from possible responses instead.
 *
 * The replacement wording is written separately (in-session, see
 * k12-content-generation notes); this script lists what needs converting and
 * files the conversions safely.
 *
 *   node src/scripts/convert_open_questions.js stats [--class=B4]
 *   node src/scripts/convert_open_questions.js export --out=batch.json [--class=JHS1] [--subject=english] [--kind=practice|lesson|arena] [--limit=40]
 *   node src/scripts/convert_open_questions.js apply --file=done.json [--db] [--dry-run]
 *   node src/scripts/convert_open_questions.js resync --file=done.json [--dry-run]   (live catch-up)
 *
 * export writes [{ id, class, subject, kind, prompt, answer, explanation, keywords }].
 * apply reads   [{ id, prompt, options: [4 strings], answer, explanation? }]
 *   - checks: 4 different options, the answer is one of them, nothing empty,
 *     and the right answer is not a give-away by being much the longest;
 *   - moves the right answer to a position picked from the id, so answers
 *     are spread across A–D;
 *   - rewrites the question in its draft file;
 *   - with --db, updates that one question in the live lesson, quiz or Arena
 *     item too (only if the live prompt still matches the draft), leaving
 *     everything else in the record as it is.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Sequelize, Op } = require('sequelize');
const { normalizeLessonExercises, normalizePracticeQuestion, safeText } = require('./import_pipeline/content_builders');

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const DRAFT_ROOT = path.join(BACKEND_ROOT, 'content-drafts', 'k12');
const TYPED = new Set(['theory', 'short_answer', 'fill_in']);
const KINDS = ['practice', 'lesson', 'arena'];

function loadEnv() {
  for (const name of ['.env', '.env.development.local', '.env.local', '.env.development']) {
    const envPath = path.join(BACKEND_ROOT, name);
    if (fs.existsSync(envPath)) require('dotenv').config({ path: envPath });
  }
}

function parseArgs(argv) {
  const args = { command: argv[0] };
  for (const arg of argv.slice(1)) {
    const [key, value] = arg.replace(/^--/, '').split('=');
    args[key] = value === undefined ? true : value;
  }
  return args;
}

function walkDrafts(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('_')) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkDrafts(full);
    return entry.name.endsWith('.json') ? [full] : [];
  });
}

const readDraft = (file) => {
  const text = fs.readFileSync(file, 'utf8');
  return { draft: JSON.parse(text), crlf: text.includes('\r\n') };
};
const writeDraft = (file, draft, crlf) => {
  const text = `${JSON.stringify(draft, null, 2)}\n`;
  fs.writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
};

/** Where each kind of question lives in a draft. */
const listFor = (draft, kind) => {
  const g = draft.generated || {};
  if (kind === 'practice') return g.practice?.questions || [];
  if (kind === 'lesson') return g.lesson?.exercises || [];
  return g.arena || [];
};

function openQuestions(filter = {}) {
  const found = [];
  for (const file of walkDrafts(DRAFT_ROOT)) {
    const { draft } = readDraft(file);
    const ctx = draft.context || {};
    if (filter.class && ctx.class_level_code !== filter.class) continue;
    if (filter.subject && ctx.subject_slug !== filter.subject) continue;
    for (const kind of KINDS) {
      if (filter.kind && filter.kind !== kind) continue;
      listFor(draft, kind).forEach((q, index) => {
        if (!TYPED.has(q.type)) return;
        found.push({ file, draft, kind, index, q, id: `${draft.topic_id}:${kind}:${index}` });
      });
    }
  }
  return found;
}

function stats(args) {
  const rows = openQuestions(args);
  const table = {};
  for (const { draft, kind } of rows) {
    const key = draft.context.class_level_code;
    table[key] ||= { practice: 0, lesson: 0, arena: 0 };
    table[key][kind] += 1;
  }
  console.table(table);
  console.log(`${rows.length} typed questions left`);
}

function exportBatch(args) {
  if (!args.out) throw new Error('--out=<file> is required');
  const limit = Number(args.limit) || Infinity;
  const rows = openQuestions(args).slice(0, limit).map(({ id, draft, kind, q }) => ({
    id,
    class: draft.context.class_level_code,
    subject: draft.context.subject_slug,
    kind,
    ...(q.round ? { round: q.round } : {}),
    prompt: q.prompt,
    answer: q.answer,
    explanation: q.explanation,
    ...(q.keywords?.length ? { keywords: q.keywords } : {}),
  }));
  fs.writeFileSync(args.out, `${JSON.stringify(rows, null, 1)}\n`);
  console.log(`${rows.length} questions written to ${args.out}`);
}

/** Problems with a conversion; an empty list means it can be filed. */
function check(item) {
  const errors = [];
  const options = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()) : [];
  if (!String(item.prompt || '').trim()) errors.push('empty prompt');
  if (options.length !== 4) errors.push(`needs 4 options, has ${options.length}`);
  if (options.some((o) => !o)) errors.push('an empty option');
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) errors.push('duplicate options');
  if (!options.includes(String(item.answer || '').trim())) errors.push('answer is not one of the options');
  // A right answer far longer than the rest gives itself away.
  const others = options.filter((o) => o !== String(item.answer).trim());
  const longestOther = Math.max(...others.map((o) => o.length), 1);
  if (String(item.answer).trim().length > Math.max(longestOther * 1.35, longestOther + 12)) errors.push('the right answer is much the longest option');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0009\u000b-\u001f]/.test(JSON.stringify(item))) errors.push('control character (broken LaTeX escape?)');
  return errors;
}

/** Puts the right answer at a position picked from the id (spread across A–D). */
function placeAnswer(item) {
  const answer = String(item.answer).trim();
  const wrong = item.options.map((o) => String(o).trim()).filter((o) => o !== answer);
  const slot = crypto.createHash('md5').update(item.id).digest()[0] % 4;
  const options = [...wrong];
  options.splice(slot, 0, answer);
  return options;
}

const toChoice = (old, item, kind) => {
  const next = { ...old, type: 'multiple_choice', prompt: item.prompt.trim(), options: placeAnswer(item), answer: String(item.answer).trim() };
  if (item.explanation) next.explanation = item.explanation.trim();
  delete next.keywords;
  // Four options take longer to read than a typed word.
  if (kind === 'arena') next.time_limit_seconds = Math.max(Number(old.time_limit_seconds) || 0, 15);
  return next;
};

const byTopic = (model, topicId, extra = {}) => model.findOne({
  where: { ...extra, [Op.and]: [Sequelize.where(Sequelize.json('metadata.k12_topic_id'), topicId)] },
});
// Loose match: the importer tidies spacing, quotes and joined words, so
// compare letters and digits only.
const squash = (value) => safeText(value).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');
const same = (a, b) => squash(a) === squash(b);
const isChoice = (q) => q && (q.type === 'multiple_choice' || q.type === 'true_false');
const TYPED_LIVE = new Set(['theory', 'short_answer', 'fill_in']);

/** The hosted database sometimes drops a connection; try a few times. */
async function withRetry(work, tries = 4) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
}

/** Updates one question in the live record. Returns a status word. */
async function updateLive(db, topicId, kind, index, oldQ, newQ, dryRun) {
  if (kind === 'lesson') {
    const lesson = await byTopic(db.Lesson, topicId);
    if (!lesson) return 'not-live';
    const exercises = Array.isArray(lesson.exercises) ? [...lesson.exercises] : [];
    if (isChoice(exercises[index]) && same(exercises[index].prompt, newQ.prompt)) return 'already-live';
    if (!exercises[index] || !same(exercises[index].prompt, oldQ.prompt)) return 'live-differs';
    if (dryRun) return 'would-update';
    exercises[index] = { ...normalizeLessonExercises([newQ])[0], id: exercises[index].id || `exercise-${index + 1}` };
    lesson.exercises = exercises;
    lesson.changed('exercises', true);
    await lesson.save({ fields: ['exercises'] });
    return 'updated';
  }
  if (kind === 'practice') {
    const quiz = await byTopic(db.TextItem, topicId, { subtype: 'quiz' });
    if (!quiz) return 'not-live';
    const questions = Array.isArray(quiz.questions) ? [...quiz.questions] : [];
    if (isChoice(questions[index]) && same(questions[index].prompt, newQ.prompt)) return 'already-live';
    if (!questions[index] || !same(questions[index].prompt, oldQ.prompt)) return 'live-differs';
    if (dryRun) return 'would-update';
    const built = { ...normalizePracticeQuestion(newQ, index, questions[index].section || ''), id: questions[index].id, order: questions[index].order, difficulty: newQ.difficulty, indicator_code: newQ.indicator_code };
    questions[index] = built;
    const metaQuestions = Array.isArray(quiz.metadata?.questions) ? [...quiz.metadata.questions] : [];
    if (metaQuestions[index] && same(metaQuestions[index].prompt, oldQ.prompt)) metaQuestions[index] = built;
    quiz.questions = questions;
    quiz.metadata = { ...quiz.metadata, questions: metaQuestions };
    quiz.changed('questions', true);
    quiz.changed('metadata', true);
    await quiz.save({ fields: ['questions', 'metadata'] });
    return 'updated';
  }
  const item = await db.ArenaItem.findOne({ where: { k12_topic_id: topicId, position: index } }).catch(() => null);
  if (!item) return 'not-live';
  if (isChoice(item) && same(item.prompt, newQ.prompt)) return 'already-live';
  if (!same(item.prompt, oldQ.prompt)) return 'live-differs';
  if (dryRun) return 'would-update';
  await item.update({
    type: 'multiple_choice',
    prompt: newQ.prompt,
    options: newQ.options,
    answer: newQ.answer,
    explanation: safeText(newQ.explanation) || null,
    time_limit_seconds: newQ.time_limit_seconds,
  });
  return 'updated';
}

/**
 * resync: for conversions already filed in the drafts, update any live
 * question at the same place that is still a typed question.
 */
async function resync(args) {
  if (!args.file) throw new Error('--file=<conversions.json> is required');
  const items = JSON.parse(fs.readFileSync(args.file, 'utf8'));
  const dryRun = Boolean(args['dry-run']);
  loadEnv();
  const db = require('../models');
  await db.sequelize.authenticate();
  const files = new Map(walkDrafts(DRAFT_ROOT).map((file) => [path.basename(file, '.json'), file]));
  const tally = {};
  const count = (key) => { tally[key] = (tally[key] || 0) + 1; };
  for (const item of items) {
    const [topicId, kind, at] = item.id.split(':');
    const index = Number(at);
    // Drafts are named after their topic id; fall back to a search if one is not.
    const file = files.get(topicId)
      || [...files.values()].find((f) => readDraft(f).draft.topic_id === topicId);
    if (!file) { count('no draft'); continue; }
    const { draft } = readDraft(file);
    const newQ = listFor(draft, kind)[index];
    if (!isChoice(newQ)) { count('draft not converted yet'); continue; }
    const status = await withRetry(async () => {
      if (kind === 'lesson') {
        const lesson = await byTopic(db.Lesson, topicId);
        const list = Array.isArray(lesson?.exercises) ? [...lesson.exercises] : null;
        if (!list?.[index]) return 'not-live';
        if (!TYPED_LIVE.has(list[index].type)) return 'live ok';
        if (dryRun) return 'would-update';
        list[index] = { ...normalizeLessonExercises([newQ])[0], id: list[index].id || `exercise-${index + 1}` };
        lesson.exercises = list;
        lesson.changed('exercises', true);
        await lesson.save({ fields: ['exercises'] });
        return 'updated';
      }
      if (kind === 'practice') {
        const quiz = await byTopic(db.TextItem, topicId, { subtype: 'quiz' });
        const list = Array.isArray(quiz?.questions) ? [...quiz.questions] : null;
        if (!list?.[index]) return 'not-live';
        if (!TYPED_LIVE.has(list[index].type)) return 'live ok';
        if (dryRun) return 'would-update';
        const built = { ...normalizePracticeQuestion(newQ, index, list[index].section || ''), id: list[index].id, order: list[index].order, difficulty: newQ.difficulty, indicator_code: newQ.indicator_code };
        list[index] = built;
        const meta = Array.isArray(quiz.metadata?.questions) ? [...quiz.metadata.questions] : [];
        if (meta[index] && TYPED_LIVE.has(meta[index].type)) meta[index] = built;
        quiz.questions = list;
        quiz.metadata = { ...quiz.metadata, questions: meta };
        quiz.changed('questions', true);
        quiz.changed('metadata', true);
        await quiz.save({ fields: ['questions', 'metadata'] });
        return 'updated';
      }
      const row = await db.ArenaItem.findOne({ where: { k12_topic_id: topicId, position: index } });
      if (!row) return 'not-live';
      if (!TYPED_LIVE.has(row.type)) return 'live ok';
      if (dryRun) return 'would-update';
      await row.update({ type: 'multiple_choice', prompt: newQ.prompt, options: newQ.options, answer: newQ.answer, explanation: safeText(newQ.explanation) || null, time_limit_seconds: newQ.time_limit_seconds });
      return 'updated';
    });
    count(status);
  }
  console.table(tally);
  await db.sequelize.close();
}

async function apply(args) {
  if (!args.file) throw new Error('--file=<conversions.json> is required');
  const items = JSON.parse(fs.readFileSync(args.file, 'utf8'));
  const dryRun = Boolean(args['dry-run']);
  const index = new Map(openQuestions().map((row) => [row.id, row]));
  let db = null;
  if (args.db) {
    loadEnv();
    db = require('../models');
    await db.sequelize.authenticate();
  }

  const tally = {};
  const count = (key) => { tally[key] = (tally[key] || 0) + 1; };
  const rejected = [];
  const touched = new Map(); // file -> { draft, crlf }

  for (const item of items) {
    const row = index.get(item.id);
    if (!row) { count('not-open (already done or unknown id)'); continue; }
    const problems = check(item);
    if (problems.length) { rejected.push({ id: item.id, problems }); count('rejected'); continue; }

    if (!touched.has(row.file)) touched.set(row.file, readDraft(row.file));
    const { draft } = touched.get(row.file);
    const list = listFor(draft, row.kind);
    const oldQ = list[row.index];
    const newQ = toChoice(oldQ, item, row.kind);
    if (db) {
      try {
        count(`live: ${await withRetry(() => updateLive(db, draft.topic_id, row.kind, row.index, oldQ, newQ, dryRun))}`);
      } catch (error) {
        // Leave the draft as it was, so the next run tries this one again.
        rejected.push({ id: item.id, problems: [`live update failed: ${error.message}`] });
        count('live: failed');
        continue;
      }
    }
    list[row.index] = newQ;
    count('converted');
    // Written straight away, so an interruption never leaves drafts behind the live site.
    if (!dryRun) writeDraft(row.file, draft, touched.get(row.file).crlf);
  }

  console.log(dryRun ? 'Dry run: nothing written.' : `${touched.size} draft files written.`);
  console.table(tally);
  if (rejected.length) {
    console.log('Rejected (fix and apply again):');
    rejected.forEach((r) => console.log(`  ${r.id}: ${r.problems.join('; ')}`));
  }
  if (db) await db.sequelize.close();
  if (rejected.length) process.exitCode = 1;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === 'stats') return stats(args);
  if (args.command === 'export') return exportBatch(args);
  if (args.command === 'apply') return apply(args);
  if (args.command === 'resync') return resync(args);
  console.log('Usage: convert_open_questions.js stats|export|apply (see the comment at the top)');
  return undefined;
}

if (require.main === module) {
  main().catch((error) => { console.error(error); process.exit(1); });
}

module.exports = { check, placeAnswer, toChoice };
