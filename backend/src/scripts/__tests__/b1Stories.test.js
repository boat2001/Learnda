const fs = require('fs');
const path = require('path');
const { walkDrafts } = require('../import_k12_drafts');
const { enrich, stories } = require('../refresh_b1_stories');
const { lessonRecord } = require('../k12_content/to_records');

const files = walkDrafts(path.resolve(__dirname, '../../../content-drafts/k12/PRIMARY'));
const drafts = files.map((file) => JSON.parse(fs.readFileSync(file, 'utf8'))).filter((draft) => draft.context.class_level_code === 'B1');
const clone = (value) => JSON.parse(JSON.stringify(value));

it('covers every B1 topic with distinct authored teaching and preserves lesson identity and answers on import', () => {
  expect(drafts).toHaveLength(146);
  expect(Object.keys(stories)).toHaveLength(146);
  const openings = new Set();
  const subjects = new Set();
  for (const draft of drafts) {
    const record = lessonRecord(draft, { lessonNumber: 1 });
    openings.add(draft.generated.lesson.chunks[0].paragraphs.join(''));
    subjects.add(draft.context.subject_slug);
    expect(record.metadata.k12_topic_id).toBe(draft.topic_id);
    expect(record.class_level_code).toBe('B1');
    expect(record.metadata.curriculum_references).toEqual(draft.grounding_sources);
    expect(record.exercises).toHaveLength(draft.generated.lesson.exercises.length);
    expect(record.metadata.kg).toBeNull();
    for (const q of draft.generated.lesson.exercises) {
      expect(q.prompt.trim()).not.toBe('');
      if (q.type === 'multiple_choice' || q.type === 'true_false') expect(q.options).toContain(q.answer);
    }
  }
  expect(subjects.size).toBe(8);
  expect(openings.size).toBe(146);
});

it('can be reapplied without duplicating teaching, changing question answers or dropping the underlying topic', () => {
  for (const source of drafts) {
    const draft = enrich(clone(source));
    const once = clone(draft);
    enrich(draft);
    expect(draft).toEqual(once);
    expect(draft.context).toEqual(source.context);
    expect(draft.generated.lesson.exercises.map((q) => q.answer)).toEqual(source.generated.lesson.exercises.map((q) => q.answer));
    const model = draft.generated.lesson.chunks.find((chunk) => chunk.editorial_section === 'b1_story_model');
    expect(model.paragraphs.length).toBeGreaterThan(1);
    expect(draft.generated.lesson.chunks.at(-1).editorial_section).toBe('b1_story_everyday');
  }
});

it('keeps the editorial pass within the requested class', () => {
  const draft = clone(drafts[0]);
  draft.context.class_level_code = 'B2';
  expect(() => enrich(draft)).toThrow('only for B1');
});
