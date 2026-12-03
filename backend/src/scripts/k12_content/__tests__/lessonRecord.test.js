const { lessonRecord } = require('../to_records');

const context = {
  level_group: 'KINDERGARTEN', class_level_code: 'KG1', subject_slug: 'all_about_me', term: 'Term 1',
  content_standard_code: 'KG1.1.1', indicator_codes: ['KG1.1.1.1.1'], variant: null,
};

const kgDraft = {
  kind: 'kg_lesson',
  topic_id: 'kg1_all_about_me_1_1',
  context,
  grounding_sources: [],
  generated: {
    lesson: {
      title: 'I Am Special',
      description: 'A lesson.',
      objectives: ['a', 'b', 'c'],
      note_for_adult: 'Praise every answer.',
      activities: [
        { heading: 'Song', learning_area: 'language_literacy', materials: [], steps: ['Sing', 'Clap'], song_or_rhyme: 'Line one,\nLine two\n' },
        { heading: 'Count', learning_area: 'numeracy', materials: ['Stones'], steps: ['Count'], song_or_rhyme: '' },
      ],
      new_words: ['head'],
    },
  },
};

describe('lessonRecord', () => {
  it('keeps KG activities structured for the lesson player', () => {
    const record = lessonRecord(kgDraft, { learningUnitId: 'u', lessonNumber: 1, creatorId: 'c', file: 'f' });
    expect(record.exercises).toEqual([]);
    expect(record.metadata.kg.note_for_adult).toBe('Praise every answer.');
    expect(record.metadata.kg.activities[0]).toEqual({
      heading: 'Song', learning_area: 'language_literacy', materials: [], steps: ['Sing', 'Clap'], song_lines: ['Line one,', 'Line two'],
    });
    expect(record.metadata.kg.activities[1].song_lines).toEqual([]);
  });

  it('stores summary points for school lessons and no KG block', () => {
    const draft = {
      ...kgDraft,
      kind: 'topic_bundle',
      context: { ...context, level_group: 'PRIMARY', class_level_code: 'B3', subject_slug: 'mathematics' },
      generated: {
        lesson: {
          title: 'Place value', description: 'd', objectives: ['a', 'b', 'c'],
          chunks: [{ heading: 'One', paragraphs: ['<p>x</p>'] }],
          key_terms: [{ term: 't', meaning: 'm' }], summary_points: [' Remember this. '], exercises: [],
        },
      },
    };
    const record = lessonRecord(draft, { learningUnitId: 'u', lessonNumber: 1, creatorId: 'c', file: 'f' });
    expect(record.metadata.summary_points).toEqual(['Remember this.']);
    expect(record.metadata.kg).toBeNull();
  });
});
