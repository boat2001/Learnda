#!/usr/bin/env node
// Builds curriculum/international/index.json: every curriculum, its
// programmes and subject files, how each file was produced, and how each
// curriculum's classes line up with GES classes. Run after any collector or
// author script. Usage: node build-index.cjs
const fs = require('node:fs');
const path = require('node:path');
const { writeJson, today } = require('./lib/sources.cjs');

const ROOT = __dirname;
const DIRS = ['cambridge', 'england', 'pearson', 'us', 'ib', 'france', 'montessori', 'btec', 'pltw'];

// GES classes with the age a child is at the start of the school year.
const GES = [
  ['KG1', 4], ['KG2', 5], ['B1', 6], ['B2', 7], ['B3', 8], ['B4', 9], ['B5', 10], ['B6', 11],
  ['JHS1', 12], ['JHS2', 13], ['JHS3', 14], ['SHS1', 15], ['SHS2', 16], ['SHS3', 17],
];
const gesAt = (age) => (GES.find(([, a]) => a === age) || [null])[0];

// Each ladder: [class label, age at start of year]. Ghanaian international
// schools enrol by age and keep the curriculum's own class names, so the GES
// match is by age and is approximate (cut-off dates differ by a few months).
const LADDERS = {
  cambridge: [
    ['Early Years (age 3-4)', 3], ['Early Years (age 4-5)', 4],
    ['Primary Stage 1', 5], ['Primary Stage 2', 6], ['Primary Stage 3', 7], ['Primary Stage 4', 8], ['Primary Stage 5', 9], ['Primary Stage 6', 10],
    ['Lower Secondary Stage 7', 11], ['Lower Secondary Stage 8', 12], ['Lower Secondary Stage 9', 13],
    ['IGCSE year 1', 14], ['IGCSE year 2', 15], ['AS Level', 16], ['A Level', 17],
  ],
  england_national_curriculum: [
    ['Nursery (EYFS)', 3], ['Reception (EYFS)', 4],
    ['Year 1 (KS1)', 5], ['Year 2 (KS1)', 6], ['Year 3 (KS2)', 7], ['Year 4 (KS2)', 8], ['Year 5 (KS2)', 9], ['Year 6 (KS2)', 10],
    ['Year 7 (KS3)', 11], ['Year 8 (KS3)', 12], ['Year 9 (KS3)', 13], ['Year 10 (KS4)', 14], ['Year 11 (KS4)', 15],
    ['Year 12 (sixth form)', 16], ['Year 13 (sixth form)', 17],
  ],
  pearson_edexcel: [
    ['International GCSE year 1', 14], ['International GCSE year 2', 15],
    ['International AS Level', 16], ['International A Level', 17],
  ],
  us: [
    ['Pre-K', 4], ['Kindergarten', 5], ['Grade 1', 6], ['Grade 2', 7], ['Grade 3', 8], ['Grade 4', 9], ['Grade 5', 10], ['Grade 6', 11],
    ['Grade 7', 12], ['Grade 8', 13], ['Grade 9', 14], ['Grade 10', 15], ['Grade 11 (AP)', 16], ['Grade 12 (AP)', 17],
  ],
  ib: [
    ['PYP (age 3-4)', 3], ['PYP (age 4-5)', 4], ['PYP (age 5-6)', 5], ['PYP (age 6-7)', 6], ['PYP (age 7-8)', 7], ['PYP (age 8-9)', 8], ['PYP (age 9-10)', 9], ['PYP (age 10-11)', 10],
    ['MYP 1', 11], ['MYP 2', 12], ['MYP 3', 13], ['MYP 4', 14], ['MYP 5', 15], ['DP 1', 16], ['DP 2', 17],
  ],
  france_education_nationale: [
    ['PS (petite section)', 3], ['MS (moyenne section)', 4], ['GS (grande section)', 5],
    ['CP', 6], ['CE1', 7], ['CE2', 8], ['CM1', 9], ['CM2', 10], ['6e', 11], ['5e', 12], ['4e', 13], ['3e', 14],
    ['2de', 15], ['1re', 16], ['Tle', 17],
  ],
  montessori: [
    ['Infant community (toddler)', 2],
    ["Children's House year 1", 3], ["Children's House year 2", 4], ["Children's House year 3 (kindergarten year)", 5],
    ['Lower Elementary year 1', 6], ['Lower Elementary year 2', 7], ['Lower Elementary year 3', 8],
    ['Upper Elementary year 4', 9], ['Upper Elementary year 5', 10], ['Upper Elementary year 6', 11],
    ['Adolescent year 7', 12], ['Adolescent year 8', 13], ['Adolescent year 9', 14],
  ],
  pearson_btec_international: [
    ['BTEC International Level 2 (year 1)', 14], ['BTEC International Level 2 (year 2)', 15],
    ['BTEC International Level 3 (year 1)', 16], ['BTEC International Level 3 (year 2)', 17],
  ],
  pltw: [
    ['PLTW high school (Grade 9)', 14], ['PLTW high school (Grade 10)', 15],
    ['PLTW high school (Grade 11)', 16], ['PLTW high school (Grade 12)', 17],
  ],
};

const CURRICULA = {
  cambridge: { name: 'Cambridge International (Cambridge University Press & Assessment)', dir: 'cambridge', ladder: 'cambridge',
    schools: ['Ghana International School (Accra)', 'Roman Ridge School (Accra)'] },
  england_national_curriculum: { name: 'National Curriculum in England', dir: 'england', ladder: 'england_national_curriculum',
    schools: [], schools_note: '"British curriculum" primaries usually follow this to Year 6 or Year 9, then move to Cambridge or Pearson Edexcel IGCSE.' },
  pearson_edexcel: { name: 'Pearson Edexcel International GCSE and International A Level', dir: 'pearson', ladder: 'pearson_edexcel',
    schools: [], schools_note: 'Often offered alongside Cambridge in the same school; confirm with partner schools.' },
  us: { name: 'American (Common Core, NGSS, C3, Advanced Placement)', dir: 'us', ladder: 'us',
    schools: ['Lincoln Community School (Accra) (American-accredited, IB programmes)'] },
  ib: { name: 'International Baccalaureate (PYP, MYP, DP, CP)', dir: 'ib', ladder: 'ib',
    schools: ['Lincoln Community School (Accra) (PYP, MYP, DP)', 'SOS-Hermann Gmeiner International College (Tema) (DP)', 'Tema International School (MYP, DP)'] },
  france_education_nationale: { name: 'French national curriculum (AEFE network)', dir: 'france', ladder: 'france_education_nationale',
    schools: ['Lycée français Jacques Prévert d\'Accra'] },
  pearson_btec_international: { name: 'Pearson BTEC International Level 2 and Level 3 (TVET)', dir: 'btec', ladder: 'pearson_btec_international', track: 'TVET',
    schools: [], schools_note: 'Offered by some private SHS-level schools and as the career-related study in the IB Career-related Programme. See stem_tvet_map.json for the matching GES technical electives.' },
  pltw: { name: 'Project Lead The Way (STEM: Engineering, Biomedical Science, Computer Science)', dir: 'pltw', ladder: 'pltw', track: 'STEM',
    schools: [], schools_note: 'A US programme for member schools; included because its pathways match the GES STEM electives (aviation, biomedical science, engineering, manufacturing, robotics). See stem_tvet_map.json.' },
  montessori: { name: 'Montessori (AMI and AMS traditions)', dir: 'montessori', ladder: 'montessori',
    schools: [],
    schools_note: 'Many Ghanaian schools carry "Montessori" in their name. Most use Montessori in nursery and KG only, then follow GES (or Cambridge) from B1; few run full Montessori Elementary classes. Ask each partner school which levels are truly Montessori.' },
};

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []));

function run() {
  const files = DIRS.flatMap((d) => walk(path.join(ROOT, d)));
  const byCurriculum = {};
  for (const file of files) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!j.curriculum) continue; // e.g. cambridge/overrides.json
    // The American files use one curriculum id per standards set; group them.
    const key = j.curriculum.startsWith('us_') ? 'us' : j.curriculum;
    const c = (byCurriculum[key] ||= { programmes: {} });
    const p = (c.programmes[j.curriculum.startsWith('us_') ? j.curriculum.replace(/^us_/, '') : j.programme] ||= []);
    p.push({
      file: path.relative(ROOT, file).split(path.sep).join('/'),
      subject: j.subject_name,
      code: j.curriculum_code || j.subject_code || undefined,
      status: j.extraction_status,
      confidence: j.confidence,
    });
  }

  const curricula = Object.entries(CURRICULA).map(([id, meta]) => {
    const programmes = byCurriculum[id]?.programmes || {};
    const statuses = {};
    for (const list of Object.values(programmes)) for (const f of list) statuses[f.status] = (statuses[f.status] || 0) + 1;
    return {
      id,
      name: meta.name,
      track: meta.track,
      folder: meta.dir,
      files: Object.values(programmes).reduce((n, l) => n + l.length, 0),
      statuses,
      ladder: LADDERS[meta.ladder].map(([label, age]) => ({ class: label, age, ges: gesAt(age) })),
      example_schools_in_ghana: meta.schools,
      example_schools_note: [meta.schools_note, 'Examples only: confirm what each school currently offers before naming it anywhere public.'].filter(Boolean).join(' '),
      programmes: Object.fromEntries(Object.entries(programmes).sort().map(([k, v]) => [k, v.sort((a, b) => a.subject.localeCompare(b.subject))])),
    };
  });

  writeJson('index.json', {
    schema_version: 1,
    generated_on: today(),
    ges_classes: GES.map(([cls, age]) => ({ class: cls, age })),
    ladder_note: 'Classes are matched to GES by the age a child is at the start of the school year. Matches are approximate: cut-off dates differ, and some schools hold children back or move them up a year.',
    status_meanings: {
      checked_against_source: 'Extracted and checked by hand against the publisher\'s document.',
      machine_extracted_unreviewed: 'Extracted by script from the publisher\'s document; not yet checked by a person.',
      public_page_plus_authored_unverified: 'Strands from the publisher\'s public page; sub-strands written by us. Check before use.',
      public_page_only: 'Only what the publisher\'s public page shows.',
      subject_listed_only: 'Subject and code recorded; no content structure yet.',
      course_listed_only: 'Course recorded; units or topics could not be read automatically.',
      authored_from_knowledge_unverified: 'Written from knowledge of the guide or programme because the source could not be downloaded. Check before use.',
    },
    totals: { curricula: curricula.length, files: curricula.reduce((n, c) => n + c.files, 0) },
    stem_tvet_map: fs.existsSync(path.join(ROOT, 'stem_tvet_map.json')) ? 'stem_tvet_map.json' : null,
    curricula,
  });
  console.log(curricula.map((c) => `${c.id}: ${c.files} files ${JSON.stringify(c.statuses)}`).join('\n'));
}

run();
