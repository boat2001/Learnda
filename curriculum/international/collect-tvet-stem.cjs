#!/usr/bin/env node
// Collects the international TVET and STEM programmes that line up with the
// GES SHS technical and STEM electives:
//   - Pearson BTEC International Level 2 and Level 3 (vocational; also the usual
//     "career-related study" in the IB Career-related Programme)
//   - Project Lead The Way (PLTW) high-school pathways: Engineering,
//     Biomedical Science, Computer Science
// and writes stem_tvet_map.json, linking each GES elective to its counterparts.
// Usage: node collect-tvet-stem.cjs [btec|pltw|map ...]
const fs = require('node:fs');
const { fetchText, fetchCached, pdfToText, clean, slugify, writeJson, today } = require('./lib/sources.cjs');

const PEARSON = 'https://qualifications.pearson.com';
const PLTW = 'https://www.pltw.org';

const rawPdfText = (pdf) => {
  const txt = pdf.replace(/\.pdf$/i, '.raw.txt');
  if (!fs.existsSync(txt)) require('node:child_process').execFileSync('pdftotext', ['-enc', 'UTF-8', pdf, txt], { stdio: 'ignore' });
  return fs.readFileSync(txt, 'utf8');
};

// --------------------------------------------------------------------- BTEC
const BTEC_LEVELS = [
  { level: 2, index: `${PEARSON}/en/qualifications/btec-international-level-2.html` },
  { level: 3, index: `${PEARSON}/en/qualifications/btec-international-level-3/btec-international-2019.html` },
];
const NOT_SECTORS = /resources|faqs|teaching-resources|btec-international-2019/;

/**
 * Newer creative-arts specifications are built from learning and teaching
 * modules ("Module A: Music Skills Development") with coded assessment units
 * ("A2: Creating musical material"). Returns { modules, units }.
 */
function parseBtecModules(raw) {
  const modules = new Map();
  for (const m of raw.matchAll(/^Module ([A-Z]):\s+(.+)$/gm)) {
    const t = clean(m[2]);
    if (t.length < 90 && !modules.has(m[1])) modules.set(m[1], t);
  }
  const units = new Map();
  for (const m of raw.matchAll(/^([A-Z])(\d{1,2}):\s+(.+)$/gm)) {
    const code = `${m[1]}${m[2]}`; const t = clean(m[3]);
    if (!modules.has(m[1]) || t.length > 110 || units.has(code)) continue;
    units.set(code, { unit: code, module: m[1], title: t.charAt(0).toUpperCase() + t.slice(1) });
  }
  return {
    modules: [...modules.entries()].sort().map(([code, title]) => ({ module: code, title })),
    units: [...units.values()].sort((a, b) => a.module.localeCompare(b.module) || Number(a.unit.slice(1)) - Number(b.unit.slice(1))),
  };
}

/** Unit headings "Unit 12: Pneumatic and Hydraulic Systems", most common spelling wins. */
function parseBtecUnits(raw) {
  const seen = new Map();
  for (const m of raw.matchAll(/^Unit (\d{1,3}):\s+(.+)$/gm)) {
    const n = Number(m[1]);
    const title = clean(m[2]).replace(/\s*\*+$/, '');
    if (title.length < 4 || title.length > 110 || /^\d+$/.test(title)) continue;
    const titles = seen.get(n) || new Map();
    titles.set(title, (titles.get(title) || 0) + 1);
    seen.set(n, titles);
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([n, titles]) => {
    const title = [...titles.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
    return { unit: n, title };
  });
}

async function collectBtec() {
  const summary = [];
  for (const { level, index } of BTEC_LEVELS) {
    const html = await fetchText('btec', index);
    const re = new RegExp(`/en/qualifications/btec-international-level-${level}/[a-z0-9-]+\\.html`, 'g');
    const pages = [...new Set(html.match(re) || [])].filter((p) => !NOT_SECTORS.test(p));
    for (const page of pages) {
      const sectorHtml = await fetchText('btec', PEARSON + page).catch(() => '');
      const name = clean((sectorHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]?.replace(/<[^>]+>/g, ' ') || page.split('/').pop().replace('.html', ''));
      const specs = [...new Set(sectorHtml.match(/\/content\/dam\/pdf\/[^"']*specification[^"']*\.pdf/gi) || [])]
        .filter((h) => !/sample|summary|amend|guide|changes/i.test(h.split('/').pop()));
      const sector = page.split('/').pop().replace(/\.html$/, '').replace(/-20\d\d$/, '');
      let units = []; let modules; let spec = null;
      for (const href of specs) {
        try {
          const raw = rawPdfText(await fetchCached('btec', PEARSON + href, { ext: '.pdf' }));
          let parsed = parseBtecUnits(raw); let mods;
          if (!parsed.length) ({ units: parsed, modules: mods } = parseBtecModules(raw));
          if (parsed.length > units.length) { units = parsed; modules = mods; spec = href; }
        } catch (err) { console.warn(`  ${sector}: ${err.message}`); }
      }
      const slug = slugify(sector);
      writeJson(`btec/level_${level}/${slug}.json`, {
        schema_version: 1,
        curriculum: 'pearson_btec_international',
        programme: `level_${level}`,
        subject_slug: slug,
        subject_name: name,
        level,
        ages: level === 2 ? '14-16' : '16-19',
        source: {
          title: `Pearson BTEC International Level ${level} ${name} specification`,
          publisher: 'Pearson Education Ltd',
          page_url: PEARSON + page,
          document_url: spec ? PEARSON + spec : null,
          licence: '© Pearson Education Limited. All rights reserved.',
        },
        extracted_on: today(),
        extraction_status: units.length ? 'machine_extracted_unreviewed' : 'course_listed_only',
        kept: 'Unit numbers and titles only. Learning aims and assessment criteria are not copied.',
        note: [
          modules
            ? 'This specification is built from learning and teaching modules, each assessed through coded assessment units (A1, A2...). Qualification sizes take different modules; see the structure section.'
            : 'Units are the whole sector bank: each qualification size (Certificate, Subsidiary Diploma, Diploma, Extended Diploma) takes some mandatory and some optional units. See the specification\'s structure tables.',
          units.length ? null : 'No unit headings could be read from the specification; fill from the PDF.',
        ].filter(Boolean).join(' '),
        modules,
        units,
      });
      summary.push(`L${level} ${slug}: ${modules ? `${modules.length} modules, ` : ''}${units.length} units`);
    }
  }
  console.log(`btec:\n  ${summary.join('\n  ')}`);
}

// --------------------------------------------------------------------- PLTW
const PLTW_PATHWAYS = [
  { slug: 'engineering', name: 'PLTW Engineering', page: `${PLTW}/curriculum/pltw-engineering` },
  { slug: 'biomedical_science', name: 'PLTW Biomedical Science', page: `${PLTW}/curriculum/biomedical-science` },
  { slug: 'computer_science', name: 'PLTW Computer Science', page: `${PLTW}/curriculum/pltw-computer-science` },
];

function parsePltwOutline(raw) {
  const text = raw.replace(/\r/g, '');
  const course = clean((text.match(/^\s*(.+?)\s*\|\s*Course Outline/m) || [])[1] || '');
  const units = new Map();
  // Match within one line only ([ \t], not \s): summary tables put "Unit 2",
  // "Unit 3" on consecutive lines, and \s would join them into one title.
  for (const m of text.matchAll(/^[ \t]*Unit[ \t]+(\d{1,2}):?[ \t]+([^\n]+?)[ \t]*$/gm)) {
    const n = Number(m[1]); const t = clean(m[2]);
    if (/^Unit\b|^Lesson\b|^\d+$/i.test(t)) continue;
    if (t.length < 90 && (!units.has(n) || !units.get(n).title)) units.set(n, { unit: n, title: t, lessons: [] });
  }
  const lessons = new Map();
  for (const m of text.matchAll(/^[ \t]*(?:Lesson|Problem|Project|Activity)[ \t]+(\d{1,2})\.(\d{1,2})[ \t]+([^\n]+?)[ \t]*$/gm)) {
    const code = `${m[1]}.${m[2]}`; const t = clean(m[3]);
    if (!lessons.has(code) && t.length < 90) lessons.set(code, { unit: Number(m[1]), code, title: t });
  }
  // "Beginning with Bones (16 days)" → title + pacing_days; "Personal Security (19%)" → weighting.
  const split = (t) => {
    const days = t.match(/\s*\((\d+)\s*days?\)\s*$/i);
    const pct = t.match(/\s*\((\d+)%\)\s*$/);
    const out = { title: clean(t.replace(/\s*\((\d+\s*days?|\d+%)\)\s*$/i, '')) };
    if (days) out.pacing_days = Number(days[1]);
    if (pct) out.weighting_percent = Number(pct[1]);
    return out;
  };
  for (const l of lessons.values()) {
    if (!units.has(l.unit)) units.set(l.unit, { unit: l.unit, title: null, lessons: [] });
    units.get(l.unit).lessons.push({ code: l.code, ...split(l.title) });
  }
  const list = [...units.values()].sort((a, b) => a.unit - b.unit)
    .map((u) => ({ unit: u.unit, ...(u.title ? split(u.title) : { title: null }), lessons: u.lessons }));
  return { course, units: list };
}

async function collectPltw() {
  const summary = [];
  // Each outline belongs to the pathway whose folder it sits in
  // (PLTW_ComputerScience/...), even when another pathway page links it too.
  const folderOf = { engineering: /PLTW_Engineering/i, biomedical_science: /PLTW_Biomed/i, computer_science: /PLTW_ComputerScience/i };
  for (const p of PLTW_PATHWAYS) {
    const html = await fetchText('pltw', p.page);
    const outlines = [...new Set(html.match(/\/hubfs\/[^"']*CourseOutline[^"']*\.pdf/gi) || [])]
      .filter((h) => !Object.entries(folderOf).some(([k, re]) => k !== p.slug && re.test(h)));
    for (const href of outlines) {
      let parsed;
      // Layout mode keeps each heading on its own line.
      try { parsed = parsePltwOutline(pdfToText(await fetchCached('pltw', PLTW + href, { ext: '.pdf' }))); } catch (err) { console.warn(`  ${href}: ${err.message}`); continue; }
      if (!parsed.course) continue;
      const slug = slugify(parsed.course);
      // The capstone outline is one shared document linked from every pathway.
      const dir = /PLTW_Brand/i.test(href) ? 'shared' : p.slug;
      writeJson(`pltw/${dir}/${slug}.json`, {
        schema_version: 1,
        curriculum: 'pltw',
        programme: dir,
        subject_slug: slug,
        subject_name: parsed.course,
        pathway: dir === 'shared' ? 'All PLTW pathways' : p.name,
        grades: [9, 10, 11, 12],
        source: {
          title: `PLTW ${parsed.course} Course Outline`,
          publisher: 'Project Lead The Way, Inc.',
          page_url: p.page,
          document_url: PLTW + href,
          licence: '© Project Lead The Way, Inc. All rights reserved.',
        },
        extracted_on: today(),
        extraction_status: parsed.units.length ? 'machine_extracted_unreviewed' : 'course_listed_only',
        kept: 'Unit and lesson titles only. Lesson descriptions and activities are not copied.',
        note: [
          'PLTW is a licensed programme for member schools; use it to shape project-based STEM content, not to reproduce PLTW activities.',
          parsed.units.length ? null : 'The capstone is an open project course with no fixed units.',
        ].filter(Boolean).join(' '),
        units: parsed.units,
      });
      summary.push(`${dir}/${slug}: ${parsed.units.length} units, ${parsed.units.reduce((n, u) => n + u.lessons.length, 0)} lessons`);
    }
  }
  console.log(`pltw:\n  ${summary.join('\n  ')}`);
}

// ---------------------------------------------------------------------- map
// Our own mapping from the GES SHS STEM and technical electives (files in
// ../standards/SHS) to the closest international counterparts. Paths are
// relative to this folder; a missing path is reported by the script.
const MAP = [
  { ges: 'aviation_aerospace', track: 'STEM', counterparts: ['pltw/engineering/aerospace_engineering.json', 'btec/level_3/engineering.json', 'ib/dp/physics.json', 'us/ap/physics_1.json'] },
  { ges: 'biomedical_science', track: 'STEM', counterparts: ['pltw/biomedical_science', 'btec/level_3/applied_science.json', 'btec/level_3/health_and_social_care.json', 'ib/dp/biology.json', 'us/ap/biology.json'] },
  { ges: 'engineering', track: 'STEM', counterparts: ['pltw/engineering', 'btec/level_3/engineering.json', 'btec/level_2/engineering.json'] },
  { ges: 'manufacturing', track: 'STEM', counterparts: ['pltw/engineering/computer_integrated_manufacturing.json', 'btec/level_3/engineering.json'] },
  { ges: 'robotics', track: 'STEM', counterparts: ['pltw/engineering/principles_of_engineering.json', 'pltw/engineering/digital_electronics.json', 'btec/level_3/engineering.json', 'btec/level_3/it.json'] },
  { ges: 'computing', track: 'STEM', counterparts: ['pltw/computer_science', 'us/ap/computer_science_principles.json', 'us/ap/computer_science_a.json', 'ib/dp/computer_science.json', 'btec/level_3/it.json'] },
  { ges: 'ict', track: 'STEM', counterparts: ['btec/level_2/information_technology.json', 'btec/level_3/it.json'] },
  { ges: 'applied_technology', track: 'TVET', counterparts: ['btec/level_2/engineering.json', 'btec/level_2/construction.json', 'btec/level_3/engineering.json', 'btec/level_3/construction.json'] },
  { ges: 'applied_technology_auto_metal', track: 'TVET', counterparts: ['btec/level_3/engineering.json'] },
  { ges: 'applied_technology_building_wood', track: 'TVET', counterparts: ['btec/level_2/construction.json', 'btec/level_3/construction.json', 'pltw/engineering/civil_engineering_and_architecture.json'] },
  { ges: 'applied_technology_electrical_electronic', track: 'TVET', counterparts: ['btec/level_3/engineering.json', 'pltw/engineering/digital_electronics.json'] },
  { ges: 'design_communication_technology', track: 'TVET', counterparts: ['pltw/engineering/introduction_to_engineering_design.json', 'btec/level_3/art_and_design.json', 'btec/level_3/creative_media.json'] },
  { ges: 'agriculture', track: 'TVET', counterparts: ['btec/level_3/land_based.json'] },
  { ges: 'agricultural_science', track: 'TVET', counterparts: ['btec/level_3/land_based.json', 'btec/level_3/applied_science.json'] },
  { ges: 'home_economics__food_nutrition', track: 'TVET', counterparts: ['btec/level_2/hospitality.json', 'btec/level_3/hospitality.json'] },
  { ges: 'home_economics__clothing_textiles', track: 'TVET', counterparts: ['btec/level_3/art_and_design.json'] },
  { ges: 'business_management', track: 'TVET', counterparts: ['btec/level_2/business.json', 'btec/level_3/business.json'] },
];

function writeMap() {
  const exists = (p) => fs.existsSync(`${__dirname}/${p}`);
  const missing = [];
  const rows = MAP.map((r) => {
    if (!fs.existsSync(`${__dirname}/../standards/SHS/${r.ges}.json`)) missing.push(`GES ${r.ges}`);
    const counterparts = r.counterparts.filter((p) => (exists(p) ? true : (missing.push(p), false)));
    return { ges_subject: r.ges, ges_file: `../standards/SHS/${r.ges}.json`, track: r.track, counterparts };
  });
  writeJson('stem_tvet_map.json', {
    schema_version: 1,
    generated_on: today(),
    note: 'Our own mapping, not from any publisher: each GES SHS STEM or technical (TVET) elective, with the international programmes closest to it. Use it to borrow structure and project ideas; content must still follow the GES standard. Ghana\'s national CTVET competency-based qualifications (NTVETQF) belong with the GES standards, not here.',
    rows,
  });
  console.log(`map: ${rows.length} GES electives${missing.length ? `; missing: ${missing.join(', ')}` : ''}`);
}

const TASKS = { btec: collectBtec, pltw: collectPltw, map: writeMap };
(async () => {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TASKS);
  for (const t of wanted) {
    if (!TASKS[t]) throw new Error(`unknown task ${t}`);
    await TASKS[t]();
  }
})().catch((err) => { console.error(err); process.exit(1); });
