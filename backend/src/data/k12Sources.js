// Official KG–SHS curriculum sources for collect_k12_sources.js.
//
// None of these publish an open licence ("All Rights Reserved"). Downloads
// are private reference copies used to align topic-map.json and to ground
// original lessons and practice. Learner-facing pages link to `source_url`;
// the PDFs themselves are never rehosted.
module.exports = [
  {
    key: 'nacca',
    publisher: 'National Council for Curriculum and Assessment (NaCCA)',
    base: 'https://nacca.gov.gh',
    licence: 'all_rights_reserved',
    defaultLevelGroup: null
  },
  {
    key: 'moe_shs',
    publisher: 'Ministry of Education curriculum resources (SHS/SHTS/STEM)',
    base: 'https://curriculumresources.edu.gh',
    licence: 'all_rights_reserved',
    defaultLevelGroup: 'SHS'
  },
  {
    key: 'moe_basic',
    publisher: 'Ministry of Education curriculum resources (KG–Primary)',
    base: 'https://curriculumresources.edu.gh/basic',
    licence: 'all_rights_reserved',
    defaultLevelGroup: 'PRIMARY'
  },
  {
    key: 'moe_jhs',
    publisher: 'Ministry of Education curriculum resources (JHS)',
    base: 'https://curriculumresources.edu.gh/jhs',
    licence: 'all_rights_reserved',
    // Despite its name this site mostly hosts SHS Year 1 materials; its JHS
    // curricula say "JHS" in their file names.
    defaultLevelGroup: 'SHS'
  },
  {
    // Chief Examiners' Reports and the BECE scheme/structure guide: the
    // reference for exam format and common candidate errors. WAEC's past
    // papers themselves are not collected (see the classifier's waec branch).
    key: 'waec',
    publisher: 'West African Examinations Council (WAEC Ghana)',
    base: 'https://waecgh.org',
    licence: 'all_rights_reserved',
    defaultLevelGroup: null
  },
  {
    key: 'moe_tvet',
    publisher: 'Ministry of Education curriculum resources (TVET)',
    base: 'https://curriculumresources.edu.gh/tvet',
    licence: 'all_rights_reserved',
    defaultLevelGroup: 'SHS'
  }
];
