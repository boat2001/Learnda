'use strict';
/**
 * Imports drafts written by generate_k12_content.js (content-drafts/k12/) as a
 * Lesson (all levels), a practice quiz TextItem (B1–SHS3) and the topic's
 * Arena items. Lessons and quizzes are created "pending" for review in the
 * admin content queue; Arena items have no status of their own and become
 * playable when the topic's lesson is published.
 *
 *   node src/scripts/import_k12_drafts.js --dry-run
 *   node src/scripts/import_k12_drafts.js --class=JHS1 --subject=mathematics
 *
 * Options: --level=JHS --class=JHS1 --subject=<slug> --dry-run --force
 *          --include-review   also import drafts that failed validation
 *          --publish          create new items as published instead of pending
 *
 * Re-running is safe: a topic already imported (metadata.k12_topic_id) is
 * skipped unless --force, which updates it in place and keeps its status.
 * Arena items are imported for any topic that has none yet, so re-running
 * adds them to topics imported before the Arena existed; --force replaces
 * them.
 */
const fs = require('fs');
const path = require('path');
const { Op, Sequelize } = require('sequelize');
const { lessonRecord, practiceRecord, arenaRecords } = require('./k12_content/to_records');

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const DRAFT_ROOT = path.join(BACKEND_ROOT, 'content-drafts', 'k12');
const TOPIC_MAP = path.resolve(BACKEND_ROOT, '../curriculum/topic-map.json');

function loadEnv() {
  for (const name of ['.env', '.env.development.local', '.env.local', '.env.development']) {
    const envPath = path.join(BACKEND_ROOT, name);
    if (fs.existsSync(envPath)) require('dotenv').config({ path: envPath });
  }
}

function parseArgs(argv) {
  const args = { dryRun: false, force: false, includeReview: false };
  for (const arg of argv) {
    const [key, value] = arg.replace(/^--/, '').split('=');
    if (key === 'dry-run') args.dryRun = true;
    else if (key === 'force') args.force = true;
    else if (key === 'include-review') args.includeReview = true;
    else if (key === 'publish') args.publish = true;
    else if (key === 'lessons-only') args.lessonsOnly = true;
    else args[key] = value;
  }
  return args;
}

function walkDrafts(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('_')) return []; // _packets, _batches
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkDrafts(full);
    return entry.name.endsWith('.json') ? [full] : [];
  });
}

// Lesson numbers run through the class year: term order, then topic order.
function lessonNumbers() {
  const map = JSON.parse(fs.readFileSync(TOPIC_MAP, 'utf8'));
  const numbers = new Map();
  const counters = new Map();
  const termIndex = (term) => Number(/\d+/.exec(term)?.[0] || 0);
  const offerings = [...map.offerings].sort((a, b) => termIndex(a.term) - termIndex(b.term));
  for (const offering of offerings) {
    const key = `${offering.class_level_code}:${offering.subject_slug}`;
    for (const topic of [...offering.topics].sort((a, b) => a.sort_order - b.sort_order)) {
      const n = (counters.get(key) || 0) + 1;
      counters.set(key, n);
      numbers.set(topic.id, n);
    }
  }
  return numbers;
}

// Strand and sub-strand per topic, for the NaCCA-style lesson plan header.
function curriculumPlacements() {
  const map = JSON.parse(fs.readFileSync(TOPIC_MAP, 'utf8'));
  const placements = new Map();
  for (const offering of map.offerings) {
    for (const topic of offering.topics) {
      placements.set(topic.id, { strand: topic.strand || null, sub_strand: topic.sub_strand || null });
    }
  }
  return placements;
}

const byTopic = (model, topicId, extra = {}) => model.findOne({
  where: { ...extra, [Op.and]: [Sequelize.where(Sequelize.json('metadata.k12_topic_id'), topicId)] },
});

async function upsert(model, existing, fields, args) {
  if (existing && !args.force) return { status: 'skipped', id: existing.id };
  if (args.dryRun) return { status: existing ? 'would-update' : 'would-create' };
  if (existing) {
    // Never move reviewed content back to pending.
    await existing.update({ ...fields, status: existing.status, published_at: existing.published_at });
    return { status: 'updated', id: existing.id };
  }
  const created = await model.create(args.publish ? { ...fields, status: 'published', published_at: new Date() } : fields);
  return { status: 'created', id: created.id };
}

// Arena items are matched to the draft by (topic, position) and updated in
// place, so item ids stay stable for matches already played or in progress.
async function importArena(db, draft, { learningUnitId }, args) {
  const rows = arenaRecords(draft, { learningUnitId });
  if (!rows.length) return null;
  // A dry run never creates the tables, so a missing table means no items yet.
  const existing = await db.ArenaItem.findAll({ where: { k12_topic_id: draft.topic_id } })
    .catch((error) => { if (args.dryRun) return []; throw error; });
  if (existing.length && !args.force) return 'skipped';
  if (args.dryRun) return existing.length ? 'would-update' : 'would-create';
  const byPosition = new Map(existing.map((item) => [item.position, item]));
  await db.sequelize.transaction(async (transaction) => {
    for (const row of rows) {
      const current = byPosition.get(row.position);
      if (current) await current.update(row, { transaction });
      else await db.ArenaItem.create(row, { transaction });
      byPosition.delete(row.position);
    }
    const removed = [...byPosition.values()].map((item) => item.id);
    if (removed.length) await db.ArenaItem.destroy({ where: { id: removed }, transaction });
  });
  return existing.length ? 'updated' : 'created';
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  const db = require('../models');
  await db.sequelize.authenticate();
  if (!args.dryRun && !args.lessonsOnly) await db.ensureArenaTables();
  const creator = await db.User.findOne({ where: { role: { [Op.in]: ['admin', 'contributor', 'lecturer'] } }, order: [['created_at', 'ASC']] });
  if (!creator && !args.dryRun) throw new Error('No admin, contributor or lecturer user to assign as creator.');
  if (!creator) console.log('No admin, contributor or lecturer user yet; a real import will need one.');

  const numbers = lessonNumbers();
  const placements = curriculumPlacements();
  const units = new Map((await db.LearningUnit.findAll()).map((unit) => [`${unit.level_group}:${unit.slug}`, unit]));
  const tally = {};
  const count = (status) => { tally[status] = (tally[status] || 0) + 1; };

  for (const filePath of walkDrafts(DRAFT_ROOT)) {
    const file = path.relative(BACKEND_ROOT, filePath).replace(/\\/g, '/');
    const draft = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    draft.context = { ...placements.get(draft.topic_id), ...draft.context };
    const { context } = draft;
    if (args.topic && draft.topic_id !== args.topic) continue;
    if (args.level && context.level_group !== args.level.toUpperCase()) continue;
    if (args.class && context.class_level_code !== args.class.toUpperCase()) continue;
    if (args.subject && context.subject_slug !== args.subject) continue;
    if (draft.status === 'needs_review' && !args.includeReview) { count('needs_review'); continue; }

    const unit = units.get(`${context.level_group}:${context.subject_slug}`);
    if (!unit) { count('no_learning_unit'); console.log(`[no unit] ${file}: ${context.level_group}:${context.subject_slug} (run seed_curriculum_catalog.js)`); continue; }
    const lessonNumber = numbers.get(draft.topic_id);
    if (!lessonNumber) { count('topic_not_in_map'); console.log(`[not in topic map] ${file}`); continue; }

    const options = { learningUnitId: unit.id, lessonNumber, creatorId: creator?.id, file };
    const results = [];
    const lesson = await upsert(db.Lesson, await byTopic(db.Lesson, draft.topic_id), lessonRecord(draft, options), args);
    count(`lesson ${lesson.status}`);
    results.push(lesson);
    if (!args.lessonsOnly && draft.kind !== 'kg_lesson') {
      const practice = await upsert(db.TextItem, await byTopic(db.TextItem, draft.topic_id, { subtype: 'quiz' }), practiceRecord(draft, options), args);
      count(`practice ${practice.status}`);
      results.push(practice);
    }
    const arena = args.lessonsOnly ? null : await importArena(db, draft, options, args);
    if (arena) count(`arena ${arena}`);
    for (const id of results.filter((r) => ['created', 'updated'].includes(r.status)).map((r) => r.id)) {
      await db.ContentStats.findOrCreate({ where: { content_id: id }, defaults: { content_id: id, total_views: 0, last_updated: new Date() } });
    }
  }
  console.log(tally);
}

if (require.main === module) main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await require('../models').sequelize.close();
    } catch (_) {
      // Ignore shutdown errors.
    }
  });

module.exports = { walkDrafts, lessonNumbers, curriculumPlacements, parseArgs };
