import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classSpan, duplicateKey, shortPublisher } from './cardText.js';

const paper = (over) => ({ course: 'English Language', category: 'exam', exam_series: 'BECE', year: 2024, level: 'JHS3', ...over });

test('the same paper from different sites is one file, other sittings and parts are not', () => {
  const a = duplicateKey(paper({ title: 'BECE - English Language - 2024', publisher: 'UnihubGh' }), 'Past paper');
  assert.equal(a, duplicateKey(paper({ title: 'BECE - English Language - 2024', publisher: 'Lanbuk' }), 'Past paper'));
  assert.notEqual(a, duplicateKey(paper({ title: 'BECE - English Language - 2023', year: 2023 }), 'Past paper'));
  assert.notEqual(a, duplicateKey(paper({ title: 'BECE - English Language - 2024 - Paper 2' }), 'Past paper'));
});

test('syllabuses for different classes stay apart, while a filing year does not split copies', () => {
  const syllabus = (levels, year = null) => ({ title: `${levels[0]}-${levels.at(-1)} - Mathematics - Syllabus`, course: 'Mathematics', category: 'course_outline', class_levels: levels, year });
  assert.notEqual(duplicateKey(syllabus(['B1', 'B2', 'B3']), 'Syllabus'), duplicateKey(syllabus(['B4', 'B5', 'B6']), 'Syllabus'));
  assert.equal(duplicateKey(syllabus(['JHS1', 'JHS2', 'JHS3'], 2021), 'Syllabus'), duplicateKey(syllabus(['JHS1', 'JHS2', 'JHS3']), 'Syllabus'));
});

test('class spans and publisher names read nicely', () => {
  assert.equal(classSpan({ class_levels: ['B4', 'B5', 'B6'] }), 'Basic 4–6');
  assert.equal(classSpan({ level: 'JHS3' }), 'JHS 3');
  assert.equal(shortPublisher('National Council for Curriculum and Assessment (NaCCA)'), 'NaCCA');
  assert.equal(shortPublisher('Ministry of Education curriculum resources (JHS)'), 'Ministry of Education');
  assert.equal(shortPublisher('Lanbuk'), 'Lanbuk');
});

test('only files for the learner’s own class are kept', async () => {
  const { isForClass } = await import('./cardText.js');
  assert.ok(isForClass({ class_levels: ['JHS1', 'JHS2', 'JHS3'] }, 'JHS3'));
  assert.ok(isForClass({ level: 'JHS3' }, 'JHS3'));
  assert.ok(!isForClass({ level: 'JHS3' }, 'JHS2'));
  assert.ok(!isForClass({ class_levels: ['B1', 'B2', 'B3'] }, 'B6'));
  assert.ok(!isForClass({ level: 'B6' }, null));
});
