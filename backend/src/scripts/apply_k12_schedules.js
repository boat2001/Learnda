'use strict';
/**
 * Applies sourced term and week placement from curriculum/schedules/*.json
 * to K-12 drafts and, with --db, to lessons and practice quizzes already
 * imported. Only metadata.schedule (and metadata.term, if it moved) changes;
 * lesson content and review status are left alone.
 *
 *   node src/scripts/apply_k12_schedules.js                # dry run: report only
 *   node src/scripts/apply_k12_schedules.js --write        # update draft files
 *   node src/scripts/apply_k12_schedules.js --write --db   # drafts and database
 *
 * Options: --class=JHS1 --subject=mathematics limit to one schedule file.
 */
const fs = require('fs');
const path = require('path');
const { Op, Sequelize } = require('sequelize');
const { walkDrafts, parseArgs } = require('./import_k12_drafts');

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const DRAFT_ROOT = path.join(BACKEND_ROOT, 'content-drafts', 'k12');
const SCHEDULE_ROOT = path.resolve(BACKEND_ROOT, '../curriculum/schedules');
const TERM = /^Term [123]$/;

const positiveInt = (value) => Number.isInteger(value) && value > 0;

/** Reads a schedule file and checks every entry before anything is written. */
function loadSchedule(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { source } = data;
  if (!source?.url || !/^https:\/\//.test(source.url) || !source.name) throw new Error(`${file}: source.name and an https source.url are required`);
  const seen = new Set();
  for (const entry of data.entries || []) {
    const code = entry.content_standard_code;
    if (!code || seen.has(code)) throw new Error(`${file}: missing or repeated content_standard_code ${code}`);
    seen.add(code);
    if (!TERM.test(entry.term)) throw new Error(`${file}: ${code} has term "${entry.term}"`);
    if (!positiveInt(entry.week) || (entry.week_end != null && (!positiveInt(entry.week_end) || entry.week_end < entry.week))) {
      throw new Error(`${file}: ${code} has an invalid week range`);
    }
  }
  return data;
}

/** The metadata.schedule object for one entry. */
function scheduleFor(entry, source) {
  return {
    term: entry.term,
    week: entry.week,
    week_end: entry.week_end ?? entry.week,
    status: 'verified',
    source_kind: source.kind || null,
    source_name: source.name,
    source_url: source.url,
    checked_on: source.checked_on || null,
    ...(entry.note ? { note: entry.note } : {}),
  };
}

function scheduleFiles(args) {
  if (!fs.existsSync(SCHEDULE_ROOT)) return [];
  return fs.readdirSync(SCHEDULE_ROOT)
    .filter((name) => name.endsWith('.json'))
    .map((name) => path.join(SCHEDULE_ROOT, name))
    .map((file) => ({ file, data: loadSchedule(file) }))
    .filter(({ data }) => (!args.class || data.class_level_code === args.class) && (!args.subject || data.subject_slug === args.subject));
}

/** Rewrites a draft file, keeping its line endings. */
function writeDraft(file, draft) {
  const eol = fs.readFileSync(file, 'utf8').includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(file, `${JSON.stringify(draft, null, 2).replace(/\n/g, eol)}${eol}`);
}

async function updateRecords(db, topicId, schedule) {
  const where = { [Op.and]: [Sequelize.where(Sequelize.json('metadata.k12_topic_id'), topicId)] };
  const rows = [
    ...await db.Lesson.findAll({ where }),
    ...await db.TextItem.findAll({ where: { ...where, subtype: 'quiz' } }),
  ];
  for (const row of rows) {
    // A new object, so Sequelize sees the JSON column as changed.
    await row.update({ metadata: { ...(row.metadata || {}), term: schedule.term, schedule } });
  }
  return rows.length;
}

async function main() {
  const argv = process.argv.slice(2);
  const args = { ...parseArgs(argv), write: argv.includes('--write'), db: argv.includes('--db') };
  const schedules = scheduleFiles(args);
  if (!schedules.length) throw new Error('No schedule files matched.');

  const drafts = walkDrafts(DRAFT_ROOT).map((file) => ({ file, draft: JSON.parse(fs.readFileSync(file, 'utf8')) }));
  let db = null;
  if (args.db) {
    if (!args.write) throw new Error('--db needs --write, so drafts and the database stay in step.');
    for (const name of ['.env', '.env.development.local', '.env.local', '.env.development']) {
      const envPath = path.join(BACKEND_ROOT, name);
      if (fs.existsSync(envPath)) require('dotenv').config({ path: envPath });
    }
    db = require('../models');
  }

  const tally = { drafts: 0, termMoved: 0, records: 0, missing: [] };
  for (const { file, data } of schedules) {
    console.log(`${path.basename(file)}: ${data.source.name}`);
    for (const entry of data.entries) {
      const matches = drafts.filter(({ draft }) => draft.context?.class_level_code === data.class_level_code
        && draft.context?.subject_slug === data.subject_slug
        && draft.context?.content_standard_code === entry.content_standard_code);
      if (!matches.length) { tally.missing.push(entry.content_standard_code); continue; }
      const schedule = scheduleFor(entry, data.source);
      for (const { file: draftFile, draft } of matches) {
        const moved = draft.context.term !== entry.term;
        console.log(`  ${entry.content_standard_code}  ${draft.context.term}${moved ? ` -> ${entry.term}` : ''}  week ${entry.week}${entry.week_end > entry.week ? `-${entry.week_end}` : ''}  ${draft.context.topic_title}`);
        if (moved) tally.termMoved += 1;
        tally.drafts += 1;
        if (!args.write) continue;
        draft.context = { ...draft.context, term: entry.term, schedule };
        writeDraft(draftFile, draft);
        if (db) tally.records += await updateRecords(db, draft.topic_id, schedule);
      }
    }
  }
  if (!args.write) console.log('Dry run: nothing written. Add --write (and --db for the database).');
  console.log(tally);
}

if (require.main === module) main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (process.argv.includes('--db')) await require('../models').sequelize.close();
    } catch (_) {
      // Ignore shutdown errors.
    }
  });

module.exports = { loadSchedule, scheduleFor };
