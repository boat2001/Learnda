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
  it('preserves KG story teaching and the home connection through import', () => {
    const draft = { ...kgDraft, generated: { lesson: { ...kgDraft.generated.lesson,
      story_opening: 'Ama sees a seed.', teaching: ['A seed can grow.'], home_connection: 'Watch a plant grow.',
    } } };
    const record = lessonRecord(draft, { lessonNumber: 1 });
    expect(record.metadata.kg.story_opening).toBe('Ama sees a seed.');
    expect(record.metadata.kg.teaching).toEqual(['A seed can grow.']);
    expect(record.metadata.kg.home_connection).toBe('Watch a plant grow.');
    expect(record.lesson_document.chunks.some((c) => c.heading === 'Our story')).toBe(true);
    expect(record.exercises).toEqual([]);
  });
  it('keeps KG activities structured for the lesson player', () => {
    const record = lessonRecord(kgDraft, { learningUnitId: 'u', lessonNumber: 1, creatorId: 'c', file: 'f' });
    expect(record.exercises).toEqual([]);
    expect(record.metadata.kg.note_for_adult).toBe('Praise every answer.');
    expect(record.metadata.kg.activities[0]).toEqual({
      heading: 'Song', learning_area: 'language_literacy', materials: [], steps: ['Sing', 'Clap'], song_lines: ['Line one,', 'Line two'], illustrations: [],
    });
    expect(record.metadata.kg.activities[1].song_lines).toEqual([]);
    expect(record.metadata.kg.story_illustrations).toEqual([]);
    expect(record.metadata.kg.home_illustrations).toEqual([]);
  });

  it('stacks KG pictures, drawings and credited photos, for the child to swipe through', () => {
    const lesson = kgDraft.generated.lesson;
    const photo = {
      image_url: '/lesson-images/photos/roots.webp', alt: 'Roots in soil', caption: 'Real roots',
      credit: '“Roots” by A. Photographer, CC BY 2.0', credit_url: 'https://www.flickr.com/photos/x/1', license_url: 'https://creativecommons.org/licenses/by/2.0/',
    };
    const draft = { ...kgDraft, generated: { lesson: {
      ...lesson,
      story_illustration: { image_url: '/lesson-images/story.svg', alt: 'A plant' },
      story_illustrations: [photo, { alt: 'no image, dropped' }],
      home_illustrations: [photo],
      activities: [{ ...lesson.activities[0], illustrations: [{ image_url: '/lesson-images/song.svg', alt: 'Parts', caption: 'Point and sing' }] }, lesson.activities[1]],
    } } };
    const { kg } = lessonRecord(draft, { lessonNumber: 1 }).metadata;
    expect(kg.story_illustrations.map((p) => p.image_url)).toEqual(['/lesson-images/story.svg', photo.image_url]);
    expect(kg.story_illustrations[1]).toMatchObject({ credit: photo.credit, credit_url: photo.credit_url, license_url: photo.license_url });
    expect(kg.home_illustrations).toHaveLength(1);
    expect(kg.activities[0].illustrations[0]).toMatchObject({ image_url: '/lesson-images/song.svg', caption: 'Point and sing' });
    expect(kg.activities[1].illustrations).toEqual([]);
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
    expect(record.lesson_document.chunks[0].illustrations).toBeUndefined();
  });

  it('keeps a school page’s credited photos beside its drawing', () => {
    const photo = { image_url: '/photos/castle.webp', alt: 'A castle', caption: 'Cape Coast Castle', credit: '“Castle” by A, CC BY 2.0', credit_url: 'https://flickr.com/x', license_url: 'https://cc/by' };
    const draft = {
      ...kgDraft,
      kind: 'topic_bundle',
      context: { ...context, level_group: 'PRIMARY', class_level_code: 'B3', subject_slug: 'history' },
      generated: { lesson: {
        title: 'Forts', description: 'd', objectives: ['a', 'b', 'c'],
        chunks: [{ heading: 'One', paragraphs: ['<p>x</p>'], illustration: { image_url: '/drawing.svg' }, illustrations: [photo, { alt: 'no image' }] }],
        key_terms: [], summary_points: [], exercises: [],
      } },
    };
    const [chunk] = lessonRecord(draft, { lessonNumber: 1 }).lesson_document.chunks;
    expect(chunk.illustration.image_url).toBe('/drawing.svg');
    expect(chunk.illustrations).toHaveLength(1);
    expect(chunk.illustrations[0]).toMatchObject({ image_url: photo.image_url, credit: photo.credit, credit_url: photo.credit_url, license_url: photo.license_url });
  });
});
