'use strict';
// Check the editable sources without connecting to a database.
const fs = require('fs');
const path = require('path');
const { walkDrafts, lessonNumbers, parseArgs } = require('./import_k12_drafts');
const { lessonRecord, practiceRecord, arenaRecords } = require('./k12_content/to_records');

const root = path.resolve(__dirname, '../../content-drafts/k12');
const args = parseArgs(process.argv.slice(2));
const numbers = lessonNumbers();
const seen = new Set();
let checked = 0;
let failed = 0;
for (const file of walkDrafts(root)) {
  try {
    const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (args.topic && draft.topic_id !== args.topic) continue;
    if (args.class && draft.context.class_level_code !== args.class.toUpperCase()) continue;
    if (args.subject && draft.context.subject_slug !== args.subject) continue;
    if (seen.has(draft.topic_id)) throw new Error(`Duplicate topic: ${draft.topic_id}`);
    seen.add(draft.topic_id);
    if (!numbers.has(draft.topic_id)) throw new Error(`Topic missing from curriculum map: ${draft.topic_id}`);
    const options = { lessonNumber: numbers.get(draft.topic_id), file };
    const record = lessonRecord(draft, options);
    if (!record.title || !record.word_count) throw new Error('Lesson needs a title and content');
    if (draft.kind !== 'kg_lesson') practiceRecord(draft, options);
    arenaRecords(draft, options);
    checked += 1;
  } catch (error) {
    failed += 1;
    console.error(`${path.relative(root, file)}: ${error.message}`);
  }
}
if (!checked && !failed) {
  console.error('No lesson sources matched the filters.');
  failed += 1;
}
console.log(`${checked} lesson sources checked; ${failed} failed.`);
if (failed) process.exitCode = 1;
