const { describeResource, organisedPath } = require('../resourceLibraryMetadata');

it('names historical exam papers by exam, subject, year, session and paper number', () => {
  const item = { title: 'core maths wassce Paper 2 nov 2017', category: 'exam', subject_slug: 'mathematics', course: 'Mathematics', level_group: 'SHS', class_levels: ['SHS3'], year: '2017' };
  expect(describeResource(item).file_name).toBe('WASSCE - Core Mathematics - 2017 - November - Paper 2.pdf');
  expect(organisedPath(item, 'abcdef1234')).toBe('past-questions/WASSCE/Core Mathematics/2017/WASSCE - Core Mathematics - 2017 - November - Paper 2.pdf');
  expect(describeResource({ ...item, title: 'core maths sssce Paper 1 1993', year: '1993' }).exam_series).toBe('SSSCE');
});

it('identifies teaching editions and derives the SHS year from the actual cover', () => {
  const info = describeResource({ title: 'LM Chemistry Section 3 TV', category: 'learning_material', course: 'Chemistry', level_group: 'SHS', class_levels: ['SHS1', 'SHS2', 'SHS3'] }, 'Chemistry for Senior High Schools Year 2');
  expect(info.category).toBe('teacher_guide');
  expect(info.class_levels).toEqual(['SHS2']);
  expect(info.title).toContain('Section 3');
  expect(info.title).toContain('Teacher Edition');
});

it('distinguishes marking schemes, worked answers and actual sample questions', () => {
  const base = { category: 'sample_questions', course: 'Science', class_levels: ['JHS3'] };
  expect(describeResource({ ...base, title: 'KEYS FOR SCIENCE SET 1 MCQ' }).category).toBe('marking_scheme');
  expect(describeResource({ ...base, title: 'WASSCE English June 2022 Answers' }).category).toBe('worked_solutions');
  expect(describeResource({ ...base, title: 'SCIENCE SET 2 SAMPLE QUESTIONS' }).category).toBe('sample_questions');
});

it('retains published syllabus dates and language variants without unsafe filename characters', () => {
  const info = describeResource({ title: 'Social Studies', course: 'Social Studies', category: 'course_outline', class_levels: ['JHS1', 'JHS2', 'JHS3'] }, 'CURRICULUM FOR JHS SEPTEMBER 2020');
  expect(info.title).toContain('September 2020');
  const ga = describeResource({ title: 'Ghanaian Language (Ga) BECE 2025', subject_slug: 'ghanaian_language', course: 'Ghanaian Language', category: 'exam', class_levels: ['JHS3'], year: '2025' });
  expect(ga.file_name).toBe('BECE - Ghanaian Language - 2025 - Ga.pdf');
  expect(ga.file_name).not.toMatch(/[<>:"/\\|?*]/);
});

it('preserves distinct theory, objective, practical and Part A/B papers', () => {
  const item = { title: 'WASSCE Chemistry 2013 Paper 2 Part A Objectives', category: 'exam', subject_slug: 'chemistry', course: 'Chemistry', level_group: 'SHS', class_levels: ['SHS3'], year: '2013' };
  expect(describeResource(item).title).toContain('Paper 2 - Part A - Objective');
  const theory = describeResource({ ...item, title: 'WASSCE Chemistry 2013 Paper 2 Part B Theory' });
  expect(theory.title).toContain('Paper 2 - Part B - Theory');
  expect(theory.file_name).not.toBe(describeResource(item).file_name);
});
