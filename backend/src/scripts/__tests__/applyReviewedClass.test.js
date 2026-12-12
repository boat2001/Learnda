const fs = require('fs');
const path = require('path');
const { planLessons } = require('../apply_reviewed_class');
const file = 'content-drafts/k12/PRIMARY/mathematics/B2/b2_mathematics_1_2_1.json';
const draft = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../..', file), 'utf8'));
const existing = { id: 'stable-lesson-id', class_level_code: 'B2', lesson_number: 7,
  learning_unit_id: 'unit', creator_id: 'original-creator', status: 'published', published_at: '2025-01-01',
  metadata: { k12_topic_id: draft.topic_id, unrelated_setting: 'keep me' } };

it('plans content fields without changing IDs, owners, publication or unrelated metadata', () => {
  const [plan] = planLessons('B2', [{ draft, file }], [existing]);
  expect(plan.id).toBe(existing.id);
  expect(plan.changes).not.toHaveProperty('id');
  expect(plan.changes).not.toHaveProperty('creator_id');
  expect(plan.changes).not.toHaveProperty('status');
  expect(plan.changes).not.toHaveProperty('published_at');
  expect(plan.changes.metadata.unrelated_setting).toBe('keep me');
  expect(plan.changes.metadata.k12_topic_id).toBe(draft.topic_id);
});
it('refuses missing, duplicate or wrong-class database topics', () => {
  expect(() => planLessons('B2', [{ draft, file }], [])).toThrow('counts differ');
  expect(() => planLessons('B2', [{ draft, file }], [existing, existing])).toThrow('Duplicate');
  expect(() => planLessons('B2', [{ draft, file }], [{ ...existing, class_level_code: 'B3' }])).toThrow('mismatch');
});
it('refuses unreviewed source material', () => {
  expect(() => planLessons('B2', [{ draft: { ...draft, editorial: {} }, file }], [existing])).toThrow('editorial review');
});
