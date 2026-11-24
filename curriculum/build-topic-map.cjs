const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const outlines = require('./topic-outline-data.cjs');
const { CLASS_LEVELS, ACADEMIC_TERMS } = require('../backend/src/config/educationStructure');

const root = path.resolve(__dirname, '..');
const guide = fs.readFileSync(path.join(root, 'learnda-dev-guide.md'), 'utf8');
const sections = {
  KINDERGARTEN: ['### 4.1 Kindergarten', '### 4.2 Primary'],
  PRIMARY: ['### 4.2 Primary', '### 4.3 JHS'],
  JHS: ['### 4.3 JHS', '### 4.4 SHS'],
  SHS: ['#### Complete SHS Subject Catalogue', '#### SHS Developer Model'],
};
const references = {
  KINDERGARTEN: ['https://nacca.gov.gh/wp-content/uploads/2019/06/KG-Curriculum.pdf'],
  PRIMARY: ['https://nacca.gov.gh/learning-areas-subjects/new-standards-based-curriculum-2019/'],
  JHS: ['https://nacca.gov.gh/common-core-programme-ccp/'],
  SHS: ['https://nacca.gov.gh/secondary-education-curriculum/', 'https://nacca.gov.gh/subject-combination-guidelines-secondary-education/'],
};
const catalogue = {};
for (const [group, [start, end]] of Object.entries(sections)) {
  const startIndex = guide.indexOf(start);
  const endIndex = guide.indexOf(end, startIndex + start.length);
  assert(startIndex >= 0 && endIndex > startIndex, `Missing guide section: ${group}`);
  catalogue[group] = [...guide.slice(startIndex, endIndex).matchAll(/^\|\s*`([a-z_]+)`\s*\|\s*([^|]+)\|/gm)]
    .map((match) => ({ slug: match[1], name: match[2].trim() }));
  assert(catalogue[group].length > 0, `Empty catalogue: ${group}`);
  // Every catalogue subject needs authored outline rows or an official standards file.
  const slugs = catalogue[group].map((subject) => subject.slug);
  for (const slug of Object.keys(outlines[group] || {})) assert(slugs.includes(slug), `Outline for unknown subject: ${group}/${slug}`);
  for (const slug of slugs) {
    const covered = (outlines[group] || {})[slug] || fs.existsSync(path.join(__dirname, 'standards', group, `${slug}.json`));
    assert(covered, `Subject coverage: ${group}/${slug}`);
  }
}

// Official standards extracted by extract-basic-standards.cjs replace the
// authored topic blocks for that subject: one topic per content standard.
const standardsFor = (group, slug) => {
  const file = path.join(__dirname, 'standards', group, `${slug}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
};
const titlesFor = (group) => {
  const file = path.join(__dirname, 'standards', 'titles', `${group}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
};

// Splits standards, in curriculum order, into three terms of roughly equal
// indicator load. Official documents give no term placement.
function splitIntoTerms(standards) {
  const prefix = [0];
  for (const s of standards) prefix.push(prefix[prefix.length - 1] + Math.max(1, s.indicators.length));
  const n = standards.length;
  const target = prefix[n] / 3;
  let best = null;
  // Two cut points closest to equal thirds; at least two standards per term
  // when there are six or more, otherwise one.
  const min = n >= 6 ? 2 : 1;
  for (let a = min; a <= n - 2 * min; a += 1) {
    for (let b = a + min; b <= n - min; b += 1) {
      const cost = Math.abs(prefix[a] - target) + Math.abs(prefix[b] - prefix[a] - target) + Math.abs(prefix[n] - prefix[b] - target);
      if (!best || cost < best.cost) best = { a, b, cost };
    }
  }
  assert(best, 'At least three standards are needed for three terms');
  return [standards.slice(0, best.a), standards.slice(best.a, best.b), standards.slice(best.b)];
}

function standardTopics(levelCode, slug, data, titles, renames = {}, subjectName = null) {
  const strands = data.classes[levelCode] || [];
  // Some curricula (Primary French, PE) split each theme into one-indicator
  // "standards"; there the sub-strand is the teachable unit.
  const standards = data.topic_unit === 'sub_strand'
    ? strands.flatMap((strand) => strand.sub_strands.map((sub) => {
      const indicators = sub.content_standards.flatMap((s) => s.indicators);
      const standard = {
        code: `${levelCode}.${strand.number}.${sub.number}`,
        statement: sub.content_standards.map((s) => s.statement).find(Boolean) || null,
        indicators,
        pdf_pages: [...new Set(sub.content_standards.flatMap((s) => s.pdf_pages))].sort((a, b) => a - b),
      };
      return { strand, sub, standard, indicators };
    }))
    : strands.flatMap((strand) => strand.sub_strands.flatMap((sub) => sub.content_standards.map((standard) => ({ strand, sub, standard, indicators: standard.indicators }))));
  // KG themes carry their official term; everything else is split across terms.
  const terms = data.term
    ? [1, 2, 3].map((term) => (term === data.term ? standards : []))
    // Fewer than three units (some Applied Technology specialisms) fill fewer terms.
    : (standards.length >= 3 ? splitIntoTerms(standards) : [0, 1, 2].map((i) => (standards[i] ? [standards[i]] : [])));
  return terms.map((term) => term.map(({ strand, sub, standard }, index) => {
    // A sub-strand with a single standard (or used as the unit itself) is
    // titled by its official name unless Learnda has authored a title.
    const subIsUnit = data.topic_unit === 'sub_strand' || sub.content_standards.length === 1;
    const title = titles[standard.code] || (subIsUnit && sub.name ? renames[sub.name] || sub.name : null);
    assert(title, `Missing title for ${standard.code} (${slug})`);
    const reviewed = standard.statement_source === 'manual_review';
    return {
      id: `${levelCode.toLowerCase()}_${slug}_${standard.code.split('.').slice(1).join('_')}`,
      title,
      title_source: titles[standard.code] ? 'learnda_authored' : 'official_sub_strand',
      sort_order: index + 1,
      content_status: 'authored_draft',
      curriculum_alignment_status: reviewed ? 'statement_reviewed' : 'machine_extracted_unreviewed',
      // A KG theme is the learning unit, so its official name is the strand name.
      strand: data.term && subjectName ? `${strand.number}. ${subjectName}` : (strand.name ? `${strand.number}. ${strand.name}` : `Strand ${strand.number}`),
      sub_strand: `${sub.number}. ${sub.name || strand.name || `Sub-strand ${sub.number}`}`,
      content_standard_code: standard.code,
      content_standard: standard.statement,
      // Merged specialism subjects (Home Economics, Religious Studies, Business Studies).
      ...(standard.variant ? { variant: standard.variant } : {}),
      // SHS standards pair with official learning outcomes.
      ...(standard.learning_outcome ? { learning_outcome: standard.learning_outcome } : {}),
      ...(standard.additional_learning_outcomes ? { additional_learning_outcomes: standard.additional_learning_outcomes } : {}),
      indicator_codes: standard.indicators.map((indicator) => indicator.code),
      learning_objectives: standard.indicators.map((indicator) => indicator.statement).filter(Boolean),
      source_document_url: (data.source_by_class && data.source_by_class[levelCode]) || data.source.url,
      source_pages: standard.pdf_pages,
    };
  }));
}

const applicableClasses = (group, slug) => CLASS_LEVELS.filter((level) => {
  if (level.levelGroup !== group) return false;
  if (group === 'SHS' && slug === 'business_studies') return level.code === 'SHS1';
  if (group === 'SHS' && ['business_management', 'accounting'].includes(slug)) return level.code !== 'SHS1';
  return true;
});

const offerings = [];
const ids = new Set();
for (const [group, subjects] of Object.entries(catalogue)) {
  for (const subject of subjects) {
    const levels = applicableClasses(group, subject.slug);
    const standards = standardsFor(group, subject.slug);
    const rows = (outlines[group] || {})[subject.slug] || levels.map(() => null);
    assert.equal(rows.length, levels.length, `Class coverage: ${group}/${subject.slug}`);
    if (!(outlines[group] || {})[subject.slug]) {
      for (const level of levels) assert(standards.classes[level.code], `No outline or standards for ${group}/${subject.slug}/${level.code}`);
    }
    const titles = (titlesFor(group)[subject.slug]) || {};
    const renames = ((titlesFor(group).rename || {})[subject.slug]) || {};
    rows.forEach((row, index) => {
      if (standards && standards.classes[levels[index].code]) {
        standardTopics(levels[index].code, subject.slug, standards, titles, renames, subject.name).forEach((topics, termIndex) => {
          if (!topics.length) return; // KG: a theme is taught only in its own term
          for (const topic of topics) {
            assert(!ids.has(topic.id), `Duplicate ID: ${topic.id}`);
            ids.add(topic.id);
          }
          offerings.push({
            level_group: group,
            class_level_code: levels[index].code,
            subject_slug: subject.slug,
            subject_name: subject.name,
            learning_unit_key: `${group}:${subject.slug}`,
            learning_type: group === 'KINDERGARTEN' ? 'LEARNING_AREA' : 'SUBJECT',
            term: ACADEMIC_TERMS[termIndex],
            sequence_status: standards.term ? 'official' : 'proposed_curriculum_order',
            source_references: [(standards.source_by_class && standards.source_by_class[levels[index].code]) || standards.source.url],
            curriculum_source: { edition: standards.source.edition, extraction_status: standards.extraction_status },
            topics,
          });
        });
        return;
      }
      const terms = row.split(';');
      assert.equal(terms.length, ACADEMIC_TERMS.length, `Term coverage: ${group}/${subject.slug}/${levels[index].code}`);
      terms.forEach((term, termIndex) => {
        const titles = term.split('|').map((title) => title.trim());
        assert(titles.length >= 2 && titles.every(Boolean), 'At least two nonempty topic blocks per term');
        assert.equal(new Set(titles).size, titles.length, 'No repeated title within an offering');
        offerings.push({
          level_group: group,
          class_level_code: levels[index].code,
          subject_slug: subject.slug,
          subject_name: subject.name,
          learning_unit_key: `${group}:${subject.slug}`,
          learning_type: group === 'KINDERGARTEN' ? 'LEARNING_AREA' : 'SUBJECT',
          term: ACADEMIC_TERMS[termIndex],
          sequence_status: 'proposed',
          source_references: references[group],
          topics: titles.map((title, topicIndex) => {
            const id = `${levels[index].code.toLowerCase()}_${subject.slug}_t${termIndex + 1}_${topicIndex + 1}`;
            assert(!ids.has(id), `Duplicate ID: ${id}`);
            ids.add(id);
            return {
              id,
              title,
              sort_order: topicIndex + 1,
              content_status: 'authored_draft',
              curriculum_alignment_status: 'not_verified',
              strand: null,
              sub_strand: null,
              content_standard_code: null,
              indicator_codes: [],
              learning_objectives: [],
              source_document_url: null,
              source_pages: [],
            };
          }),
        });
      });
    });
  }
}

const summary = Object.fromEntries(Object.keys(catalogue).map((group) => {
  const rows = offerings.filter((offering) => offering.level_group === group);
  return [group, { subjects: catalogue[group].length, class_subject_pairs: new Set(rows.map((row) => `${row.class_level_code}:${row.subject_slug}`)).size, term_offerings: rows.length, topic_blocks: rows.reduce((sum, row) => sum + row.topics.length, 0) }];
}));
const output = {
  schema_version: 1,
  title: 'Learnda KG 1–SHS 3 proposed topic outline',
  authored_on: '2026-10-10',
  status: 'planning_draft',
  scope: 'Every subject in learnda-dev-guide.md, for each applicable class and all three terms.',
  limitations: [
    'Subjects with a file in curriculum/standards use one topic per official content standard, extracted from the NaCCA curriculum PDF with codes, indicators and page references. Extraction is unreviewed except where curriculum_alignment_status is statement_reviewed.',
    'All other subjects use broad authored topic blocks, not an exhaustive or verified transcription of NaCCA standards.',
    'Year placement and term order are proposed and require curriculum and scheme-of-learning review.',
    'Reference links identify curriculum research starting points; they do not verify individual topics.',
    'For authored-block subjects, strands, standards, indicators, objectives and page references remain unfilled until checked against source documents.',
    'Official curricula give no term placement. Standards-based subjects are split across terms in curriculum order by indicator load (sequence_status proposed_curriculum_order).',
    'KG follows the official integrated thematic curriculum: seven themes, each taught in its official term, with one topic per sub-theme.',
    'SHS follows the 2023-reform curricula (published 2024–2025); each topic carries its official learning outcome. Applied Technology specialisms are strands of the Applied Technology curriculum; Business Studies (SHS1) is Year 1 of Business Management and Accounting; Home Economics and Religious Studies merge their specialism curricula, with each topic tagged by variant.',
    'Primary Computing and French from B1 reflect Learnda product scope; official grade coverage requires verification.',
    'Ghanaian-language content requires a named language and its own orthography; Arabic and French require entry-level review.',
    'Intervention topics require diagnostic assessment and individual pacing.',
    'SHS subject access depends on pathway, school availability and combination rules. A topic entry does not grant access.',
    'SHS cohort curriculum versions, specialist options and prescribed literature texts require separate verification.',
  ],
  summary,
  offerings,
};
fs.writeFileSync(path.join(__dirname, 'topic-map.json'), `${JSON.stringify(output, null, 2)}\n`);
let markdown = '# Learnda proposed topic outline: KG 1–SHS 3\n\nAuthored 10 October 2026. **Planning draft: curriculum alignment and term sequencing are not verified.**\n\n';
markdown += 'This outline covers every subject in the Learnda development guide, for each applicable class and Term 1, Term 2 and Term 3. Subjects aligned to official NaCCA content standards list one topic per standard; their codes, indicators and source pages are in `topic-map.json`. Other cells contain two ordered broad topic blocks to expand into specific topics, objectives, lessons and practice after source review; those blocks are not a complete list of official curriculum standards.\n\n';
markdown += '## Coverage\n\n| Level | Subjects | Class–subject pairs | Term offerings | Topic blocks |\n| --- | ---: | ---: | ---: | ---: |\n';
for (const [group, counts] of Object.entries(summary)) markdown += `| ${group} | ${counts.subjects} | ${counts.class_subject_pairs} | ${counts.term_offerings} | ${counts.topic_blocks} |\n`;
markdown += '\n## Review requirements\n\n' + output.limitations.map((item) => `- ${item}`).join('\n') + '\n\n';
markdown += 'Revision and assessment should be planned alongside each term rather than treated as substitute curriculum topics. KG delivery remains play-based and parent-guided, without quizzes or exams. Food, workshop, sport and science activities need age-appropriate supervision and lesson-level safety planning.\n\n';
markdown += '## Reference sources\n\nThe subject catalogue comes from [the Learnda development guide](../learnda-dev-guide.md). The following official sources are starting points for document-level verification:\n\n';
markdown += '- [NaCCA Kindergarten curriculum](https://nacca.gov.gh/wp-content/uploads/2019/06/KG-Curriculum.pdf)\n- [NaCCA standards-based curriculum](https://nacca.gov.gh/learning-areas-subjects/new-standards-based-curriculum-2019/)\n- [NaCCA Common Core Programme](https://nacca.gov.gh/common-core-programme-ccp/)\n- [NaCCA secondary curriculum](https://nacca.gov.gh/secondary-education-curriculum/)\n- [NaCCA SHS subject-combination guidelines](https://nacca.gov.gh/subject-combination-guidelines-secondary-education/)\n\n';
for (const level of CLASS_LEVELS) {
  markdown += `## ${level.label}\n\n| ${level.levelGroup === 'KINDERGARTEN' ? 'Learning area' : 'Subject'} | Term 1 | Term 2 | Term 3 |\n| --- | --- | --- | --- |\n`;
  for (const subject of catalogue[level.levelGroup]) {
    const rows = offerings.filter((offering) => offering.class_level_code === level.code && offering.subject_slug === subject.slug);
    if (!rows.length) continue;
    // KG themes run in one term only; other terms show a dash.
    const cells = ACADEMIC_TERMS.map((term) => rows.find((row) => row.term === term)).map((row) => (row ? row.topics.map((topic) => topic.title).join('; ') : '—'));
    markdown += `| ${subject.name} | ${cells.join(' | ')} |\n`;
  }
  markdown += '\n';
}
markdown += '## Implementation and verification\n\nThe matching `topic-map.json` uses canonical class codes, level-qualified subject keys and stable draft topic IDs. It contains no database UUIDs and is not automatically published or seeded. `topic-outline-data.cjs` is the editable source; run `node curriculum/build-topic-map.cjs` from the project root to validate coverage and regenerate both outputs.\n\nFor each topic block, locate the official subject document and class section, record its strand and sub-strand, add exact content-standard and indicator codes with source pages, refine the title and write measurable objectives. Confirm school term order separately. Split broad blocks into teachable topics while retaining a parent-block reference. Review pathway rules, language variants, cohort versions and specialist options before learner publication.\n';
fs.writeFileSync(path.join(__dirname, 'topic-map.md'), markdown);
console.log(JSON.stringify({ summary, total_term_offerings: offerings.length, total_topic_blocks: ids.size, validation: 'Catalogue, applicable classes, three terms, nonempty topics and unique IDs passed.' }, null, 2));
