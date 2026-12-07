'use strict';
// Adds strand and sub-strand (from curriculum/topic-map.json) to the metadata
// of lessons already imported, for the NaCCA-style lesson plan header.
// Only metadata.strand and metadata.sub_strand change; status, IDs and
// learner progress are untouched. Dry run by default; pass --apply to write.
// Reads only the three fields it needs and updates in batches, so it stays
// light on memory whatever the size of the lessons.
//
//   node src/scripts/backfill_lesson_strands.js
//   node src/scripts/backfill_lesson_strands.js --apply
require('../config/loadEnv').loadEnv();
const { curriculumPlacements } = require('./import_k12_drafts');

const BATCH = 200;

async function main() {
  const apply = process.argv.includes('--apply');
  const db = require('../models');
  const { sequelize } = db;
  await sequelize.authenticate();
  const placements = curriculumPlacements();
  const rows = await sequelize.query(
    `SELECT id, metadata->>'k12_topic_id' AS topic, metadata->>'strand' AS strand, metadata->>'sub_strand' AS sub_strand
       FROM lessons WHERE metadata ? 'k12_topic_id'`,
    { type: sequelize.QueryTypes.SELECT },
  );
  const tally = { updated: 0, unchanged: 0, not_in_map: 0 };
  const pending = [];
  for (const row of rows) {
    const placement = placements.get(row.topic);
    if (!placement) { tally.not_in_map += 1; continue; }
    if ((row.strand || null) === placement.strand && (row.sub_strand || null) === placement.sub_strand) { tally.unchanged += 1; continue; }
    tally.updated += 1;
    pending.push({ id: row.id, patch: { strand: placement.strand, sub_strand: placement.sub_strand } });
  }
  if (apply) {
    for (let i = 0; i < pending.length; i += BATCH) {
      const batch = pending.slice(i, i + BATCH);
      await sequelize.query(
        `UPDATE lessons AS l SET metadata = l.metadata || v.patch
           FROM jsonb_to_recordset(:rows::jsonb) AS v(id uuid, patch jsonb)
          WHERE l.id = v.id`,
        { replacements: { rows: JSON.stringify(batch) } },
      );
    }
  }
  console.log(apply ? 'Applied:' : 'Dry run (pass --apply to write):', tally);
  await sequelize.close();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
