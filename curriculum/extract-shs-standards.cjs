// Extracts the 2023+ SHS curricula (NaCCA, published 2024–2025), which use a
// different scheme from KG–JHS:
//   <year>.<strand>.<sub-strand>.CS.<n>   content standard
//   <year>.<strand>.<sub-strand>.LO.<n>   learning outcome (pairs with CS.n)
//   <year>.<strand>.<sub-strand>.LI.<n>   learning indicator (restarts per CS)
// Each year also has its own "YEAR ONE/TWO/THREE" section; a code whose year
// disagrees with the section it sits in is reported as an anomaly.
//
//   node curriculum/extract-shs-standards.cjs [biology ...]
//
// Writes curriculum/standards/SHS/<subject>.json in the same shape as the
// KG–JHS extractor, so build-topic-map.cjs treats both alike.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { cleanStatement, titleCase, SOURCES_ROOT } = require('./extract-basic-standards.cjs');

const OUT_ROOT = path.join(__dirname, 'standards', 'SHS');
const YEARS = { ONE: 'SHS1', TWO: 'SHS2', THREE: 'SHS3', 1: 'SHS1', 2: 'SHS2', 3: 'SHS3' };

// Subject -> curriculum file (2025 editions on the NaCCA secondary page).
const CANONICAL = {
  english: 'SHS/english/curriculum/nacca-English-Language-Curriculum.pdf',
  mathematics: 'SHS/mathematics/curriculum/nacca-Mathematics-Curriculum.pdf',
  social_studies: 'SHS/social_studies/curriculum/nacca-Social-Studies-Curriculum.pdf',
  general_science: 'SHS/general_science/curriculum/nacca-GENERAL-SCIENCE-Curriculum.pdf',
  peh_core: 'SHS/peh_core/curriculum/nacca-PHYSICAL-EDUCATION-HEALTH-CORE-Curriculum.pdf',
  peh_elective: 'SHS/peh_elective/curriculum/nacca-PHYSICAL-EDUCATION-HEALTH-Elective-Curriculum.pdf',
  agriculture: 'SHS/agriculture/curriculum/nacca-Agriculture-Curriculum.pdf',
  agricultural_science: 'SHS/agricultural_science/curriculum/nacca-Agricultural-Science-Curriculum.pdf',
  additional_mathematics: 'SHS/additional_mathematics/curriculum/nacca-Additional-Mathematics-Curriculum.pdf',
  biology: 'SHS/biology/curriculum/nacca-Biology-Curriculum.pdf',
  chemistry: 'SHS/chemistry/curriculum/nacca-Chemistry-Curriculum.pdf',
  physics: 'SHS/physics/curriculum/nacca-Physics-Curriculum.pdf',
  computing: 'SHS/computing/curriculum/nacca-Computing-Curriculum.pdf',
  ict: 'SHS/ict/curriculum/nacca-ICT-Curriculum.pdf',
  robotics: 'SHS/robotics/curriculum/nacca-ROBOTICS-Curriculum.pdf',
  engineering: 'SHS/engineering/curriculum/nacca-Engineering-Curriculum.pdf',
  aviation_aerospace: 'SHS/aviation_aerospace/curriculum/nacca-Aviation-and-Aerospace-Engineering-Curriculum.pdf',
  biomedical_science: 'SHS/biomedical_science/curriculum/nacca-BIOMEDICAL-SCIENCE-Curriculum.pdf',
  manufacturing: 'SHS/manufacturing/curriculum/nacca-Manufacturing-Engineering-Curriculum.pdf',
  economics: 'SHS/economics/curriculum/nacca-Economics-Curriculum-Curriculum.pdf',
  geography: 'SHS/geography/curriculum/nacca-Geography-Curriculum.pdf',
  government: 'SHS/government/curriculum/nacca-Government-Curriculum.pdf',
  history: 'SHS/history/curriculum/nacca-History-Curriculum.pdf',
  rme: 'SHS/rme/curriculum/nacca-RELIGIOUS-AND-MORAL-EDUCATION-Curriculum.pdf',
  literature_in_english: 'SHS/literature_in_english/curriculum/nacca-Literature-in-English-Curriculum.pdf',
  ghanaian_languages: 'SHS/ghanaian_languages/curriculum/moe_shs-GHANAIAN-LANGUAGE-Curriculum.pdf',
  french: 'SHS/french/curriculum/nacca-French-Curriculum.pdf',
  arabic: 'SHS/arabic/curriculum/nacca-Arabic-Curriculum.pdf',
  business_management: 'SHS/business_management/curriculum/moe_shs-Business-Management-Curriculum.pdf',
  accounting: 'SHS/accounting/curriculum/moe_shs-Accounting-Curriculum.pdf',
  applied_technology: 'SHS/applied_technology/curriculum/nacca-Applied-Technology-Curriculum.pdf',
  design_communication_technology: 'SHS/design_communication_technology/curriculum/nacca-Design-Communication-Technology-Curriculum.pdf',
  art_design_foundation: 'SHS/art_design_foundation/curriculum/nacca-Art-and-Design-Foundation-Curriculum.pdf',
  art_design_studio: 'SHS/art_design_studio/curriculum/nacca-Art-and-Design-Studio-Curriculum.pdf',
  performing_arts: 'SHS/performing_arts/curriculum/nacca-Performing-Arts-Curriculum.pdf',
  // Specialism curricula; derive-shs-subjects.cjs merges them into one
  // Learnda subject with a variant tag per topic.
  home_economics__food_nutrition: 'SHS/home_economics/curriculum/moe_shs-Food-and-Nutrition-Curriculum.pdf',
  home_economics__clothing_textiles: 'SHS/home_economics/curriculum/moe_shs-Clothing-and-Textiles-Curriculum.pdf',
  home_economics__management_in_living: 'SHS/home_economics/curriculum/moe_shs-Management-In-Living-Curriculum.pdf',
  religious_studies__christian: 'SHS/religious_studies/curriculum/moe_shs-Christian-Religious-Studies-Curriculum.pdf',
  religious_studies__islamic: 'SHS/religious_studies/curriculum/moe_shs-Islamic-Religious-Studies-Curriculum.pdf',
};

// Dots are sometimes missing ("1.1.2.CS1", "2.1.1CS1"), and French prints
// "L1" for "LI".
const CODE = /\b([1-9])\s?\.\s?(\d{1,2})\s?\.\s?(\d{1,2})\s?\.?\s?(CS|LO|L[I1l]|AS)\s?\.?\s?(\d{1,2})\b/;
// Where a statement ends: the competencies/exemplar columns and table headers.
const STOP = /^(21st ?Century|GESI|SEL\b|National Core Values|Communication and Collaboration|Critical Thinking|Digital Literacy|Cultural Identity|Creativity and Innovation|Leadership|Personal Development|Learning Indicators|Content Standards?|Learning Outcomes?|Assessment|Subject\s|Strand\s|Sub-?Strand\s|YEAR\s|Level\s?[1-4]|Key Assessment|Teaching|Pedagogical|[A-Z][A-Za-z/ -]{3,40}:|•|\d+\s*\|\s*[A-Z]|[A-Z ]+\|\s*\d+$|\d+$)/;
// Assessment-column fragments interleaved with indicator lines.
const ASSESSMENT_LEVELS = /\s*\bLevel\s?[1-4]\s+(Recall|Skills? of( conceptual)?( understanding)?|Strategic( reasoning)?|Extended( critical thinking and reasoning)?)\b/g;
const SKIP = /^(Level\s?[1-4].*|conceptual|understanding|Strategic|reasoning|Extended|critical thinking and|reasoning and|Skills of|Recall)$/i;

// The pedagogy and competencies columns run into statements:
// "... rhyming patterns Group competition, Pro...", "... internal Global Citizenship: Learners acquire ...".
const PEDAGOGY = /\s+(Group (competition|work|presentation|discussion)|Talk for learning|Collaborative|Experiential|Project-?Based|Problem-?Based|Exploratory|Activity-?based|Reflective Learning|Inquiry-?based|Individual-?based|Whole[- ]class|Think-?pair|Brainstorm|Demonstration|Mixed[- ]ability|In (mixed|small|GESI)|●|Teacher guide|Managing Talk|Building on what others)\b.*$/i;
const COMPETENCY = /\s+(Communication\s*(&|and)\s*Collaboration|Critical Thinking|Creativity|Creative thinking|Global Citizenship|Leadership|Digital Literacy|Cultural Identity|Personal Development|Information Literacy)\b\s*[:/,].*$/i;
const LEARNERS_DO = /\s+(As )?(Learners|students)\s+(will|learn|improve|use|exhibit|acquire|work|develop|engage|should|are|can)\b.*$/i;

function cleanShs(lines) {
  return cleanStatement([lines.join(' ')
    .replace(/\s+21\s?st[\s-]*-?\s*Century\b.*$/i, '')
    .replace(PEDAGOGY, '').replace(COMPETENCY, '').replace(LEARNERS_DO, '')]);
}

// curriculum/standards/overrides/SHS-<subject>.json: { "statements": { code: text } },
// keyed by Learnda code (SHS2.3.3.2) or indicator code (SHS2.3.3.2.1).
function applyOverrides(classes, overrides, anomalies) {
  const all = Object.values(classes).flat().flatMap((s) => s.sub_strands.flatMap((ss) => ss.content_standards));
  for (const [code, value] of Object.entries(overrides.statements || {})) {
    const standard = all.find((s) => s.code === code);
    const indicator = all.flatMap((s) => s.indicators).find((i) => i.code === code);
    const target = indicator || standard;
    if (!target) { anomalies.push(`Override statement ${code} not applied`); continue; }
    if (typeof value === 'string') target.statement = value;
    else Object.assign(target, value);
    target.statement_source = 'manual_review';
  }
}

// A heading number with no name ("Sub-Strand 1.") leaves "." behind.
const named = (name) => (name && /\p{L}{3,}/u.test(name) ? name : null);

function pagesOf(pdfPath) {
  return execFileSync('pdftotext', ['-enc', 'UTF-8', pdfPath, '-'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString('utf8').split('\f');
}

function parse(pdfPath) {
  // Text with a long unbroken run of letters is column-interleaved beyond repair.
  const readable = (text, code) => {
    if (text && /\p{L}{26,}/u.test(text)) { anomalies.push(`${code} unreadable in source; left empty`); return null; }
    return text || null;
  };
  const pages = pagesOf(pdfPath);
  const classes = {};
  const names = { strand: new Map(), sub: new Map() };
  const anomalies = [];
  let year = null;
  let heading = { strandNo: null, strand: null, subNo: null, sub: null };
  let currentStandard = null; // LIs attach to the CS before them
  let open = null;
  let started = false; // first body "Learning Outcomes" table ends the front matter
  let previousBare = null; // unlabelled numbered heading awaiting its pair
  let labelWindow = 0; // lines left in which a mixed-case "1. Name" is a heading

  const close = () => {
    if (!open) return;
    const text = cleanShs(open.lines);
    if (text && (!open.target.statement || text.length > open.target.statement.length)) open.target.statement = text;
    open = null;
  };
  const standardFor = (classCode, s, ss, n) => {
    const strands = classes[classCode] || (classes[classCode] = new Map());
    if (!strands.has(s)) strands.set(s, { number: s, name: null, subs: new Map() });
    const strand = strands.get(s);
    if (!strand.subs.has(ss)) strand.subs.set(ss, { number: ss, name: null, standards: new Map() });
    const sub = strand.subs.get(ss);
    if (!sub.standards.has(n)) sub.standards.set(n, { n, statement: null, outcome: null, indicators: new Map(), pdf_pages: new Set() });
    return sub.standards.get(n);
  };

  pages.forEach((pageText, pageIndex) => {
    const pdfPage = pageIndex + 1;
    for (const raw of pageText.split('\n')) {
      const line = raw.trim();
      if (!line || /\.{5,}/.test(line)) continue;

      const yearMatch = line.match(/^YEAR\s+(ONE|TWO|THREE|[123])$/i);
      if (yearMatch) { close(); year = YEARS[yearMatch[1].toUpperCase()]; continue; }
      const strandMatch = line.match(/^Strand\s*(\d{1,2})\s*[.:]?\s*(.+)$/i);
      if (strandMatch && !/sub/i.test(line.slice(0, 4))) {
        close();
        heading = { strandNo: Number(strandMatch[1]), strand: titleCase(strandMatch[2].trim()), subNo: null, sub: null };
        continue;
      }
      const subMatch = line.match(/^Sub-?\s?Strand\s*(\d{1,2})\s*[.:]?\s*(.+)$/i);
      if (subMatch) {
        close();
        // "Strand" label, "1. COMPUTER ARCHITECTURE ...", then "Sub-Strand 1. ...".
        if (previousBare) heading = { strandNo: previousBare.number, strand: titleCase(previousBare.name) };
        previousBare = null;
        heading.subNo = Number(subMatch[1]);
        heading.sub = titleCase(subMatch[2].trim());
        continue;
      }
      // Some subjects print body headings without their labels: "2. READING"
      // then "1. READING COMPREHENSION" (strand, then sub-strand).
      // Mixed-case values are accepted only just after the "Strand"/"Sub-Strand"
      // labels (Social Studies); elsewhere numbered sentences are exemplars.
      if (/^(Subject|Strand|Sub-?\s?Strand)$/i.test(line)) { labelWindow = 6; continue; }
      if (labelWindow > 0) labelWindow -= 1;
      const bare = line.match(/^(\d{1,2})\.\s+([A-Z][A-Z0-9 ,'’&/()–-]{2,})$/)
        || (labelWindow > 0 && line.match(/^(\d{1,2})\.\s*([A-Z].{2,100})$/));
      if (bare) {
        if (previousBare) {
          heading = { strandNo: previousBare.number, strand: titleCase(previousBare.name), subNo: Number(bare[1]), sub: titleCase(bare[2].trim()) };
          previousBare = null;
        } else {
          previousBare = { number: Number(bare[1]), name: bare[2].trim() };
        }
        continue;
      }
      previousBare = null;

      // Several codes can share a line ("Learning Indicators ... 1.1.1.LI.1 Observe ...").
      const parts = line.split(/(?=\b[1-9]\s?\.\s?\d{1,2}\s?\.\s?\d{1,2}\s?\.?\s?(?:CS|LO|L[I1l]|AS)\s?\.?\s?\d{1,2}\b)/);
      for (const part of parts) {
        const code = part.match(CODE);
        if (code && part.indexOf(code[0]) === 0) {
          const [, y, s, ss, rawKind, n] = code;
          const kind = /^L[1l]$/.test(rawKind) ? 'LI' : rawKind;
          // The assessment column's code sits between an indicator code and its
          // text, so it must not close the indicator.
          if (kind === 'AS') {
            const after = part.slice(code[0].length).trim();
            if (open && after && !SKIP.test(after)) open.lines.push(after.replace(ASSESSMENT_LEVELS, ' '));
            continue;
          }
          close();
          if (kind === 'LO') started = true;
          if (!started) continue;
          const classCode = YEARS[y];
          if (year && classCode !== year) anomalies.push(`${code[0]} printed in the ${year} section`);
          const rest = part.slice(code[0].length);
          const key = `${classCode}.${s}.${ss}`;
          if (heading.strandNo === Number(s) && heading.strand && !names.strand.has(`${classCode}.${s}`)) names.strand.set(`${classCode}.${s}`, heading.strand);
          if (heading.strandNo === Number(s) && heading.subNo === Number(ss) && heading.sub && !names.sub.has(key)) names.sub.set(key, heading.sub);
          if (kind === 'LI' && (!currentStandard || currentStandard.key !== key)) {
            anomalies.push(`${code[0]} has no preceding content standard`);
            continue;
          }
          const standard = standardFor(classCode, Number(s), Number(ss), kind === 'LI' ? currentStandard.n : Number(n));
          standard.pdf_pages.add(pdfPage);
          if (kind === 'CS') {
            currentStandard = { key, n: Number(n) };
            open = { target: standard, field: 'statement', lines: [rest] };
          } else if (kind === 'LO') {
            const holder = { statement: null };
            open = { target: holder, lines: [rest] };
            standard.outcomeHolder = holder;
          } else {
            if (!standard.indicators.has(Number(n))) standard.indicators.set(Number(n), { n: Number(n), statement: null, pdf_pages: new Set() });
            const indicator = standard.indicators.get(Number(n));
            indicator.pdf_pages.add(pdfPage);
            open = { target: indicator, lines: [rest] };
          }
          continue;
        }
        if (!open) continue;
        const text = part.replace(ASSESSMENT_LEVELS, ' ').trim();
        if (!text || SKIP.test(text)) continue;
        if (STOP.test(text)) { close(); continue; }
        open.lines.push(text);
        if (open.lines.length > 6) close();
      }
    }
    close();
  });

  // Some subjects pair several learning outcomes with one content standard
  // (English 1.2.1: CS.1 with LO.1 and LO.2). An "LO-only" standard with no
  // CS text and no indicators is folded into the standard before it.
  for (const strands of Object.values(classes)) {
    for (const strand of strands.values()) {
      for (const sub of strand.subs.values()) {
        let previous = null;
        for (const [n, std] of [...sub.standards.entries()].sort(([a], [b]) => a - b)) {
          const outcomeOnly = !std.statement && !std.indicators.size && std.outcomeHolder;
          if (outcomeOnly && previous) {
            previous.extraOutcomes = [...(previous.extraOutcomes || []), std.outcomeHolder];
            sub.standards.delete(n);
            anomalies.push(`LO.${n} has no content standard of its own; listed under CS.${previous.n} (${strand.number}.${sub.number})`);
            continue;
          }
          previous = std;
        }
      }
    }
  }

  // Strand and sub-strand names repeat across years; borrow a name from
  // another year when this year's heading was not captured.
  const anyYear = (map, suffix) => [...map.entries()].find(([k]) => k.endsWith(suffix) && k.split('.').length === suffix.split('.').length + 1)?.[1] || null;
  for (const [classCode, strands] of Object.entries(classes)) {
    for (const strand of strands.values()) {
      if (!names.strand.has(`${classCode}.${strand.number}`)) {
        const borrowed = anyYear(names.strand, `.${strand.number}`);
        if (borrowed) names.strand.set(`${classCode}.${strand.number}`, borrowed);
      }
      for (const sub of strand.subs.values()) {
        const key = `${classCode}.${strand.number}.${sub.number}`;
        if (!names.sub.has(key)) {
          const borrowed = anyYear(names.sub, `.${strand.number}.${sub.number}`);
          if (borrowed) names.sub.set(key, borrowed);
        }
      }
    }
  }

  const result = {};
  for (const [classCode, strands] of Object.entries(classes)) {
    result[classCode] = [...strands.values()].sort((a, b) => a.number - b.number).map((strand) => ({
      number: strand.number,
      name: named(names.strand.get(`${classCode}.${strand.number}`)),
      sub_strands: [...strand.subs.values()].sort((a, b) => a.number - b.number).map((sub) => ({
        number: sub.number,
        name: named(names.sub.get(`${classCode}.${strand.number}.${sub.number}`)),
        content_standards: [...sub.standards.values()].sort((a, b) => a.n - b.n).map((std) => {
          const base = `${classCode.slice(-1)}.${strand.number}.${sub.number}`;
          return {
            code: `${classCode}.${strand.number}.${sub.number}.${std.n}`,
            official_code: `${base}.CS.${std.n}`,
            statement: std.statement,
            learning_outcome: readable(std.outcomeHolder && std.outcomeHolder.statement, `${base}.LO.${std.n}`),
            ...(std.extraOutcomes ? { additional_learning_outcomes: std.extraOutcomes.map((h) => h.statement).filter(Boolean) } : {}),
            pdf_pages: [...std.pdf_pages].sort((a, b) => a - b),
            indicators: [...std.indicators.values()].sort((a, b) => a.n - b.n).map((ind) => ({
              code: `${classCode}.${strand.number}.${sub.number}.${std.n}.${ind.n}`,
              official_code: `${base}.LI.${ind.n}`,
              statement: ind.statement,
              pdf_pages: [...ind.pdf_pages].sort((a, b) => a - b),
            })),
          };
        }),
      })),
    }));
  }
  return { classes: result, anomalies };
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(SOURCES_ROOT, 'manifest.json'), 'utf8'));
  const wanted = process.argv.slice(2);
  for (const subject of wanted.length ? wanted : Object.keys(CANONICAL)) {
    const file = CANONICAL[subject];
    if (!file) throw new Error(`No canonical source for SHS:${subject}`);
    const item = manifest.items.find((entry) => entry.local_path === file);
    if (!item) throw new Error(`Not downloaded: ${file}`);
    const { classes, anomalies } = parse(path.join(SOURCES_ROOT, file));
    const overridePath = path.join(__dirname, 'standards', 'overrides', `SHS-${subject}.json`);
    const overrides = fs.existsSync(overridePath) ? JSON.parse(fs.readFileSync(overridePath, 'utf8')) : null;
    if (overrides) applyOverrides(classes, overrides, anomalies);
    const counts = Object.fromEntries(Object.entries(classes).map(([classCode, strands]) => {
      const stds = strands.flatMap((s) => s.sub_strands.flatMap((ss) => ss.content_standards));
      const inds = stds.flatMap((s) => s.indicators);
      return [classCode, {
        content_standards: stds.length,
        indicators: inds.length,
        missing_statements: stds.filter((s) => !s.statement).length + inds.filter((i) => !i.statement).length,
        missing_outcomes: stds.filter((s) => !s.learning_outcome).length,
        unnamed_sub_strands: strands.flatMap((s) => s.sub_strands).filter((ss) => !ss.name).length,
      }];
    }));
    const output = {
      schema_version: 1,
      level_group: 'SHS',
      subject_slug: subject,
      source: { title: item.title, publisher: item.publisher, edition: 'SHS curriculum (2023 reform), 2025 publication', url: item.source_url, licence: item.licence },
      topic_unit: 'content_standard',
      extracted_on: new Date().toISOString().slice(0, 10),
      extraction_status: overrides ? 'machine_extracted_partly_reviewed' : 'machine_extracted_unreviewed',
      counts,
      anomalies,
      classes,
    };
    fs.mkdirSync(OUT_ROOT, { recursive: true });
    fs.writeFileSync(path.join(OUT_ROOT, `${subject}.json`), `${JSON.stringify(output, null, 2)}\n`);
    console.log(`SHS:${subject}`, JSON.stringify(counts), anomalies.length ? `${anomalies.length} anomalies` : '');
  }
}

main();
