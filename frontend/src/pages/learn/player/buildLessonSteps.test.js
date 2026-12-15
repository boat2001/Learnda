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
  assert.deepEqual(steps[0].pictures, []);
  assert.deepEqual(steps.at(-1).credits, []);
});

test('a school page stacks its drawing then its photos, and the finish page lists photo credits', () => {
  const drawing = { image_url: '/drawing.svg', alt: 'Drawing' };
  const photo = { image_url: '/castle.webp', alt: 'Castle', credit: '“Castle” by A, CC BY 2.0', credit_url: 'https://flickr.com/x', license_url: 'https://cc/by' };
  const withPhotos = { ...lesson, lesson_document: { chunks: [
    { id: 'c0', heading: 'Forts', paragraphs: [{ body_html: '<p>Forts.</p>' }], illustration: drawing, illustrations: [photo] },
    { id: 'c1', heading: 'Castles', paragraphs: [{ body_html: '<p>Castles.</p>' }], illustrations: [photo] },
  ] } };
  const steps = buildLessonSteps(withPhotos);
  const reads = steps.filter((s) => s.kind === 'read');
  assert.deepEqual(reads[0].pictures, [drawing, photo]);
  assert.deepEqual(reads[1].pictures, [photo]);
  assert.deepEqual(steps.at(-1).credits, [{ credit: photo.credit, creditUrl: photo.credit_url, licenseUrl: photo.license_url }]);
});

test('KG picture stacks reach their pages and photo credits are listed once', () => {
  const story = { image_url: '/story.svg', alt: 'A plant' };
  const photo = { image_url: '/roots.webp', alt: 'Roots', credit: '“Roots” by A, CC BY 2.0', credit_url: 'https://flickr.com/x', license_url: 'https://cc/by' };
  const song = { image_url: '/song.svg', alt: 'Parts', caption: 'Root, stem' };
  const steps = buildLessonSteps({ ...lesson, metadata: {
    class_level_code: 'KG1', kg: { story_opening: 'Meet Esi.', story_illustrations: [story, photo], home_illustrations: [photo],
      activities: [{ heading: 'Song', steps: ['Sing'], illustrations: [song] }, { heading: 'Draw', steps: ['Draw'], illustration: song }] },
  } });
  assert.deepEqual(steps[0].pictures, [story, photo]);
  assert.deepEqual(steps[1].activity.illustrations, [song]);
  assert.deepEqual(steps[2].activity.illustrations, [song], 'a single picture still works');
  assert.deepEqual(steps.at(-1).homePictures, [photo]);
  assert.deepEqual(steps.at(-1).credits, [{ credit: photo.credit, creditUrl: photo.credit_url, licenseUrl: photo.license_url }]);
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
