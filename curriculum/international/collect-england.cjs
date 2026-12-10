// Collects the National Curriculum in England (EYFS, KS1–KS4) used by
// Ghanaian "British curriculum" schools before Cambridge or Edexcel IGCSE.
//
//   node curriculum/international/collect-england.cjs
//
// Source: the programmes of study on GOV.UK, read through the GOV.UK content
// API. They are Crown copyright under the Open Government Licence v3.0, so
// the statutory statements are kept word for word, with attribution. The
// non-statutory "Notes and guidance" and "Examples" are skipped.
//
// The Curriculum and Assessment Review (final report, November 2025) leads to
// a revised national curriculum for first teaching from September 2028. This
// collects the curriculum in force now (2014, maths updated 2021); rerun when
// the new programmes of study are published.
//
// Output: curriculum/international/england/<key_stage_group>/<subject>.json
const cheerio = require('cheerio');
const { fetchText, fetchCached, pdfToText, clean, writeJson, today } = require('./lib/sources.cjs');

const API = 'https://www.gov.uk/api/content';
const ATTRIBUTION = 'Contains public sector information licensed under the Open Government Licence v3.0. © Crown copyright, Department for Education.';
const LICENCE = 'OGL-UK-3.0';

const SUBJECTS = [
  ['english', 'english', 'English'],
  ['mathematics', 'mathematics', 'Mathematics'],
  ['science', 'science', 'Science'],
  ['computing', 'computing', 'Computing'],
  ['geography', 'geography', 'Geography'],
  ['history', 'history', 'History'],
  ['art-and-design', 'art_design', 'Art and design'],
  ['design-and-technology', 'design_technology', 'Design and technology'],
  ['languages-progammes', 'languages', 'Languages'], // GOV.UK's own spelling of the slug
  ['music', 'music', 'Music'],
  ['physical-education', 'physical_education', 'Physical education'],
  ['citizenship', 'citizenship', 'Citizenship'],
];

// Year group → key stage. Ghana schools using this curriculum label classes
// "Year 1"–"Year 13" (Reception before Year 1).
const KEY_STAGE_OF_YEAR = { 1: 'KS1', 2: 'KS1', 3: 'KS2', 4: 'KS2', 5: 'KS2', 6: 'KS2', 7: 'KS3', 8: 'KS3', 9: 'KS3', 10: 'KS4', 11: 'KS4' };
const YEARS_OF_KEY_STAGE = { KS1: [1, 2], KS2: [3, 4, 5, 6], KS3: [7, 8, 9], KS4: [10, 11] };

const SKIP_HEADING = /notes and guidance|examples \(non-statutory\)|^non-statutory/i;
const PREAMBLE = /^(purpose of study|aims|attainment targets|school curriculum|information and communication technology|spoken language$|reading$|writing$|spelling, vocabulary|scientific knowledge|the nature, processes|subject content$)/i;

/** "Year 3 programme of study", "Years 5 and 6 …", "Key stage 2", "Lower key stage 2 – years 3 and 4". */
function parsePeriod(text) {
  const t = clean(text).replace(/[–—]/g, '-');
  const years = [...t.matchAll(/\b(?:year|years)\s+(\d{1,2})(?:\s*(?:and|to|-)\s*(\d{1,2}))?/gi)].flatMap((m) => {
    const a = Number(m[1]); const b = Number(m[2] || m[1]);
    return Array.from({ length: b - a + 1 }, (_, k) => a + k);
  });
  const ks = t.match(/key stage\s+(\d)/i);
  if (years.length) return { label: t, years, key_stage: KEY_STAGE_OF_YEAR[years[0]] };
  if (ks) return { label: t, years: YEARS_OF_KEY_STAGE[`KS${ks[1]}`], key_stage: `KS${ks[1]}` };
  return null;
}

function parseProgramme(bodyHtml) {
  const $ = cheerio.load(bodyHtml);
  const periods = [];
  let period = null;
  let topic = null;
  let skipping = false;
  let inPreamble = true;

  const ensureTopic = (name) => {
    if (!period) return null;
    let t = period.topics.find((x) => x.name === name);
    if (!t) { t = { name, statements: [] }; period.topics.push(t); }
    return t;
  };

  $('.govspeak').children().each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = clean($(el).text());
    if (tag === 'h2') {
      const p = parsePeriod(text);
      if (p) {
        inPreamble = false;
        period = periods.find((x) => x.label === p.label) || { ...p, topics: [] };
        if (!periods.includes(period)) periods.push(period);
        topic = null; skipping = false;
      }
      return;
    }
    if (inPreamble) return;
    if (/^h[3-4]$/.test(tag)) {
      if (SKIP_HEADING.test(text)) { skipping = true; return; }
      if (PREAMBLE.test(text) && tag === 'h3' && !period?.topics.length && text.toLowerCase() === 'subject content') { skipping = false; topic = null; return; }
      skipping = false;
      topic = ensureTopic(text.replace(/\s+-\s+/g, ': '));
      return;
    }
    if (skipping || !period) return;
    if (tag === 'ul' || tag === 'ol') {
      const target = topic || ensureTopic('Subject content');
      $(el).children('li').each((__, li) => {
        const own = clean($(li).clone().children('ul,ol').remove().end().text());
        const subs = $(li).children('ul,ol').children('li').map((___, s) => clean($(s).text())).get();
        if (own) target.statements.push(subs.length ? { text: own.replace(/:$/, ''), parts: subs } : own);
      });
    }
  });
  // Drop empty topics (headings that only introduced guidance).
  for (const p of periods) p.topics = p.topics.filter((t) => t.statements.length);
  return periods.filter((p) => p.topics.length);
}

async function collectSubject([slugPart, subjectSlug, name]) {
  const pub = `/government/publications/national-curriculum-in-england-${slugPart}${slugPart.endsWith('progammes') ? '' : '-programmes'}-of-study`;
  const meta = JSON.parse(await fetchText('england', `${API}${pub}`, { ext: '.json' }));
  const htmlAttachment = (meta.details.attachments || []).find((a) => a.attachment_type === 'html');
  if (!htmlAttachment) return { subjectSlug, status: 'no HTML attachment' };
  const doc = JSON.parse(await fetchText('england', `${API}${htmlAttachment.url}`, { ext: '.json' }));
  const periods = parseProgramme(doc.details.body);
  const byGroup = { primary: periods.filter((p) => ['KS1', 'KS2'].includes(p.key_stage)), secondary: periods.filter((p) => ['KS3', 'KS4'].includes(p.key_stage)) };
  const rows = [];
  for (const [group, list] of Object.entries(byGroup)) {
    if (!list.length) continue;
    const statements = list.reduce((n, p) => n + p.topics.reduce((m, t) => m + t.statements.length, 0), 0);
    writeJson(`england/${group}/${subjectSlug}.json`, {
      schema_version: 1,
      curriculum: 'england_national_curriculum',
      programme: group,
      subject_slug: subjectSlug,
      subject_name: name,
      source: {
        title: htmlAttachment.title,
        publisher: 'Department for Education (England)',
        page_url: `https://www.gov.uk${pub}`,
        document_url: `https://www.gov.uk${htmlAttachment.url}`,
        updated: (doc.public_updated_at || meta.public_updated_at || '').slice(0, 10),
        licence: LICENCE,
        attribution: ATTRIBUTION,
      },
      extracted_on: today(),
      extraction_status: 'machine_extracted_unreviewed',
      kept: 'Statutory programme-of-study statements, word for word. Non-statutory notes, guidance and examples are not kept.',
      counts: { periods: list.length, topics: list.reduce((n, p) => n + p.topics.length, 0), statements },
      periods: list.map((p) => ({ label: p.label, key_stage: p.key_stage, years: p.years, topics: p.topics })),
    });
    rows.push({ subjectSlug, group, periods: list.length, topics: list.reduce((n, p) => n + p.topics.length, 0), statements });
  }
  return rows;
}

// EYFS: the statutory framework PDF. We keep the seven areas of learning and
// the 17 early learning goals (ELG) names, checked against the PDF text.
const EYFS_AREAS = [
  ['communication_language', 'Communication and Language', ['Listening, Attention and Understanding', 'Speaking'], 'prime'],
  ['psed', 'Personal, Social and Emotional Development', ['Self-Regulation', 'Managing Self', 'Building Relationships'], 'prime'],
  ['physical_development', 'Physical Development', ['Gross Motor Skills', 'Fine Motor Skills'], 'prime'],
  ['literacy', 'Literacy', ['Comprehension', 'Word Reading', 'Writing'], 'specific'],
  ['mathematics', 'Mathematics', ['Number', 'Numerical Patterns'], 'specific'],
  ['understanding_the_world', 'Understanding the World', ['Past and Present', 'People, Culture and Communities', 'The Natural World'], 'specific'],
  ['expressive_arts_design', 'Expressive Arts and Design', ['Creating with Materials', 'Being Imaginative and Expressive'], 'specific'],
];

async function collectEyfs() {
  const pub = '/government/publications/early-years-foundation-stage-framework--2';
  const meta = JSON.parse(await fetchText('england', `${API}${pub}`, { ext: '.json' }));
  const pdfs = (meta.details.attachments || []).filter((a) => a.attachment_type === 'file' && /group and school-based/i.test(a.title));
  const chosen = pdfs[0] || (meta.details.attachments || []).find((a) => a.attachment_type === 'file');
  const text = clean(pdfToText(await fetchCached('england', chosen.url, { ext: '.pdf' })));
  const missing = EYFS_AREAS.flatMap(([, area, goals]) => [area, ...goals]).filter((s) => !text.toLowerCase().includes(s.toLowerCase()));
  // Each ELG's descriptors: "Children at the expected level of development will: - …"
  const goals = EYFS_AREAS.map(([slug, area, elgs, kind]) => ({ slug, name: area, kind, early_learning_goals: elgs }));
  writeJson('england/eyfs/framework.json', {
    schema_version: 1,
    curriculum: 'england_national_curriculum',
    programme: 'eyfs',
    stages: ['Nursery', 'Reception'],
    ages: '3–5 (the EYFS runs from birth to 5; schools teach it in Nursery and Reception)',
    source: {
      title: chosen.title,
      publisher: 'Department for Education (England)',
      page_url: `https://www.gov.uk${pub}`,
      document_url: chosen.url,
      updated: (meta.public_updated_at || '').slice(0, 10),
      licence: LICENCE,
      attribution: ATTRIBUTION,
    },
    extracted_on: today(),
    extraction_status: missing.length ? 'checked_with_gaps' : 'checked_against_source',
    note: 'Three prime and four specific areas of learning; the 17 early learning goals are what children are assessed against at the end of Reception.',
    areas: goals,
    anomalies: missing.map((s) => `not found in framework text: ${s}`),
  });
  return [{ subjectSlug: 'eyfs', areas: goals.length, goals: goals.reduce((n, g) => n + g.early_learning_goals.length, 0), missing: missing.length }];
}

async function main() {
  const rows = [...await collectEyfs()];
  for (const s of SUBJECTS) {
    try { rows.push(...[].concat(await collectSubject(s))); } catch (err) { rows.push({ subjectSlug: s[1], status: err.message }); }
  }
  console.table(rows);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { parsePeriod, parseProgramme };
