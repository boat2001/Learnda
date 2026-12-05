// Refresh runtime labels after editing curriculum/topic-map.json.
const fs = require('fs');
const path = require('path');
const source = require('../../../curriculum/topic-map.json');
const entries = {};
for (const offering of source.offerings || []) {
  for (const topic of offering.topics || []) {
    if (topic.strand || topic.sub_strand) entries[topic.id] = { strand: topic.strand || '', sub_strand: topic.sub_strand || '' };
  }
}
fs.writeFileSync(path.join(__dirname, '../data/lessonHierarchy.json'), `${JSON.stringify(entries)}\n`);
console.log(`Updated ${Object.keys(entries).length} lesson hierarchy labels.`);
