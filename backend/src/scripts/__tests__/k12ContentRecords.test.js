const { lessonRecord, practiceRecord } = require('../k12_content/to_records');

const question = (type, extra = {}) => ({
  type,
  prompt: `A ${type} question`,
  options: type === 'multiple_choice' ? ['1', '2', '3', '4'] : type === 'true_false' ? ['True', 'False'] : [],
  answer: type === 'multiple_choice' ? '2' : type === 'true_false' ? 'True' : 'Because',
  explanation: 'Why.',
  ...extra,
});

const context = (levelGroup, classCode) => ({
  level_group: levelGroup,
  class_level_code: classCode,
  subject_slug: 'mathematics',
  term: 'Term 1',
  content_standard_code: 'JHS1.1.1.1',
  indicator_codes: ['JHS1.1.1.1.1'],
  variant: null,
});

const schoolDraft = {
  kind: 'topic_bundle',
  topic_id: 'jhs1_mathematics_1_1_1',
  context: context('JHS', 'JHS1'),
  grounding_sources: [{ title: 'MATHEMATICS', url: 'https://nacca.gov.gh/x.pdf' }],
  generation: { model: 'claude-opus-5-5', generated_at: '2026-10-17T00:00:00Z' },
  generated: {
    lesson: {
      title: 'Place value',
      description: 'Large numbers.',
      objectives: ['a', 'b', 'c'],
      chunks: [1, 2, 3].map((n) => ({ heading: `Part ${n}`, paragraphs: ['<p>Text</p>'] })),
      key_terms: [{ term: 'Digit', meaning: 'A single symbol' }],
      summary_points: ['Place value matters'],
      exercises: [question('multiple_choice'), question('true_false'), question('short_answer'), question('multiple_choice')],
    },
    practice: {
      title: 'Place value practice',
      description: 'Ten questions.',
      questions: [
        question('multiple_choice', { difficulty: 'easy', keywords: [], indicator_code: 'JHS1.1.1.1.1' }),
        question('theory', { difficulty: 'hard', keywords: ['value', 'position'], indicator_code: 'JHS1.1.1.1.1' }),
      ],
    },
    arena: [],
  },
};

const kgDraft = {
  kind: 'kg_lesson',
  topic_id: 'kg1_all_about_me_1_1',
  context: { ...context('KINDERGARTEN', 'KG1'), subject_slug: 'all_about_me' },
  grounding_sources: [],
  generated: {
    lesson: {
      title: 'My body',
      description: 'Naming body parts.',
      objectives: ['a', 'b', 'c'],
      note_for_adult: 'Children learn <names>.',
      activities: [{ heading: 'Head and toes', learning_area: 'creative_arts', materials: ['none'], steps: ['Sing', 'Point'], song_or_rhyme: 'Head and shoulders\nknees and toes' }],
      new_words: ['elbow'],
    },
  },
};

const options = { learningUnitId: 'unit-1', lessonNumber: 4, creatorId: 'user-1', file: 'content-drafts/k12/x.json' };

test('maps a school draft to a class-scoped pending lesson with a closing summary chunk', () => {
  const record = lessonRecord(schoolDraft, options);
  expect(record).toMatchObject({ learning_unit_id: 'unit-1', class_level_code: 'JHS1', lesson_number: 4, status: 'pending' });
  expect(record.lesson_document.chunks).toHaveLength(4);
  expect(record.lesson_document.chunks[3].heading).toBe('Key words and summary');
  expect(record.exercises).toHaveLength(4);
  expect(record.metadata.k12_topic_id).toBe('jhs1_mathematics_1_1_1');
  expect(record.metadata.curriculum_references[0].url).toContain('nacca.gov.gh');
});

test('maps practice to a quiz scoped the way the practice route queries it', () => {
  const record = practiceRecord(schoolDraft, options);
  expect(record.subtype).toBe('quiz');
  expect(record.metadata).toMatchObject({ class_level_code: 'JHS1', learning_unit_id: 'unit-1', subject_slug: 'mathematics' });
  expect(record.questions[1]).toMatchObject({ type: 'theory', difficulty: 'hard', indicator_code: 'JHS1.1.1.1.1', keywords: ['value', 'position'] });
});

test('turns KG activities into escaped chunks with no exercises', () => {
  const record = lessonRecord(kgDraft, options);
  expect(record.exercises).toEqual([]);
  const html = JSON.stringify(record.lesson_document.chunks);
  expect(html).toContain('&lt;names&gt;');
  expect(html).toContain('Head and shoulders<br>knees and toes');
  expect(record.lesson_document.chunks.map((c) => c.heading)).toEqual(['For the adult', 'Head and toes', 'New words']);
});
