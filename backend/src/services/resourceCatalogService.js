const catalog = require('../data/resource_catalog.json');
const { getOrdinal, getLevelGroup } = require('../config/educationStructure');
const { getLibraryIndex } = require('./resourceLibraryService');

// Class bands apply to an entire syllabus; exam papers belong to the terminal
// class. Restrict electives to the learner's subjects just like uploaded files.
function listCatalog({ classLevel, subjects = [], filters = {}, admin = false, localOnly = false }) {
  const categories = String(filters.category || '').split(',').filter(Boolean);
  const query = String(filters.search || filters.q || '').trim().toLowerCase();
  const subjectSet = new Set(subjects);
  const group = getLevelGroup(classLevel);
  const EXAM_SERIES = { BECE: ['BECE'], WASSCE: ['WASSCE', 'SSSCE'] };
  const examSeries = EXAM_SERIES[String(filters.exam || '').toUpperCase()] || null;
  const library = getLibraryIndex();
  return catalog.items.filter((item) => {
    if (localOnly && !library.has(item.id)) return false;
    if (!admin) {
      const generalSyllabus = item.subject_slug === '_general' && item.category === 'course_outline' && item.level_group === group;
      if (!group || !subjects.length || !generalSyllabus && !subjectSet.has(item.subject_slug) && !subjectSet.has(item.course)) return false;
      // BECE and WASSCE pages show the exam's papers to the whole level, so a
      // JHS 1 learner can prepare with JHS 3 papers.
      const examPage = examSeries && examSeries.includes(item.exam_series) && item.class_levels.some((level) => getLevelGroup(level) === group);
      if (!examPage && !item.class_levels.some((level) => getOrdinal(level) <= getOrdinal(classLevel))) return false;
      if (group === 'KINDERGARTEN' && !['course_outline', 'learning_material'].includes(item.category)) return false;
    }
    if (categories.length && !categories.includes('all') && !categories.includes(item.category)) return false;
    if (examSeries && !examSeries.includes(item.exam_series)) return false;
    if (filters.course && filters.course !== 'all' && filters.course !== item.course) return false;
    if (filters.year && filters.year !== 'all' && String(item.year) !== String(filters.year)) return false;
    if (filters.type && filters.type !== 'all' && filters.type !== item.file_type) return false;
    if (filters.level && filters.level !== 'all' && !item.class_levels.includes(filters.level)) return false;
    return !query || `${item.title} ${item.course} ${item.publisher} ${item.year || ''}`.toLowerCase().includes(query);
  }).map((item) => ({ ...item, level: item.class_levels.includes(classLevel) ? classLevel : item.level,
    available_locally: library.has(item.id), file_size: library.get(item.id)?.bytes,
    sha256: library.get(item.id)?.sha256,
    file_name: library.get(item.id)?.file_name || item.file_name || `${item.title.replace(/[^a-zA-Z0-9 ._-]/g, '').slice(0, 150)}.pdf` }));
}

module.exports = { listCatalog };
