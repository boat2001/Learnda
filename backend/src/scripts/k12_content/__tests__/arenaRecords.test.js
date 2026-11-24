const { arenaRecords } = require('../to_records');

const draft = {
  topic_id: 'b6_rme_1_1_1',
  context: { level_group: 'PRIMARY', class_level_code: 'B6', subject_slug: 'rme', topic_title: 'God the Creator' },
  generated: {
    arena: [
      { type: 'multiple_choice', prompt: 'All-knowing:', options: ['omniscient', 'omnipotent', 'omnipresent', 'eternal'], answer: 'omniscient', explanation: 'Omniscient.', round: 'speed', time_limit_seconds: 10 },
      { type: 'short_answer', prompt: 'Why does the canoe move?', options: [], answer: 'He pushes the canoe backwards as he jumps forward', explanation: '', round: 'problem', time_limit_seconds: 300 },
      { type: 'true_false', prompt: 'Gye Nyame means “except God”.', options: ['True', 'False'], answer: 'True', explanation: 'Yes.', round: 'riddle', time_limit_seconds: 2 },
      { type: 'short_answer', prompt: 'Pure and without sin?', options: ['ignored'], answer: 'Holy', explanation: 'Holiness.', round: 'unknown', time_limit_seconds: 10 },
    ],
  },
};

test('maps playable Arena items with their draft position and class scope', () => {
  const rows = arenaRecords(draft, { learningUnitId: 'unit-1' });
  // The long short answer is left out; positions still point at the draft.
  expect(rows.map((row) => row.position)).toEqual([0, 2, 3]);
  expect(rows[0]).toMatchObject({
    k12_topic_id: 'b6_rme_1_1_1', class_level_code: 'B6', level_group: 'PRIMARY', subject_slug: 'rme',
    learning_unit_id: 'unit-1', topic_title: 'God the Creator', round: 'speed', type: 'multiple_choice', time_limit_seconds: 10,
  });
});

test('keeps known rounds, falls back to general, clamps time limits and drops short-answer options', () => {
  const rows = arenaRecords(draft, { learningUnitId: null });
  expect(rows[1]).toMatchObject({ round: 'riddle', time_limit_seconds: 8 });
  expect(rows[2]).toMatchObject({ round: 'general', options: [] });
});

test('returns nothing for a draft without Arena items', () => {
  expect(arenaRecords({ ...draft, generated: {} }, { learningUnitId: null })).toEqual([]);
});
