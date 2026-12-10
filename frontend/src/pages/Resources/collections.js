export const QUESTION_CATEGORIES = {
  'past-exams': ['Past papers', 'exam'],
  'answers-solutions': ['Marking schemes & answers', 'marking_scheme,worked_solutions'],
  'past-quizzes': ['Sample & practice questions', 'sample_questions,quiz_internal,quiz_external'],
};

export const FILE_CATEGORIES = {
  'course-outlines': ['Syllabuses', 'course_outline,curriculum_policy'],
  'learning-materials': ['Learning materials & notes', 'learning_material,course_notes'],
  'teaching-guides': ['Teaching guides', 'teacher_guide'],
  'examiner-reports': ['Examiner reports & guides', 'examiner_report,exam_guide'],
};

export function getCollection(mode, category) {
  const isFiles = mode === 'files';
  const categories = isFiles ? FILE_CATEGORIES : QUESTION_CATEGORIES;
  const selected = categories[category];
  return {
    isFiles, categories, basePath: isFiles ? '/files' : '/past-questions',
    title: selected?.[0] || (isFiles ? 'Files & Resources' : 'Past Questions'),
    filter: selected?.[1] || (isFiles ? Object.values(FILE_CATEGORIES).map((item) => item[1]).join(',') : 'exam'),
  };
}

export function legacyResourcePath(category) {
  return `${FILE_CATEGORIES[category] ? '/files' : '/past-questions'}${category ? `/${category}` : ''}`;
}
