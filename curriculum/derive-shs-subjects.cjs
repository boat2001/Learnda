// Builds SHS subjects that have no single curriculum of their own from the
// extracted curricula in curriculum/standards/SHS:
//   - Applied Technology specialisms: strands of the Applied Technology
//     curriculum, matched by name (their numbers shift between years).
//   - Business Studies (SHS1): Year 1 of Business Management and Accounting.
//   - Home Economics and Religious Studies: their specialism curricula merged,
//     each topic tagged with its variant so learners can be filtered later.
// Strands from a second source are renumbered (+10, +20) so codes stay unique;
// official_code keeps the printed code.
//
//   node curriculum/extract-shs-standards.cjs && node curriculum/derive-shs-subjects.cjs
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, 'standards', 'SHS');
const load = (slug) => JSON.parse(fs.readFileSync(path.join(DIR, `${slug}.json`), 'utf8'));

// Renumber a strand (and every code under it) and tag its standards.
function renumberStrand(strand, classCode, offset, variant) {
  const number = strand.number + offset;
  const recode = (code) => {
    const parts = code.split('.');
    parts[1] = String(number);
    return parts.join('.');
  };
  return {
    ...strand,
    number,
    sub_strands: strand.sub_strands.map((sub) => ({
      ...sub,
      content_standards: sub.content_standards.map((standard) => ({
        ...standard,
        code: recode(standard.code),
        ...(variant ? { variant } : {}),
        indicators: standard.indicators.map((indicator) => ({ ...indicator, code: recode(indicator.code) })),
      })),
    })),
  };
}

function write(slug, base, classes, sources, note) {
  const counts = Object.fromEntries(Object.entries(classes).map(([classCode, strands]) => {
    const stds = strands.flatMap((s) => s.sub_strands.flatMap((ss) => ss.content_standards));
    return [classCode, { content_standards: stds.length, indicators: stds.reduce((n, s) => n + s.indicators.length, 0) }];
  }));
  const output = {
    ...base,
    subject_slug: slug,
    derived_from: sources,
    derivation: note,
    source_by_class: Object.fromEntries(Object.keys(classes).map((c) => [c, base.source.url])),
    counts,
    anomalies: [],
    classes,
  };
  fs.writeFileSync(path.join(DIR, `${slug}.json`), `${JSON.stringify(output, null, 2)}\n`);
  console.log(`SHS:${slug}`, JSON.stringify(counts));
}

// Applied Technology specialisms, by strand name.
const appliedTechnology = load('applied_technology');
const SPECIALISMS = {
  applied_technology_auto_metal: /automotive|metal/i,
  applied_technology_building_wood: /building|wood/i,
  applied_technology_electrical_electronic: /electrical|electronic/i,
};
for (const [slug, pattern] of Object.entries(SPECIALISMS)) {
  const classes = Object.fromEntries(Object.entries(appliedTechnology.classes)
    .map(([classCode, strands]) => [classCode, strands.filter((strand) => pattern.test(strand.name || ''))])
    .filter(([, strands]) => strands.length));
  write(slug, appliedTechnology, classes, ['applied_technology'],
    `Strands of the Applied Technology curriculum whose names match ${pattern}. Unnamed strands are not assigned.`);
}

// Business Studies is the SHS1 course; Year 1 of both curricula.
const management = load('business_management');
const accounting = load('accounting');
write('business_studies', management, {
  SHS1: [
    ...(management.classes.SHS1 || []).map((strand) => renumberStrand(strand, 'SHS1', 0, 'Business Management')),
    ...(accounting.classes.SHS1 || []).map((strand) => renumberStrand(strand, 'SHS1', 10, 'Accounting')),
  ],
}, ['business_management', 'accounting'], 'Year 1 of Business Management (strands 1–9) and Accounting (strands 11+).');

// Specialism curricula merged into one subject with a variant per topic.
const MERGED = {
  home_economics: [
    ['home_economics__food_nutrition', 'Food and Nutrition'],
    ['home_economics__clothing_textiles', 'Clothing and Textiles'],
    ['home_economics__management_in_living', 'Management in Living'],
  ],
  religious_studies: [
    ['religious_studies__christian', 'Christian Religious Studies'],
    ['religious_studies__islamic', 'Islamic Religious Studies'],
  ],
};
for (const [slug, parts] of Object.entries(MERGED)) {
  const loaded = parts.map(([source, variant], index) => ({ data: load(source), variant, offset: index * 10 }));
  const classCodes = [...new Set(loaded.flatMap(({ data }) => Object.keys(data.classes)))].sort();
  const classes = Object.fromEntries(classCodes.map((classCode) => [classCode, loaded.flatMap(({ data, variant, offset }) =>
    (data.classes[classCode] || []).map((strand) => renumberStrand(strand, classCode, offset, variant)))]));
  write(slug, loaded[0].data, classes, parts.map(([source]) => source),
    `Specialism curricula merged; strands renumbered by +10 per specialism; each standard carries "variant": ${parts.map(([, v]) => v).join(', ')}.`);
}
