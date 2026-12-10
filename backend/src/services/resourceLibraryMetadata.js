const clean = (value) => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’‘]/g, "'").replace(/[–—_]/g, '-').replace(/\s+/g, ' ').trim();
const safeSegment = (value, limit = 100) => clean(value).replace(/&/g, ' and ')
  .replace(/[<>:"/\\|?*]/g, '').split('').filter((letter) => letter.charCodeAt(0) >= 32).join('')
  .replace(/\s+/g, ' ').replace(/[. ]+$/g, '').slice(0, limit).trim() || 'General';

const CATEGORY_FOLDERS = {
  exam: 'past-questions', marking_scheme: 'marking-schemes', worked_solutions: 'worked-solutions',
  sample_questions: 'sample-questions', quiz_internal: 'practice-papers', quiz_external: 'practice-papers',
  course_outline: 'syllabuses', curriculum_policy: 'syllabuses', learning_material: 'learning-materials',
  teacher_guide: 'guides/teaching', examiner_report: 'guides/examiner-reports', exam_guide: 'guides/exam-guides',
  course_notes: 'study-notes', other: 'other-resources',
};
const CATEGORY_LABELS = {
  exam: 'Past Paper', marking_scheme: 'Marking Scheme', worked_solutions: 'Questions and Answers',
  sample_questions: 'Sample Questions', quiz_internal: 'Practice Paper', quiz_external: 'Practice Paper',
  course_outline: 'Syllabus', curriculum_policy: 'Curriculum Guide', learning_material: 'Learning Material',
  teacher_guide: 'Teaching Guide', examiner_report: 'Examiner Report', exam_guide: 'Exam Guide', course_notes: 'Study Notes',
};

function describeResource(item, coverText = '') {
  const original = clean(item.original_title || item.title).replace(/[-_]+/g, ' ');
  const cover = clean(coverText).slice(0, 7000);
  let category = item.original_category || item.category;
  const teacher = /\bTV\b|\bTVersion\b|teacher(?:s|s')?\s*(?:version|edition|manual|guide)|teachers?['’]?\s+version/i.test(original);
  if (category === 'learning_material' && (teacher || /teacher(?:'s|s')?\s+(?:version|edition|manual|guide)/i.test(cover.slice(0, 1500)))) category = 'teacher_guide';
  if (['sample_questions', 'marking_scheme', 'worked_solutions', 'exam'].includes(category)) {
    if (/marking|\bscheme\b|\bkeys?\s+for\b|\banswer\s+key\b/i.test(original)
      || /(?:final |draft )?marking scheme/i.test(cover.slice(0, 1500))) category = 'marking_scheme';
    else if (/\banswers\b|worked solutions|questions and answers/i.test(original)) category = 'worked_solutions';
  }
  const group = item.level_group || (/^SHS/.test(item.class_levels?.[0]) ? 'SHS'
    : /^JHS/.test(item.class_levels?.[0]) ? 'JHS' : /^KG/.test(item.class_levels?.[0]) ? 'KINDERGARTEN' : 'PRIMARY');
  let classLevels = item.class_levels || [];
  const yearMatch = original.match(/\byear\s*([123])\b/i) || cover.slice(0, 1500).match(/\byear\s*([123])\b/i);
  if (group === 'SHS' && ['learning_material', 'teacher_guide'].includes(category) && yearMatch) classLevels = [`SHS${yearMatch[1]}`];
  const series = /\bSSSCE\b/i.test(original) ? 'SSSCE' : /\bWASSCE\b/i.test(original) ? 'WASSCE'
    : /\bBECE\b/i.test(original) ? 'BECE' : null;
  const year = item.year || original.match(/\b(?:19|20)\d{2}\b/)?.[0] || null;
  const subject = clean(item.course || item.subject || 'General');
  const accounting = original.match(/financial accounting|cost accounting|book keeping/i);
  const legacyArt = original.match(/graphic design|general knowledge in art|basketry|leatherwork|textiles/i);
  const examSubject = series && item.subject_slug === 'art_design_studio' && legacyArt ? legacyArt[0].replace(/\b\w/g, (letter) => letter.toUpperCase())
    : series && group === 'SHS' && item.subject_slug === 'mathematics' ? 'Core Mathematics'
    : series && item.subject_slug === 'additional_mathematics' ? 'Elective Mathematics'
    : series && item.subject_slug === 'accounting' && accounting ? accounting[0].replace(/\b\w/g, (letter) => letter.toUpperCase()) : subject;
  const band = classLevels.length > 1 ? `${classLevels[0]}-${classLevels.at(-1)}` : classLevels[0] || group;
  const parts = [series || band, examSubject];
  if (series && year) parts.push(String(year));
  const month = original.match(/\b(nov(?:ember)?|jun(?:e)?|may|dec(?:ember)?)\b/i);
  if (series && month) parts.push(({ nov: 'November', november: 'November', jun: 'June', june: 'June', may: 'May', dec: 'December', december: 'December' })[month[1].toLowerCase()]);
  if (/\bprivate\b|\bnovdec\b/i.test(original)) parts.push('Private Candidates');
  if (category !== 'exam') parts.push(CATEGORY_LABELS[category] || 'Resource');
  if (['course_outline', 'curriculum_policy'].includes(category)) {
    const publication = cover.slice(0, 2000).match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    if (publication) parts.push(`${publication[1][0].toUpperCase()}${publication[1].slice(1).toLowerCase()} ${publication[2]}`);
  }
  const paper = original.match(/\bpaper\s*([123])(?:\s*(?:and|&|\+)?\s*([123]))?\b/i)
    || (category === 'exam' ? original.match(/\b([123])\s+([123])$/) : null);
  if (paper) parts.push(paper[2] ? `Papers ${paper[1]} and ${paper[2]}` : `Paper ${paper[1]}`);
  const part = original.match(/\bpart\s*([AB])\b/i);
  if (part) parts.push(`Part ${part[1].toUpperCase()}`);
  if (series && ['exam', 'worked_solutions', 'marking_scheme'].includes(category)) {
    const theory = /\btheory\b/i.test(original);
    const objective = /\bobjectives?\b/i.test(original);
    if (theory || objective) parts.push(theory && objective ? 'Objective and Theory' : theory ? 'Theory' : 'Objective');
    if (/\bpractical\b/i.test(original)) parts.push('Practical');
  }
  for (const label of ['section', 'module', 'book', 'unit', 'set']) {
    const match = original.match(new RegExp(`\\b${label}\\s*(\\d+)\\b`, 'i'));
    if (match) parts.push(`${label[0].toUpperCase()}${label.slice(1)} ${match[1]}`);
  }
  if (item.subject_slug === 'home_economics') {
    const topic = original.match(/food\s+and\s+nutrition|clothing\s+and\s+textiles|management\s+in\s+living/i);
    if (topic) parts.push(topic[0].replace(/\b\w/g, (letter) => letter.toUpperCase()));
  }
  const dialects = [/akuap(?:e|i)m/i, /asante|asantse/i, /fante/i, /\bga\b/i, /\bewe\b/i, /dagbani/i];
  const dialectNames = ['Akuapem Twi', 'Asante Twi', 'Fante', 'Ga', 'Ewe', 'Dagbani'];
  const dialect = dialects.findIndex((pattern) => pattern.test(original));
  if (dialect >= 0 && ['ghanaian_language', 'ghanaian_languages'].includes(item.subject_slug)) parts.push(dialectNames[dialect]);
  if (/compilation/i.test(original)) parts.push('Compilation');
  if (teacher) parts.push('Teacher Edition');
  else if (/\bLV\b|learner(?:s|s')?\s*(?:version|edition)/i.test(original)) parts.push('Learner Edition');
  if (item.section && !parts.some((part) => part.startsWith('Section '))) parts.push(`Section ${item.section}`);
  const title = parts.join(' - ');
  const folder = CATEGORY_FOLDERS[category] || 'other-resources';
  const grouping = [folder, series || group, safeSegment(examSubject, 50)];
  if (series && year) grouping.push(String(year));
  return { title, category, class_levels: classLevels, year, exam_series: series,
    folder: grouping.join('/'), file_name: `${safeSegment(title, 120)}.pdf` };
}

function organisedPath(item, sha256, coverText = '', collision = false) {
  const info = describeResource(item, coverText);
  const filename = collision ? info.file_name.replace(/\.pdf$/, ` - ${sha256.slice(0, 8)}.pdf`) : info.file_name;
  return `${info.folder}/${filename}`;
}

module.exports = { CATEGORY_FOLDERS, CATEGORY_LABELS, describeResource, organisedPath, safeSegment };
