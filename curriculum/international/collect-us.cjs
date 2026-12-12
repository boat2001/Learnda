#!/usr/bin/env node
// Collects American curriculum structures:
//   - Common Core State Standards (Mathematics, English Language Arts), K-12
//   - Next Generation Science Standards (NGSS), K-12
//   - C3 Framework for Social Studies (headings only)
//   - Advanced Placement (AP) course units and topics
//
// Standards come from the Common Standards Project API (ASN data, CC BY 3.0 US,
// D2L Corporation). AP units come from each course's public "Course at a Glance"
// PDF on AP Central. Usage: node collect-us.cjs [ccss|ngss|c3|ap ...]
const fs = require('node:fs');
const { fetchText, fetchCached, pdfToText, clean, slugify, writeJson, today } = require('./lib/sources.cjs');

const CSP = 'https://api.commonstandardsproject.com/api/v1';
const JURISDICTIONS = {
  ccss: '67810E9EF6944F9383DCC602A3484C23',
  ngss: '71E5AA409D894EB0B43A8CD82F727BFE',
  c3: '63B92F2164654D019589410B6CA225EA',
};
const CSP_LICENCE = {
  title: 'CC BY 3.0 US',
  url: 'http://creativecommons.org/licenses/by/3.0/us/',
  rights_holder: 'D2L Corporation (Achievement Standards Network data, via the Common Standards Project)',
};

const getJson = async (url) => JSON.parse(await fetchText('us/csp', url, { ext: '.json' }));
const jurisdiction = async (id) => (await getJson(`${CSP}/jurisdictions/${id}`)).data;
const standardSet = async (id) => (await getJson(`${CSP}/standard_sets/${id}`)).data;

// "Grade K" -> 0, "Grade 3" -> 3, "Grades 9, 10, 11, 12" -> [9..12], "Grades 6, 7, 8" -> [6,7,8]
function gradesOf(title) {
  const nums = [...String(title).matchAll(/\b(K|\d{1,2})\b/g)].map((m) => (m[1] === 'K' ? 0 : Number(m[1])));
  return nums.length ? nums : null;
}
const gradeLabel = (g) => (g === 0 ? 'Kindergarten' : `Grade ${g}`);

/**
 * Turns a CSP standard set into strands. The tree is flattened by depth:
 * shallowest headings become strands, the next headings become sub-strands,
 * leaves become statements (kept only when `keepText` is set).
 */
function toStrands(set, { keepText }) {
  const items = Object.values(set.standards).sort((a, b) => a.position - b.position);
  const byId = new Map(items.map((x) => [x.id, x]));
  const children = new Map();
  for (const x of items) {
    if (!x.parentId || !byId.has(x.parentId)) continue;
    if (!children.has(x.parentId)) children.set(x.parentId, []);
    children.get(x.parentId).push(x);
  }
  const roots = items.filter((x) => !x.parentId || !byId.has(x.parentId));
  const text = (x) => clean(x.description);
  const leaves = (x) => {
    const kids = children.get(x.id) || [];
    if (!kids.length) return [x];
    return kids.flatMap(leaves);
  };
  const statement = (x) => {
    const s = { code: x.statementNotation || null };
    if (keepText) s.text = text(x);
    return s;
  };

  return roots.map((root) => {
    const kids = children.get(root.id) || [];
    const headed = kids.filter((k) => (children.get(k.id) || []).length);
    const strand = { name: text(root), code: root.statementNotation || null };
    if (headed.length) {
      strand.sub_strands = kids.map((k) => ({
        name: (children.get(k.id) || []).length || !keepText ? text(k) : null,
        code: k.statementNotation || null,
        statements: leaves(k).filter((l) => l !== k || !(children.get(k.id) || []).length).map(statement),
      }));
      // A leaf sitting directly under the strand has no heading of its own.
      strand.sub_strands = strand.sub_strands.map((s) => (s.name ? s : { ...s, name: null }));
    } else {
      strand.statements = kids.map(statement);
    }
    return strand;
  }).filter((s) => s.name);
}

const countStatements = (strands) => strands.reduce((n, s) => n
  + (s.statements || []).length
  + (s.sub_strands || []).reduce((m, ss) => m + ss.statements.length, 0), 0);

// ---------------------------------------------------------------- Common Core
async function collectCcss() {
  const j = await jurisdiction(JURISDICTIONS.ccss);
  const subjects = [
    { slug: 'mathematics', name: 'Mathematics', match: (s) => s.subject === 'Mathematics' && s.document?.title === 'Common Core State Standards for Mathematics' },
    { slug: 'english_language_arts', name: 'English Language Arts & Literacy', match: (s) => s.subject === 'English Language Arts & Literacy' },
  ];
  for (const subj of subjects) {
    const sets = j.standardSets.filter(subj.match)
      // HS maths comes both as one combined set and split by conceptual category; keep the split.
      .filter((s) => !/All Topics/i.test(s.title));
    const periods = [];
    let anchors;
    for (const meta of sets) {
      const set = await standardSet(meta.id);
      const all = toStrands(set, { keepText: true });
      // The College and Career Readiness anchor standards repeat in every grade; kept once.
      const isAnchor = (s) => /^College and Career Readiness Anchor Standards/i.test(s.name);
      if (!anchors && all.some(isAnchor)) anchors = all.filter(isAnchor);
      const strands = all
        // The eight Mathematical Practices repeat in every grade; kept once, below.
        .filter((s) => !/^Standards for Mathematical Practice$/i.test(s.name) && !isAnchor(s));
      const grades = /^High School/i.test(meta.title) ? [9, 10, 11, 12] : gradesOf(meta.title);
      periods.push({
        label: meta.title.replace(/—/g, '-'),
        grades,
        conceptual_category: /^High School/i.test(meta.title) ? meta.title.replace(/^High School\s*[—-]\s*/i, '') : undefined,
        source_set: meta.id,
        strands,
      });
    }
    periods.sort((a, b) => (a.grades?.[0] ?? 99) - (b.grades?.[0] ?? 99) || a.label.localeCompare(b.label));
    let practices;
    if (subj.slug === 'mathematics') {
      const meta = j.standardSets.find((s) => s.subject === 'Mathematics' && s.title === 'Standards for Mathematical Practice');
      if (meta) practices = toStrands(await standardSet(meta.id), { keepText: true });
    }
    writeJson(`us/common_core/${subj.slug}.json`, {
      schema_version: 1,
      curriculum: 'us_common_core',
      programme: 'k12',
      subject_slug: subj.slug,
      subject_name: subj.name,
      source: {
        title: sets[0]?.document?.title || subj.name,
        publisher: 'National Governors Association Center for Best Practices and Council of Chief State School Officers',
        page_url: 'https://www.thecorestandards.org/',
        document_url: sets[0]?.document?.sourceURL || null,
        data_source: 'Common Standards Project API (https://commonstandardsproject.com)',
        licence: 'CCSS public licence',
        attribution: '© Copyright 2010. National Governors Association Center for Best Practices and Council of Chief State School Officers. All rights reserved.',
        data_licence: CSP_LICENCE,
      },
      extracted_on: today(),
      extraction_status: 'machine_extracted_unreviewed',
      kept: 'Standards statements, word for word, under the CCSS public licence (attribution above is required wherever they are shown).',
      counts: { periods: periods.length, statements: periods.reduce((n, p) => n + countStatements(p.strands), 0) },
      mathematical_practices: practices,
      anchor_standards: anchors,
      periods,
    });
    console.log(`ccss ${subj.slug}: ${periods.length} periods`);
  }
}

// ---------------------------------------------------------------------- NGSS
async function collectNgss() {
  const j = await jurisdiction(JURISDICTIONS.ngss);
  const sets = j.standardSets.filter((s) => s.subject === 'Science' && s.document?.title === 'Next Generation Science Standards' && gradesOf(s.title));
  const periods = [];
  for (const meta of sets) {
    const set = await standardSet(meta.id);
    const all = toStrands(set, { keepText: false });
    const isDimension = (s) => /^(SEP|DCI|CCC)$/.test(s.code || '');
    // Topics: "Forces and Interactions 3-PS2" → performance-expectation codes.
    // The "Students who demonstrate understanding can:" wrapper is dropped.
    const strands = all.filter((s) => !isDimension(s)).map((s) => ({
      name: s.name,
      code: s.code,
      performance_expectations: [
        ...(s.statements || []),
        ...(s.sub_strands || []).flatMap((ss) => ss.statements),
      ].map((x) => x.code).filter(Boolean),
    }));
    // The three dimensions, as headings with their codes.
    const dimensions = all.filter(isDimension).map((s) => ({
      name: s.name,
      code: s.code,
      elements: (s.sub_strands || []).filter((ss) => ss.name).map((ss) => ({ name: ss.name, code: ss.code })),
    }));
    periods.push({ label: meta.title, grades: gradesOf(meta.title), source_set: meta.id, strands, dimensions });
  }
  periods.sort((a, b) => a.grades[0] - b.grades[0]);
  writeJson('us/ngss/science.json', {
    schema_version: 1,
    curriculum: 'us_ngss',
    programme: 'k12',
    subject_slug: 'science',
    subject_name: 'Science (Next Generation Science Standards)',
    source: {
      title: 'Next Generation Science Standards',
      publisher: 'Achieve, Inc. on behalf of the NGSS Lead States',
      page_url: 'https://www.nextgenscience.org/',
      data_source: 'Common Standards Project API (https://commonstandardsproject.com)',
      licence: '© 2013 Achieve, Inc. All rights reserved.',
      notice: 'NGSS is a registered trademark of WestEd. Neither WestEd nor the lead states and partners that developed the NGSS were involved in the production of this product, and do not endorse it.',
      data_licence: CSP_LICENCE,
    },
    extracted_on: today(),
    extraction_status: 'machine_extracted_unreviewed',
    kept: 'Topic headings and performance-expectation codes only. Statements are not copied; write original content against the codes.',
    counts: { periods: periods.length, performance_expectations: periods.reduce((n, p) => n + p.strands.reduce((m, s) => m + s.performance_expectations.length, 0), 0) },
    periods,
  });
  console.log(`ngss: ${periods.length} periods`);
}

// ------------------------------------------------------------------------ C3
async function collectC3() {
  const j = await jurisdiction(JURISDICTIONS.c3);
  const sets = j.standardSets.filter((s) => /C3/.test(s.document?.title || '') && s.subject === 'Social Studies');
  const periods = [];
  for (const meta of sets) {
    const set = await standardSet(meta.id);
    const strands = toStrands(set, { keepText: false }).map((s) => ({
      name: s.name,
      code: s.code,
      sub_strands: (s.sub_strands || []).filter((ss) => ss.name).map((ss) => ({ name: ss.name, code: ss.code, indicator_codes: ss.statements.map((x) => x.code).filter(Boolean) })),
    }));
    periods.push({ label: meta.title, grades: gradesOf(meta.title), source_set: meta.id, strands });
  }
  periods.sort((a, b) => a.grades[0] - b.grades[0]);
  writeJson('us/c3/social_studies.json', {
    schema_version: 1,
    curriculum: 'us_c3_social_studies',
    programme: 'k12',
    subject_slug: 'social_studies',
    subject_name: 'Social Studies (C3 Framework)',
    source: {
      title: 'College, Career, and Civic Life (C3) Framework for Social Studies State Standards',
      publisher: 'National Council for the Social Studies',
      page_url: 'https://www.socialstudies.org/standards/c3',
      data_source: 'Common Standards Project API (https://commonstandardsproject.com)',
      licence: '© 2013 National Council for the Social Studies. All rights reserved.',
      data_licence: CSP_LICENCE,
    },
    extracted_on: today(),
    extraction_status: 'machine_extracted_unreviewed',
    kept: 'Dimension and discipline headings with indicator codes only.',
    note: 'C3 is a framework that US states adapt; American schools abroad usually follow a state version (often California, Virginia or AERO). Check which one a partner school uses.',
    periods,
  });
  console.log(`c3: ${periods.length} periods`);
}

// ------------------------------------------------------------------------ AP
const AP_ROOT = 'https://apcentral.collegeboard.org';
// Courses without units to list: portfolio art, the Capstone wrappers, and
// courses that are assessed by project only.
const AP_SKIP = new Set(['ap-course-audit', 'ap-capstone', 'ap-research', 'ap-career-kickstart']);

function parseCourseAtAGlance(raw) {
  // Work on one long string: columns wrap titles over blank lines, and each
  // topic is preceded by a practice/skill number ("2 1.1 Structure of Water").
  const flat = clean(raw.replace(/�/g, '-').replace(/[\x00-\x1f]/g, ' '));
  // Unit headings: "UNIT Chemistry 1 of Life ~9-11 Class Periods" → 1, "Chemistry of Life".
  const units = new Map();
  for (const m of flat.matchAll(/\bUNIT\s+((?:(?!\bUNIT\b|~|%|Class Periods|\d{1,2}\.\d{1,2}\b).){1,90})/g)) {
    const body = m[1];
    const num = body.match(/(?:^|\s)(\d{1,2})(?=\s|$)/);
    if (!num) continue;
    const name = clean(body.replace(num[0], ' ').replace(/\b\d+\b/g, ' '));
    const n = Number(num[1]);
    if (name && !units.has(n)) units.set(n, name);
  }
  // Topic headings "1.1 Title": the title stops at the next number, UNIT, or page furniture.
  const topics = [];
  const re = /(?<![\d.])(\d{1,2})\.(\d{1,2})\s+([A-Z][^~%]*?)(?=\s+(?:\d|UNIT\b|Progress Check|Multiple-Choice|Free-Response|NOTE\b|Personal Progress)|\s*[~%]|$)/g;
  for (const m of flat.matchAll(re)) {
    const unit = Number(m[1]);
    const title = clean(m[3]);
    if (title.length > 90) continue; // ran into a paragraph, not a heading
    topics.push({ unit, code: `${m[1]}.${m[2]}`, title, suspect: /\b(and|of|the|in|to|with|for|on|a|an|Cell)$/i.test(title) || title.length < 4 });
  }
  const seen = new Set();
  const unique = topics.filter((t) => (seen.has(t.code) ? false : seen.add(t.code)));
  const unitNums = [...new Set([...units.keys(), ...unique.map((t) => t.unit)])].sort((a, b) => a - b);
  return unitNums.map((n) => ({
    unit: n,
    name: units.get(n) || null,
    topics: unique.filter((t) => t.unit === n)
      .sort((a, b) => Number(a.code.split('.')[1]) - Number(b.code.split('.')[1]))
      .map((t) => (t.suspect ? { code: t.code, title: t.title, check: 'title may be cut off' } : { code: t.code, title: t.title })),
  }));
}

/**
 * Parses a Course and Exam Description: each topic page starts with
 * "TOPIC 1.2" then its title, and each unit opener with "UNIT 1" then its name.
 */
function parseCed(raw) {
  const lines = raw.replace(/\r/g, '').replace(/�/g, '-').split('\n').map((l) => clean(l.replace(/[\x00-\x1f]/g, ' ')));
  const furniture = /^(UNIT|TOPIC|AVAILABLE RESOURCES|Required Course Content|SUGGESTED SKILL|ENDURING UNDERSTANDING|LEARNING OBJECTIVE|ESSENTIAL KNOWLEDGE|Return to Table|AP .* Course and Exam Description|Course Framework|V\.\d|\d+[–-]\d+%|~?\d+[–-]\d+ Class Periods|Page \d+|\d+$)/i;
  const titleAfter = (i) => {
    const out = [];
    for (let k = i + 1; k < Math.min(lines.length, i + 6); k += 1) {
      if (!lines[k]) { if (out.length) break; continue; }
      if (furniture.test(lines[k])) break;
      out.push(lines[k]);
    }
    return clean(out.join(' '));
  };
  const units = new Map(); const topics = new Map();
  lines.forEach((l, i) => {
    let m = l.match(/^UNIT\s+(\d{1,2})$/);
    if (m) {
      const name = titleAfter(i);
      if (name && name.length < 90 && !units.has(Number(m[1]))) units.set(Number(m[1]), name);
      return;
    }
    m = l.match(/^TOPIC\s+(\d{1,2})\.(\d{1,2})\b\s*(.*)$/);
    if (m) {
      const code = `${m[1]}.${m[2]}`;
      const title = clean(m[3]) || titleAfter(i);
      if (title && title.length < 120 && !topics.has(code)) topics.set(code, { unit: Number(m[1]), code, title });
    }
  });
  const nums = [...new Set([...units.keys(), ...[...topics.values()].map((t) => t.unit)])].sort((a, b) => a - b);
  return nums.map((n) => ({
    unit: n,
    name: units.get(n) || null,
    topics: [...topics.values()].filter((t) => t.unit === n)
      .sort((a, b) => Number(a.code.split('.')[1]) - Number(b.code.split('.')[1]))
      .map((t) => {
        const bcOnly = /\bBC ONLY\b/i.test(t.title);
        const title = clean(t.title.replace(/\bBC ONLY\b/i, ''));
        return bcOnly ? { code: t.code, title, bc_only: true } : { code: t.code, title };
      }),
  }));
}

const rawText = (pdf) => {
  const txt = pdf.replace(/\.pdf$/i, '.raw.txt');
  if (!fs.existsSync(txt)) require('node:child_process').execFileSync('pdftotext', ['-enc', 'UTF-8', pdf, txt], { stdio: 'ignore' });
  return fs.readFileSync(txt, 'utf8');
};

// Course pages that do not link their own documents: borrow a sibling's.
const AP_DOCS_FROM = { 'ap-calculus-ab': 'ap-calculus-bc' };

async function collectAp() {
  const index = await fetchText('us/ap', `${AP_ROOT}/courses`);
  const slugs = [...new Set([...index.matchAll(/href="\/courses\/(ap-[a-z0-9-]+)"/g)].map((m) => m[1]))].filter((s) => !AP_SKIP.has(s));
  const summary = [];
  for (const slug of slugs) {
    const page = await fetchText('us/ap', `${AP_ROOT}/courses/${slug}/course`).catch(() => '');
    const name = clean((page.match(/<title>([^<|–]+)/) || [])[1] || slug).replace(/\s+Course$/i, '');
    const docPage = AP_DOCS_FROM[slug] ? await fetchText('us/ap', `${AP_ROOT}/courses/${AP_DOCS_FROM[slug]}/course`).catch(() => '') : page;
    const caag = (docPage.match(/href="(\/media\/pdf\/[^"]*course-at-a-glance\.pdf)"/) || [])[1];
    // The main description, not its "clarifications and corrections" companion.
    const ced = [...docPage.matchAll(/href="(\/media\/pdf\/[^"]*course-and-exam-description(?:-[a-z0-9-]*)?\.pdf)"/g)]
      .map((m) => m[1]).find((h) => !/clarification|correction/i.test(h));
    let units = []; let status = 'course_listed_only'; let usedDoc = null;
    const hasTopics = (us) => us.some((u) => u.topics.length);
    // Prefer the full Course and Exam Description (clean one-topic-per-page
    // headers); fall back to the two-column Course at a Glance.
    for (const [kind, href, parse] of [['ced', ced, parseCed], ['caag', caag, parseCourseAtAGlance]]) {
      if (!href || hasTopics(units)) continue;
      try {
        const pdf = await fetchCached('us/ap', AP_ROOT + href, { ext: '.pdf' });
        const parsed = parse(rawText(pdf));
        if (hasTopics(parsed) || (!units.length && parsed.length)) { units = parsed; usedDoc = { kind, href }; }
      } catch (err) {
        console.warn(`  ${slug} ${kind}: ${err.message}`);
      }
    }
    if (slug === 'ap-calculus-ab') {
      // The AB/BC document is shared: AB is units 1-8 without the BC-only topics.
      units = units.filter((u) => u.unit <= 8).map((u) => ({ ...u, topics: u.topics.filter((t) => !t.bc_only) }));
    }
    if (hasTopics(units)) status = 'machine_extracted_unreviewed';
    const flagged = units.reduce((n, u) => n + u.topics.filter((t) => t.check).length + (u.name ? 0 : 1), 0);
    const file = slug.replace(/^ap-/, '').replace(/-/g, '_');
    writeJson(`us/ap/${file}.json`, {
      schema_version: 1,
      curriculum: 'us_advanced_placement',
      programme: 'ap',
      subject_slug: file,
      subject_name: name,
      grades: [10, 11, 12],
      source: {
        title: usedDoc?.kind === 'caag' ? `${name} Course at a Glance` : `${name} Course and Exam Description`,
        publisher: 'College Board',
        page_url: `${AP_ROOT}/courses/${slug}/course`,
        document_url: usedDoc ? AP_ROOT + usedDoc.href : (ced ? AP_ROOT + ced : null),
        course_at_a_glance: caag ? AP_ROOT + caag : null,
        licence: '© College Board. All rights reserved.',
      },
      extracted_on: today(),
      extraction_status: status,
      kept: 'Unit and topic headings only. Learning objectives and essential knowledge are not copied.',
      flagged_for_review: flagged,
      note: status === 'course_listed_only'
        ? 'No numbered topics could be read (portfolio or project-based course, a language course organised by themes, or a layout the parser could not read). Units, where found, are kept; fill topics from the Course and Exam Description.'
        : undefined,
      units,
    });
    summary.push(`${file}: ${units.length} units, ${units.reduce((n, u) => n + u.topics.length, 0)} topics${flagged ? `, ${flagged} flagged` : ''}`);
  }
  console.log(`ap: ${slugs.length} courses\n  ${summary.join('\n  ')}`);
}

const TASKS = { ccss: collectCcss, ngss: collectNgss, c3: collectC3, ap: collectAp };
(async () => {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TASKS);
  for (const t of wanted) {
    if (!TASKS[t]) throw new Error(`unknown task ${t}`);
    await TASKS[t]();
  }
})().catch((err) => { console.error(err); process.exit(1); });

module.exports = { parseCourseAtAGlance, parseCed, toStrands, slugify };
