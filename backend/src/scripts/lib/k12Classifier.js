// Classifies official curriculum PDFs by level, class, subject and document
// type from their file names and titles. The microsites file documents
// inconsistently (the JHS site mostly holds SHS Year 1 materials), so the
// name decides; the source only supplies a fallback level.
const path = require('path');

// Types fetched by `download` unless --types says otherwise.
const DEFAULT_DOWNLOAD_TYPES = ['curriculum', 'learner_material', 'teacher_manual', 'assessment', 'framework', 'examiner_report', 'exam_guide'];

const GHANAIAN_LANGUAGES = [
  ['asante twi', /asant[ei].?twi/], ['akuapem twi', /ak[uw]apem.?twi/], ['mfantse', /mfantse|fante/],
  ['ewe', /\bewe\b/], ['ga', /\bga\b/], ['dagbani', /dagban[il]i/], ['dangme', /dangme/],
  ['nzema', /nzema/], ['gonja', /gonja/], ['kasem', /kasem/], ['gurene', /gurene/], ['dagaare', /dagaare/]
];

// Ordered: the first match wins, so specific names come before general ones.
// Each entry maps a level group to the topic-map.json subject slug.
const SUBJECT_RULES = [
  [/intervention.*(english)|english.*intervention/, { SHS: 'intervention_english' }],
  [/intervention.*(math)/, { SHS: 'intervention_mathematics' }],
  [/add(itional)?.?math/, { SHS: 'additional_mathematics' }],
  [/literature/, { SHS: 'literature_in_english' }],
  [/manufacturing/, { SHS: 'manufacturing' }],
  [/aviation|aerospace/, { SHS: 'aviation_aerospace' }],
  [/biomedical/, { SHS: 'biomedical_science' }],
  [/robotics/, { SHS: 'robotics' }],
  [/electric(al)?s?.?(and.?)?electronic/, { SHS: 'applied_technology_electrical_electronic' }],
  [/automo|metal.?tech/, { SHS: 'applied_technology_auto_metal' }],
  [/building|wood.?tech/, { SHS: 'applied_technology_building_wood' }],
  [/applied.?tech/, { SHS: 'applied_technology' }],
  [/engineering/, { SHS: 'engineering' }],
  [/design.?(and.?)?comm|\bdct\b/, { SHS: 'design_communication_technology' }],
  [/art.?(and.?)?(design.?)?studio/, { SHS: 'art_design_studio' }],
  [/art.?(and.?)?design.?foundation|artdesign.?foundation/, { SHS: 'art_design_foundation' }],
  [/creative.?arts?.?(and.?)?(creative.?arts?.?)?design/, { JHS: 'creative_arts_design', PRIMARY: 'creative_arts' }],
  [/creative.?arts?/, { KINDERGARTEN: 'creative_arts', PRIMARY: 'creative_arts', JHS: 'creative_arts_design' }],
  [/performing.?arts?|music/, { SHS: 'performing_arts' }],
  [/career.?tech/, { JHS: 'career_technology' }],
  [/\bmil\b|clothing|textiles|food.?(and.?)?nutrition|management.?in.?living|home.?economics/, { SHS: 'home_economics' }],
  [/accounting/, { SHS: 'accounting' }],
  [/business.?management/, { SHS: 'business_management' }],
  [/business/, { SHS: 'business_studies' }],
  [/agricultural.?science/, { SHS: 'agricultural_science' }],
  [/agricultur/, { SHS: 'agriculture' }],
  [/economics/, { SHS: 'economics' }],
  [/geography/, { SHS: 'geography' }],
  [/government/, { SHS: 'government' }],
  [/social.?studies/, { JHS: 'social_studies', SHS: 'social_studies' }],
  [/our.?world|owop/, { KINDERGARTEN: 'owop', PRIMARY: 'owop' }],
  [/christian|islamic|\birs\b|\bcrs\b|religious.?studies/, { SHS: 'religious_studies' }],
  [/religious.?(and.?)?moral|\brme\b/, { KINDERGARTEN: 'rme', PRIMARY: 'rme', JHS: 'rme', SHS: 'rme' }],
  [/history/, { PRIMARY: 'history', SHS: 'history' }],
  [/pe.?h?.?elective|elective.?pe|physical.?education.*elective/, { SHS: 'peh_elective' }],
  [/peh.?core|pe.?core|physical.?education.*core|physical.?(and.?)?he.?d?alth|physical.?education|\bpe\b/, {
    KINDERGARTEN: 'physical_development', PRIMARY: 'pe', JHS: 'physical_health_education', SHS: 'peh_core'
  }],
  [/ghanaian|asant[ei]|ak[uw]apem|mfantse|fante|\bewe\b|\bga\b|dagban|dangme|nzema|gonja|kasem|gurene|dagaare|gh.?lang/, {
    PRIMARY: 'ghanaian_language', JHS: 'ghanaian_language', SHS: 'ghanaian_languages'
  }],
  [/french/, { PRIMARY: 'french', JHS: 'french', SHS: 'french' }],
  [/arabic/, { JHS: 'arabic', SHS: 'arabic' }],
  [/\bict\b|information.?(and.?)?communications?.?tech/, { PRIMARY: 'computing', JHS: 'computing', SHS: 'ict' }],
  [/computing/, { PRIMARY: 'computing', JHS: 'computing', SHS: 'computing' }],
  [/chemistry/, { SHS: 'chemistry' }],
  [/physics/, { SHS: 'physics' }],
  [/biology/, { SHS: 'biology' }],
  [/general.?science/, { SHS: 'general_science' }],
  [/science/, { KINDERGARTEN: 'environmental_studies', PRIMARY: 'science', JHS: 'science', SHS: 'general_science' }],
  [/numeracy|math/, { KINDERGARTEN: 'numeracy', PRIMARY: 'mathematics', JHS: 'mathematics', SHS: 'mathematics' }],
  [/literacy|english/, { KINDERGARTEN: 'language_literacy', PRIMARY: 'english', JHS: 'english', SHS: 'english' }]
];

// Not in topic-map.json, but worth keeping visible in the manifest.
const UNMAPPED_SUBJECTS = [[/spanish/, 'spanish']];

const range = (prefix, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);

// Returns { level_group, class_levels } from a normalised name, or null.
function detectLevel(name, source) {
  const kg = /\bkg\b|kindergarten|creche|nursery/.test(name);
  if (kg) return { level_group: 'KINDERGARTEN', class_levels: ['KG1', 'KG2'] };

  if (/\bbece\b/.test(name)) return { level_group: 'JHS', class_levels: ['JHS3'] };
  if (/jhs.?1.?(jhs.?)?(-|to)?.?3|\bccp\b|b7.?b9|junior.?high/.test(name)) {
    return { level_group: 'JHS', class_levels: range('JHS', 1, 3) };
  }

  const basicRange = name.match(/\b[bp]\s?([1-6])\s?(?:to)?\s?[bp]\s?([1-6])\b/) || name.match(/primary\s?([1-6])\s?([1-6])\b/);
  if (basicRange) return { level_group: 'PRIMARY', class_levels: range('B', Number(basicRange[1]), Number(basicRange[2])) };
  const primaryClass = name.match(/\b(?:primary|basic|p)\s?([1-6])\b/);
  if (primaryClass && !/\byear\b|\by\d/.test(name)) return { level_group: 'PRIMARY', class_levels: [`B${primaryClass[1]}`] };
  if (/lower.?primary|\blp\b/.test(name)) return { level_group: 'PRIMARY', class_levels: range('B', 1, 3) };
  if (/upper.?primary|\bup\b/.test(name)) return { level_group: 'PRIMARY', class_levels: range('B', 4, 6) };
  if (/\bprimary\b/.test(name)) return { level_group: 'PRIMARY', class_levels: range('B', 1, 6) };

  const words = { one: 1, two: 2, three: 3 };
  const year = name.match(/\b(?:year|yr|y)\s?([123]|one|two|three)\b/) || name.match(/\bbook\s?([23])\b/);
  if (year && !/\bbk\b|\bbook\s?[12]\b/.test(name.replace(/book\s?([23])$/, ''))) {
    const n = words[year[1]] || Number(year[1]);
    return { level_group: 'SHS', class_levels: [`SHS${n}`] };
  }
  if (/intervention/.test(name)) return { level_group: 'SHS', class_levels: ['SHS1'] };
  if (/senior.?high/.test(name)) return { level_group: 'SHS', class_levels: range('SHS', 1, 3) };

  // Year 1 SHS materials were released section by section; Years 2 and 3 as whole books.
  if (source !== 'nacca' && source !== 'moe_basic' && /\bsection\b|\bplc\b|\bbk\b|\bbook\b|manual/.test(name)) {
    return { level_group: 'SHS', class_levels: ['SHS1'] };
  }
  return null;
}

function detectDocType(name) {
  if (/\bnst\b|\bnea\b|\bfoi\b|egra|newsletter|news.?letter|press.?release|brochure|journal|vacanc|advert|operational.?plan|strategic.?plan|terms.?of.?reference|fidelity|report|result|school.?level.?data/.test(name)) return 'report';
  if (/cover.*spine/.test(name)) return 'other';
  if (/approved|recommended.?text|unapproved|submission.?guidelines|guidelines?.?for|instructional.?(resources|materials)|readers.?story|e.?learning.?materials|guidance.?and.?counselling|subject.?combinations/.test(name)) return 'catalogue';
  if (/framework/.test(name)) return 'framework';
  if (/\bset.?\d|sample.?questions|\bkeys?\b|\bmcq\b|assessment.?manual|\bpart.?a\b/.test(name)) return 'assessment';
  if (/\bplc\b|teachers?.?standards|leaders.?standards|parenting|club.?manual|tablets|lms.?ghana|user.?guide|meaning.?of.?history|sexual.?harassment|essential.?values|missionary/.test(name)) return 'teacher_development';
  if (/curriculum|syllabus|exemplars?/.test(name)) return 'curriculum';
  // Years 2 and 3 learner books: "<Subject>-YEAR-3-TV-ONLINE", "ROBOTICS-TV", "ARABIC-ONLINE".
  if (/\blm\b|learner|\blv\b|lversion|\bsv\b|workbook|\bwkb\b|\btv\b|\bonline\b|english version/.test(name) && !/\btm\b|manual/.test(name)) return 'learner_material';
  if (/\bsection\b/.test(name)) return 'learner_material';
  if (/\btm\b|\btg\b|manual|teacher|training.?guide|resource.?pack|toolkit|\bbk\b|\bbook\b|cover/.test(name)) return 'teacher_manual';
  if (/\b[bp][1-6].?[bp][1-6]\b|jhs.?1.?(jhs.?)?3|\bccp\b|primary.?[1-6].?[1-6]|kindergarten/.test(name)) return 'curriculum';
  return 'other';
}

function normalise(title, url) {
  const file = decodeURIComponent(path.basename(new URL(url).pathname, '.pdf'));
  return `${file} ${title}`
    // Ghanaian-language orthography (Gurenɛ, EƲE) before stripping non-ASCII.
    .replace(/ɛ/g, 'e').replace(/Ɛ/g, 'E').replace(/ʋ/g, 'w').replace(/Ʋ/g, 'W').replace(/ɔ/g, 'o').replace(/Ɔ/g, 'O')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/(lv|tv)ersion/g, ' $1 ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(y|yr|b|p|jhs|shs)\s+(\d)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

// NaCCA uploads each document family in one batch, so the upload month tells
// a JHS curriculum from an SHS teacher manual where the file name can't.
const NACCA_UPLOAD_BATCHES = [
  [/\/uploads\/2025\/03\//, 'catalogue', null, []],
  [/\/uploads\/2025\/(04|11)\/.*curriculum/i, 'curriculum', 'SHS', range('SHS', 1, 3)],
  [/\/uploads\/2024\/10\//, 'teacher_manual', 'SHS', ['SHS1']],
  [/\/uploads\/2024\/0[46]\/.*(set|keys)/i, 'assessment', 'JHS', ['JHS3']],
  [/\/uploads\/2024\/09\/.*JHS/, 'teacher_manual', 'JHS', range('JHS', 1, 3)],
  [/\/uploads\/(2022\/10|2023\/06|2026\/09)\//, 'curriculum', 'JHS', range('JHS', 1, 3)],
  [/\/uploads\/2019\/06\/(?!KG).*(TRAINING-GUIDE|TEACHER-GUIDE)/i, 'teacher_manual', 'PRIMARY', range('B', 1, 6)],
  [/\/uploads\/2019\/04\/(RME|PE-NEW|NACCA-history|ICT|FRENCH-OLD|ENGLISH-PRMARY)/, 'curriculum', 'PRIMARY', range('B', 1, 6)]
];

// WAEC Chief Examiners' Reports are named "<Subject><YY>.pdf". BECE reports
// cover one subject each; WASSCE reports cover a subject group ("Science19")
// and their maths/general reports carry a "W" ("MathematicsW19").
const BECE_REPORT_SUBJECTS = {
  english: 'english', mathematicsb: 'mathematics', integratedscience: 'science', socialstudies: 'social_studies',
  rme: 'rme', french: 'french', ghanaianlanguages: 'ghanaian_language', ict: 'computing',
  pretechnicalskills: 'career_technology', homeeconomics: 'career_technology',
  visualart: 'creative_arts_design', generalresume: null
};
const WASSCE_REPORT_GROUPS = ['arts', 'business', 'humanities', 'languages', 'science', 'technical', 'mathematicsw', 'generalresumew'];

function classifyWaec(title, url) {
  const file = decodeURIComponent(path.basename(new URL(url).pathname, '.pdf'));
  const base = { subject_slug: null, subject_in_topic_map: false, version: null, language_variant: null, subject_variant: null, section: null, module: null, edition: null, superseded: false };
  const report = file.replace(/_compressed$|-\d$/g, '').match(/^([A-Za-z-]+?)(\d{2})$/);
  if (report) {
    const key = report[1].toLowerCase().replace(/[^a-z]/g, '');
    const year = 2000 + Number(report[2]);
    if (key in BECE_REPORT_SUBJECTS) {
      const slug = BECE_REPORT_SUBJECTS[key];
      return { ...base, doc_type: 'examiner_report', exam: 'BECE', exam_year: year, level_group: 'JHS', class_levels: ['JHS3'], subject_slug: slug, subject_in_topic_map: Boolean(slug), subject_group: slug ? null : 'general' };
    }
    if (WASSCE_REPORT_GROUPS.includes(key)) {
      return { ...base, doc_type: 'examiner_report', exam: 'WASSCE', exam_year: year, level_group: 'SHS', class_levels: ['SHS3'], subject_group: key.replace(/w$/, '') };
    }
  }
  const examYear = (file.match(/20\d{2}/) || [])[0];
  if (/chief.?examiners/i.test(file)) {
    const exam = /basic.?education|bece/i.test(file) ? 'BECE' : 'WASSCE';
    return { ...base, doc_type: 'examiner_report', exam, exam_year: Number(examYear), level_group: exam === 'BECE' ? 'JHS' : 'SHS', class_levels: [exam === 'BECE' ? 'JHS3' : 'SHS3'], subject_group: 'all' };
  }
  if (/guidelines.?scheme.?and.?structure/i.test(file)) {
    return { ...base, doc_type: 'exam_guide', exam: 'BECE', exam_year: Number(examYear), level_group: 'JHS', class_levels: ['JHS3'] };
  }
  // Timetables, results releases, press statements, brochures and the
  // ABCE/GBCE business-certificate syllabuses are out of scope.
  return { ...base, doc_type: 'other', level_group: null, class_levels: [] };
}

function classify({ title, url, defaultLevelGroup, source }) {
  if (source === 'waec') return classifyWaec(title, url);
  const name = normalise(title, url);
  const sourceKey = source || null;
  let doc_type = detectDocType(name);
  let level = detectLevel(name, sourceKey);

  // JICA/GES Primary Mathematics teacher manuals (April 2025): "Primary-4-Mathematics.pdf".
  if (sourceKey === 'moe_basic' && /^primary [1-6] mathematics\b/.test(name)) doc_type = 'teacher_manual';
  const batch = sourceKey === 'nacca' && NACCA_UPLOAD_BATCHES.find(([pattern]) => pattern.test(url));
  if (batch && !['report', 'catalogue', 'teacher_development'].includes(doc_type)) {
    doc_type = batch[1];
    level = { level_group: batch[2], class_levels: batch[3] };
  }
  // The SHS microsites publish Year 1 teacher manuals (book 1) under the bare
  // subject name, e.g. "Biology.pdf", "Performing-Arts_v1.pdf".
  if (!level && doc_type === 'other' && /^moe_(shs|jhs)$/.test(sourceKey || '')) {
    doc_type = 'teacher_manual';
    level = { level_group: 'SHS', class_levels: ['SHS1'] };
  }
  if (!level && defaultLevelGroup === 'SHS' && doc_type === 'curriculum') level = { level_group: 'SHS', class_levels: range('SHS', 1, 3) };
  if (!level && ['report', 'catalogue', 'framework'].includes(doc_type)) level = { level_group: null, class_levels: [] };
  if (doc_type === 'other' && level) doc_type = level.level_group === 'SHS' ? 'teacher_manual' : 'curriculum';
  level = level || { level_group: defaultLevelGroup || null, class_levels: [] };

  let subject_slug = null;
  for (const [pattern, bySlug] of SUBJECT_RULES) {
    if (pattern.test(name)) { subject_slug = bySlug[level.level_group] || null; break; }
  }
  const unmapped = UNMAPPED_SUBJECTS.find(([pattern]) => pattern.test(name));
  const language = GHANAIAN_LANGUAGES.find(([, pattern]) => pattern.test(name));
  const variantMatch = name.match(/clothing|food|management in living|christian|islamic|\birs\b/);
  const section = name.match(/\bsection\s?(\d{1,2})\b/);
  const module = name.match(/\bmodule\s?(\d)\b/);

  let edition = null;
  if (/syllabus|\bold\b|jhs1 3\b|primary [14] [36]\b|\bp1 p6\b|primary 4 6|ict jhs|ict primary/.test(name)) edition = 'objectives_based_2007_2012';
  else if (/\/uploads\/2019\//.test(url)) edition = 'standards_based_2019';

  return {
    level_group: level.level_group,
    class_levels: level.class_levels,
    subject_slug: subject_slug || (unmapped ? unmapped[1] : null),
    subject_in_topic_map: Boolean(subject_slug),
    doc_type,
    version: /\btv\b|teachers? version|teachers? edition/.test(name) && doc_type === 'learner_material' ? 'teacher' : (doc_type === 'learner_material' ? 'learner' : null),
    language_variant: language ? language[0] : null,
    subject_variant: variantMatch ? variantMatch[0].replace(/\birs\b/, 'islamic') : null,
    section: section ? Number(section[1]) : null,
    module: module ? Number(module[1]) : null,
    edition,
    superseded: edition === 'objectives_based_2007_2012'
  };
}

module.exports = { classify, DEFAULT_DOWNLOAD_TYPES };
