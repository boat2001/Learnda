import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCollection, legacyResourcePath } from './collections.js';

test('Past Questions defaults to exam papers, while the file library excludes question categories', () => {
  assert.equal(getCollection('questions').filter, 'exam');
  const fileCategories = getCollection('files').filter.split(',');
  for (const category of ['course_outline', 'learning_material', 'teacher_guide', 'examiner_report']) assert.ok(fileCategories.includes(category));
  for (const category of ['exam', 'marking_scheme', 'worked_solutions', 'sample_questions']) assert.ok(!fileCategories.includes(category));
});

test('schemes and practice questions have separate tabs and existing syllabus links reach Files & Resources', () => {
  assert.equal(getCollection('questions', 'answers-solutions').filter, 'marking_scheme,worked_solutions');
  assert.equal(getCollection('questions', 'past-quizzes').filter, 'sample_questions,quiz_internal,quiz_external');
  assert.equal(legacyResourcePath('course-outlines'), '/files/course-outlines');
  assert.equal(legacyResourcePath('learning-materials'), '/files/learning-materials');
  assert.equal(legacyResourcePath(), '/past-questions');
});
