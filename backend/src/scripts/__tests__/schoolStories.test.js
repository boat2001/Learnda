const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { walkDrafts } = require('../import_k12_drafts');
const { enrich, storiesFor } = require('../refresh_school_stories');
const { lessonRecord } = require('../k12_content/to_records');
const clone = (value) => JSON.parse(JSON.stringify(value));
const allDrafts = walkDrafts(path.resolve(__dirname, '../../../content-drafts/k12/PRIMARY')).map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));

describe.each([['B2', 148], ['B3', 163], ['B4', 222], ['B5', 238]])('%s reviewed lessons', (classCode, count) => {
const drafts = allDrafts.filter((draft) => draft.context.class_level_code === classCode);
it('covers every topic, imports teaching and preserves identity, grounding and lesson answers', () => {
  const stories = storiesFor(classCode);
  expect(drafts).toHaveLength(count);
  expect(Object.keys(stories)).toHaveLength(count);
  const openings = new Set();
  for (const draft of drafts) {
    const record = lessonRecord(draft, { lessonNumber: 1 });
    expect(record.metadata.k12_topic_id).toBe(draft.topic_id);
    expect(record.metadata.curriculum_references).toEqual(draft.grounding_sources);
    expect(record.class_level_code).toBe(classCode);
    expect(record.exercises).toHaveLength(draft.generated.lesson.exercises.length);
    expect(draft.generated.lesson.summary_points.every((point) => /^I\b/.test(point))).toBe(true);
    openings.add(draft.generated.lesson.description);
    for (const q of draft.generated.lesson.exercises) if (['multiple_choice', 'true_false'].includes(q.type)) expect(q.options).toContain(q.answer);
  }
  expect(openings.size).toBe(count);
});

it('can rebuild a class without duplicating sections or repeatedly changing first-person recaps', () => {
  for (const source of drafts) {
    // First-person conversion has its own frontend tests. Existing first-person
    // data must also survive the synchronous editorial pass unchanged.
    const draft = enrich(clone(source), classCode, storiesFor(classCode), (point) => point);
    const once = clone(draft);
    enrich(draft, classCode, storiesFor(classCode), (point) => point);
    expect(draft).toEqual(once);
    expect(draft.context).toEqual(source.context);
    expect(draft.generated.lesson.chunks.filter((chunk) => chunk.editorial_section?.startsWith(`${classCode.toLowerCase()}_story_`))).toHaveLength(3);
  }
});

it('loads the real shared learner-voice helper in the editorial CLI without writing', () => {
  const output = execFileSync(process.execPath, [require.resolve('../refresh_school_stories'), `--class=${classCode}`], { encoding: 'utf8' });
  expect(output).toContain(`${classCode}: ${count} lessons previewed.`);
});
});

it('refuses an unreviewed class rather than generating generic substitutes', () => {
  expect(() => storiesFor('B99')).toThrow('No reviewed story bank');
});
