const fs = require('fs');
const path = require('path');
const { walkDrafts } = require('../import_k12_drafts');
const { lessonRecord } = require('../k12_content/to_records');

it('imports authored teaching for every KG topic, with more depth in KG2 and no scored lesson questions', () => {
  const root = path.resolve(__dirname, '../../../content-drafts/k12/KINDERGARTEN');
  const files = walkDrafts(root);
  expect(files).toHaveLength(56);
  const stories = new Set();
  files.forEach((file) => {
    const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
    const record = lessonRecord(draft, { lessonNumber: 1 });
    const kg = record.metadata.kg;
    expect(kg.story_opening.length).toBeGreaterThan(40);
    stories.add(kg.story_opening);
    expect(kg.teaching).toHaveLength(draft.context.class_level_code === 'KG1' ? 1 : 2);
    expect(kg.home_connection.length).toBeGreaterThan(30);
    expect(kg.activities.length).toBeGreaterThanOrEqual(3);
    expect(record.exercises).toEqual([]);
    expect(record.metadata.k12_topic_id).toBe(draft.topic_id);
    expect(record.metadata.curriculum_references).toEqual(draft.grounding_sources);
  });
  expect(stories.size).toBe(28);
});
