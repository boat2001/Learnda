// A compact projection of curriculum/topic-map.json for runtime lesson labels.
// Keep authored strand names intact; missing labels must not be guessed.
const hierarchy = require('../data/lessonHierarchy.json');

function withLessonHierarchy(metadata = {}) {
  const topic = hierarchy[metadata.k12_topic_id] || {};
  return { ...topic, ...metadata, strand: metadata.strand || topic.strand || '', sub_strand: metadata.sub_strand || topic.sub_strand || '' };
}

module.exports = { withLessonHierarchy };
