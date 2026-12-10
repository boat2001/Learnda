const { listCatalog } = require('../resourceCatalogService');
const catalog = require('../../data/resource_catalog.json');
const { CLASS_LEVEL_CODES } = require('../../config/educationStructure');

describe('published resource catalogue', () => {
  it('ships syllabuses, papers and learner materials with safe original-source links', () => {
    expect(catalog.items.length).toBeGreaterThan(700);
    expect(new Set(catalog.items.map((item) => item.id)).size).toBe(catalog.items.length);
    for (const item of catalog.items) {
      expect(new URL(item.external_url).protocol).toBe('https:');
      expect(new URL(item.source_url).protocol).toBe('https:');
      expect(item.class_levels.every((level) => CLASS_LEVEL_CODES.includes(level))).toBe(true);
      expect(item.publisher).toBeTruthy();
      expect(item.subject_slug).toBeTruthy();
    }
    for (const category of ['course_outline', 'learning_material', 'exam', 'sample_questions', 'examiner_report']) {
      expect(catalog.items.some((item) => item.category === category)).toBe(true);
    }
  });

  it('shows the existing syllabuses at each class in their band', () => {
    const files = listCatalog({ classLevel: 'JHS1', subjects: ['mathematics'], filters: { category: 'course_outline' } });
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((item) => item.subject_slug === 'mathematics' && item.category === 'course_outline')).toBe(true);
    expect(files.some((item) => item.class_levels.includes('JHS1') && item.level === 'JHS1')).toBe(true);
  });

  it('never exposes future exams, unrelated electives or resources without placement', () => {
    expect(listCatalog({ subjects: ['mathematics'] })).toEqual([]);
    expect(listCatalog({ classLevel: 'SHS3', subjects: [] })).toEqual([]);
    expect(listCatalog({ classLevel: 'B6', subjects: ['mathematics'], filters: { category: 'exam' } })).toEqual([]);
    const files = listCatalog({ classLevel: 'SHS3', subjects: ['english'], filters: { category: 'exam' } });
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((item) => item.subject_slug === 'english')).toBe(true);
  });

  it('allows Kindergarten syllabuses and learning materials, without exam papers', () => {
    const files = listCatalog({ classLevel: 'KG2', subjects: ['all_about_me', 'my_family'] });
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((item) => ['course_outline', 'learning_material'].includes(item.category))).toBe(true);
  });

  it('combines year, subject, category and search filters', () => {
    const sample = catalog.items.find((item) => item.category === 'exam' && item.year && item.level === 'SHS3');
    expect(sample).toBeDefined();
    const files = listCatalog({ classLevel: 'SHS3', subjects: [sample.subject_slug], filters: {
      category: 'exam', year: sample.year, course: sample.course, search: sample.publisher,
    } });
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((item) => item.category === 'exam' && item.year === sample.year && item.course === sample.course)).toBe(true);
  });
});
