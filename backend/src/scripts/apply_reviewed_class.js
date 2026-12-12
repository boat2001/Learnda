'use strict';

// Apply an already-authored class as one transaction. Preview is the default.
// No creation/deletion, no schema work, and no writes to learner progress.
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { walkDrafts } = require('./import_k12_drafts');
const { lessonRecord, practiceRecord, arenaRecords } = require('./k12_content/to_records');
const BACKEND = path.resolve(__dirname, '../..');
const FIELDS = ['title', 'description', 'lesson_document', 'exercises', 'objectives', 'word_count', 'duration_minutes', 'reading_time', 'metadata'];
const pick = (row, fields) => Object.fromEntries(fields.map((key) => [key, row[key]]));
const plain = (row) => row.toJSON ? row.toJSON() : row;

function planLessons(classCode, drafts, rows) {
  const byTopic = new Map();
  for (const model of rows) {
    const row = plain(model);
    const topic = row.metadata?.k12_topic_id;
    if (!topic) continue;
    if (byTopic.has(topic)) throw new Error(`Duplicate database topic: ${topic}`);
    byTopic.set(topic, row);
  }
  if (drafts.length !== byTopic.size) throw new Error('Source/database topic counts differ; no changes applied.');
  return drafts.map(({ draft, file }) => {
    const row = byTopic.get(draft.topic_id);
    if (!row || row.class_level_code !== classCode || draft.context.class_level_code !== classCode) throw new Error(`Class/topic mismatch: ${draft.topic_id}`);
    if (draft.editorial?.reviewed_class !== classCode || draft.editorial?.school_story_version !== 1) throw new Error(`Topic has not completed editorial review: ${draft.topic_id}`);
    if (draft.validation?.errors?.length) throw new Error(`Source validation errors: ${draft.topic_id}`);
    const expected = lessonRecord(draft, { learningUnitId: row.learning_unit_id,
      lessonNumber: row.lesson_number, creatorId: row.creator_id, file });
    // Retain unrelated metadata and all non-content fields (status, IDs, owners,
    // publication dates, counters). Record the editorial version for review.
    expected.metadata = { ...row.metadata, ...expected.metadata, editorial: draft.editorial };
    const changes = pick(expected, FIELDS);
    return { id: row.id, topic: draft.topic_id, before: row, changes,
      changed: !isDeepStrictEqual(pick(row, FIELDS), changes) };
  });
}

async function main() {
  require('../config/loadEnv').loadEnv();
  const { Op, Sequelize } = require('sequelize');
  const args = process.argv.slice(2);
  const classCode = args.find((arg) => arg.startsWith('--class='))?.split('=')[1]?.toUpperCase();
  if (!classCode) throw new Error('Use --class=B2 (preview) and --apply to write.');
  const apply = args.includes('--apply');
  const sourceRows = walkDrafts(path.join(BACKEND, 'content-drafts/k12'))
    .map((file) => ({ file: path.relative(BACKEND, file).replace(/\\/g, '/'), draft: JSON.parse(fs.readFileSync(file, 'utf8')) }))
    .filter(({ draft }) => draft.context.class_level_code === classCode);
  if (!sourceRows.length) throw new Error('No source lessons for this class.');
  const db = require('../models');
  try {
    const lessonRows = await db.Lesson.findAll({ where: { class_level_code: classCode } });
    const lessonPlans = planLessons(classCode, sourceRows, lessonRows);
    const questionTopics = sourceRows.filter(({ draft }) => draft.editorial.question_review).map(({ draft }) => draft.topic_id);
    const questionDrafts = new Map(sourceRows.map(({ draft, file }) => [draft.topic_id, { draft, file }]));
    const quizzes = questionTopics.length ? await db.TextItem.findAll({ where: { subtype: 'quiz',
      [Op.and]: [Sequelize.where(Sequelize.json('metadata.k12_topic_id'), { [Op.in]: questionTopics })] } }) : [];
    const arena = questionTopics.length ? await db.ArenaItem.findAll({ where: { k12_topic_id: questionTopics } }) : [];
    const questionPlans = [];
    for (const topic of questionTopics) {
      const { draft, file } = questionDrafts.get(topic);
      const matches = quizzes.filter((quiz) => quiz.metadata.k12_topic_id === topic);
      if (matches.length !== 1) throw new Error(`Expected one existing practice set: ${topic}`);
      const row = plain(matches[0]);
      const record = practiceRecord(draft, { learningUnitId: row.metadata.learning_unit_id, creatorId: row.creator_id, file });
      if (record.questions.length !== row.questions.length) throw new Error(`Practice count would change: ${topic}`);
      // IDs remain those already used by the question player.
      const questions = record.questions.map((q, i) => ({ ...q, id: row.questions[i].id || q.id }));
      questionPlans.push({ table: 'TextItem', id: row.id, before: row,
        changes: { questions, metadata: { ...row.metadata, questions } } });
      const currentArena = arena.filter((item) => item.k12_topic_id === topic);
      const unit = lessonPlans.find((plan) => plan.topic === topic).before.learning_unit_id;
      const expectedArena = arenaRecords(draft, { learningUnitId: unit });
      if (expectedArena.length !== currentArena.length) throw new Error(`Arena count would change: ${topic}`);
      for (const expected of expectedArena) {
        const current = currentArena.find((item) => item.position === expected.position);
        if (!current) throw new Error(`Arena position missing: ${topic}/${expected.position}`);
        questionPlans.push({ table: 'ArenaItem', id: current.id, before: plain(current),
          changes: pick(expected, ['prompt', 'options', 'answer', 'explanation', 'type', 'time_limit_seconds']) });
      }
    }
    const changedLessons = lessonPlans.filter((plan) => plan.changed);
    const changedQuestions = questionPlans.filter((plan) => !isDeepStrictEqual(pick(plan.before, Object.keys(plan.changes)), plan.changes));
    const summary = { class: classCode, sourceLessons: sourceRows.length,
      lessonsToUpdate: changedLessons.length, relatedQuestionRecordsToUpdate: changedQuestions.length };
    console.log(JSON.stringify({ ...summary, mode: apply ? 'apply' : 'preview' }));
    if (!apply) return;
    const dir = path.join(BACKEND, 'tmp/lesson-editorial');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = path.join(dir, `${classCode}-${stamp}.before.json`);
    fs.writeFileSync(backup, JSON.stringify({ class: classCode, lessons: lessonPlans.map((plan) => plan.before),
      questions: questionPlans.map(({ table, before }) => ({ table, row: before })) }, null, 2), { flag: 'wx' });
    console.log(`Backup saved for ${lessonPlans.length} lessons and ${questionPlans.length} question records.`);
    await db.sequelize.transaction(async (transaction) => {
      let done = 0;
      for (const plan of [...changedLessons.map((plan) => ({ ...plan, table: 'Lesson' })), ...changedQuestions]) {
        const current = await db[plan.table].findByPk(plan.id, { transaction, lock: transaction.LOCK.UPDATE });
        // Refuse to overwrite a concurrent content edit made since preview.
        if (!current || !isDeepStrictEqual(pick(plain(current), Object.keys(plan.changes)), pick(plan.before, Object.keys(plan.changes)))) throw new Error(`Concurrent edit detected: ${plan.table}/${plan.id}`);
        await current.update(plan.changes, { transaction });
        done += 1;
        if (done % 25 === 0) console.log(`${classCode}: ${done} content records updated inside transaction.`);
      }
    });
    const freshLessons = await db.Lesson.findAll({ where: { id: lessonPlans.map((plan) => plan.id) } });
    let wordsBefore = 0;
    let wordsAfter = 0;
    for (const plan of lessonPlans) {
      const row = plain(freshLessons.find((record) => record.id === plan.id));
      if (!row || row.status !== plan.before.status || String(row.published_at || '') !== String(plan.before.published_at || '') || row.creator_id !== plan.before.creator_id || !isDeepStrictEqual(pick(row, FIELDS), plan.changes)) throw new Error(`Post-import verification failed: ${plan.topic}`);
      wordsBefore += plan.before.word_count || 0;
      wordsAfter += row.word_count || 0;
    }
    for (const plan of questionPlans) {
      const row = await db[plan.table].findByPk(plan.id);
      if (!row || !isDeepStrictEqual(pick(plain(row), Object.keys(plan.changes)), plan.changes)) throw new Error('Related question verification failed.');
    }
    const report = { ...summary, verified: true, idsAndPublicationPreserved: true, learnerProgressTouched: false,
      wordsBefore, wordsAfter, backup: path.relative(BACKEND, backup).replace(/\\/g, '/') };
    fs.writeFileSync(backup.replace('.before.json', '.verified.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await db.sequelize.close(); }
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { planLessons, FIELDS };
