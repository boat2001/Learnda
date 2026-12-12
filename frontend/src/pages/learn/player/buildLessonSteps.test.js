import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLessonSteps } from './buildLessonSteps.js';

const lesson = {
  title: 'Growing beans', metadata: { class_level_code: 'B2' },
  lesson_document: { chunks: [
    { id: 'start', heading: 'A seed', paragraphs: [{ body_html: '<p>A seed grows.</p>' }] },
    { id: 'later', heading: 'What it needs', paragraphs: [{ body_html: '<p>It needs water and air.</p>' }] },
  ] },
  exercises: [
    { prompt: 'What does a seed need?', answer: 'Water', options: ['Water', 'Paint'] },
    { prompt: 'What grows?', answer: 'A seed' },
    { prompt: 'What else does it need?', answer: 'Air' },
  ],
};

test('all teaching precedes every question even when counts and topics differ', () => {
  const steps = buildLessonSteps(lesson);
  assert.deepEqual(steps.map((s) => s.kind), ['intro', 'read', 'read', 'check', 'check', 'check', 'finish']);
  assert.equal(steps.filter((s) => s.kind === 'check').length, 3);
  assert.match(steps.find((s) => s.kind === 'check').context.html, /water and air/);
});

test('a missing teaching document cannot become a question-only lesson', () => {
  assert.equal(buildLessonSteps({ ...lesson, lesson_document: { chunks: [] } }).some((s) => s.kind === 'check'), false);
});

test('the recap presents old metadata in the learner’s own voice', () => {
  const steps = buildLessonSteps({ ...lesson, metadata: { ...lesson.metadata,
    summary_points: ['Ask open questions and give full answers.', 'A week has seven days.'],
  } });
  assert.deepEqual(steps.find((step) => step.kind === 'recap').points, [
    'I will ask open questions and give full answers.', 'I know that a week has seven days.',
  ]);
});

test('KG teaches through its story and activities without scored checks', () => {
  const steps = buildLessonSteps({ ...lesson, metadata: {
    class_level_code: 'KG1', kg: { story_opening: 'Meet Esi.', teaching: ['Seeds can grow.'],
      home_connection: 'Look at a plant.', activities: [{ heading: 'Plant together', steps: ['Watch', 'Try'] }] },
  } });
  assert.deepEqual(steps.map((s) => s.kind), ['kg-intro', 'activity', 'kg-finish']);
  assert.equal(steps[0].story, 'Meet Esi.');
  assert.deepEqual(steps[0].teaching, ['Seeds can grow.']);
  assert.equal(steps.at(-1).homeConnection, 'Look at a plant.');
  assert.equal(steps[0].illustration, null);
});

test('KG story and activity pictures reach their pages', () => {
  const story = { image_url: '/story.svg', alt: 'A plant' };
  const song = { image_url: '/song.svg', alt: 'Parts', caption: 'Root, stem' };
  const steps = buildLessonSteps({ ...lesson, metadata: {
    class_level_code: 'KG1', kg: { story_opening: 'Meet Esi.', story_illustration: story,
      activities: [{ heading: 'Song', steps: ['Sing'], illustration: song }, { heading: 'Draw', steps: ['Draw'] }] },
  } });
  assert.deepEqual(steps[0].illustration, story);
  assert.deepEqual(steps[1].activity.illustration, song);
  assert.equal(steps[2].activity.illustration, undefined);
});

test('a page with a balance puzzle is followed by a try-it step', () => {
  const withScale = { ...lesson, lesson_document: { chunks: [
    lesson.lesson_document.chunks[0],
    { ...lesson.lesson_document.chunks[1], interactive: { type: 'balance', puzzles: [{ left: '2x + 3', right: '11', guess: true }, { left: 'x', right: 'nonsense' }] } },
  ] } };
  const steps = buildLessonSteps(withScale);
  assert.deepEqual(steps.map((s) => s.kind), ['intro', 'read', 'read', 'play', 'check', 'check', 'check', 'finish']);
  const play = steps.find((s) => s.kind === 'play');
  assert.equal(play.puzzles.length, 1);
  assert.equal(play.puzzles[0].x, 4);
  assert.equal(buildLessonSteps({ ...lesson, lesson_document: { chunks: [{ ...lesson.lesson_document.chunks[0], interactive: { type: 'balance', left: 'x', right: '2x' } }] } }).some((s) => s.kind === 'play'), false);
});
