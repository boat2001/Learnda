// Collects Pearson Edexcel International GCSE and International AS/A Level
// (IAL) specifications, offered by Ghanaian schools beside or instead of
// Cambridge.
//
//   node curriculum/international/collect-pearson.cjs [igcse|ial ...]
//
// Reads each qualification page, downloads its specification PDF to
// backend/k12-sources/INTERNATIONAL/pearson and extracts topic and sub-topic
// headings only. Specification text is © Pearson Education Limited: the
// learning statements, guidance and examples are not copied.
//
// Output: curriculum/international/pearson/<programme>/<subject>.json
const cheerio = require('cheerio');
const { fetchCached, fetchText, pdfToText, clean, writeJson, today } = require('./lib/sources.cjs');

const SITE = 'https://qualifications.pearson.com';
const Q = `${SITE}/en/qualifications`;

// [page path under /en/qualifications, our subject slug, qualification code, specification URL if the page hides it]
const IGCSE = [
  ['edexcel-international-gcses/international-gcse-mathematics-a-2016', 'mathematics_a', '4MA1'],
  ['edexcel-international-gcses/international-gcse-mathematics-b-2016', 'mathematics_b', '4MB1'],
  ['edexcel-international-gcses/international-gcse-further-pure-mathematics-2017', 'further_pure_mathematics', '4PM1'],
  ['edexcel-international-gcses/international-gcse-english-language-a-2016', 'english_language_a', '4EA1'],
  ['edexcel-international-gcses/international-gcse-english-language-b-2016', 'english_language_b', '4EB1'],
  ['edexcel-international-gcses/international-gcse-english-literature-2016', 'english_literature', '4ET1'],
  ['edexcel-international-gcses/international-gcse-biology-2017', 'biology', '4BI1'],
  ['edexcel-international-gcses/international-gcse-chemistry-2017', 'chemistry', '4CH1'],
  ['edexcel-international-gcses/international-gcse-physics-2017', 'physics', '4PH1'],
  ['edexcel-international-gcses/international-gcse-science-double-award-2017', 'science_double_award', '4SD0'],
  ['edexcel-international-gcses/international-gcse-science-single-award-2017', 'science_single_award', '4SS0'],
  ['edexcel-international-gcses/international-gcse-human-biology-2017', 'human_biology', '4HB1'],
  ['edexcel-international-gcses/international-gcse-computer-science-2017', 'computer_science', '4CP0'],
  ['edexcel-international-gcses/international-gcse-information-and-communication-technology-2017', 'ict', '4IT1'],
  ['edexcel-international-gcses/international-gcse-accounting-2017', 'accounting', '4AC1'],
  ['edexcel-international-gcses/business-2017', 'business', '4BS1'],
  ['edexcel-international-gcses/international-gcse-economics-2017', 'economics', '4EC1'],
  ['edexcel-international-gcses/international-gcse-commerce-2017', 'commerce', '4CM1'],
  ['edexcel-international-gcses/international-gcse-geography-2017', 'geography', '4GE1'],
  ['edexcel-international-gcses/international-gcse-history-2017', 'history', '4HI1'],
  ['edexcel-international-gcses/international-gcse-global-citizenship-2017', 'global_citizenship', '4GC1'],
  ['edexcel-international-gcses/international-gcse-religious-studies-2017', 'religious_studies', '4RS1'],
  ['edexcel-international-gcses/international-gcse-islamic-studies-2017', 'islamic_studies', '4IS1'],
  ['edexcel-international-gcses/international-gcse-french-2017', 'french', '4FR1'],
  ['edexcel-international-gcses/international-gcse-spanish-2017', 'spanish', '4SP1'],
];
// Redeveloped specifications announced for first teaching from 2027.
const UPCOMING = { business: 'edexcel-international-gcses/business-2027' };

const IAL = [
  ['edexcel-international-advanced-levels/mathematics-2018', 'mathematics', 'XMA01/YMA01'],
  ['edexcel-international-advanced-levels/biology-2018', 'biology', 'XBI11/YBI11'],
  ['edexcel-international-advanced-levels/chemistry-2018', 'chemistry', 'XCH11/YCH11'],
  ['edexcel-international-advanced-levels/physics-2018', 'physics', 'XPH11/YPH11'],
  ['edexcel-international-advanced-levels/economics-2018', 'economics', 'XEC11/YEC11'],
  ['edexcel-international-advanced-levels/business-2018', 'business', 'XBS11/YBS11'],
  ['edexcel-international-advanced-levels/accounting-2015', 'accounting', 'XAC11/YAC11'],
  ['edexcel-international-advanced-levels/information-technology-2018', 'information_technology', 'XIT11/YIT11'],
  ['edexcel-international-advanced-levels/english-language-2015', 'english_language', 'XEN01/YEN01'],
  ['edexcel-international-advanced-levels/english-literature-2015', 'english_literature', 'XET01/YET01'],
  ['edexcel-international-advanced-levels/psychology-2015', 'psychology', 'XPS01/YPS01'],
  ['edexcel-international-advanced-levels/geography-2016', 'geography', 'XGE01/YGE01'],
  // The page loads its specification link with JavaScript.
  ['edexcel-international-advanced-levels/history-2015', 'history', 'XHI01/YHI01', `${SITE}/content/dam/pdf/International%20Advanced%20Level/history/2015/specification-and-sample-assessments/IAL-History-Specification.pdf`],
  ['edexcel-international-advanced-levels/french-2016', 'french', 'XFR01/YFR01'],
  ['edexcel-international-advanced-levels/spanish-2016', 'spanish', 'XSP01/YSP01'],
  ['edexcel-international-advanced-levels/german-2016', 'german', 'XGN01/YGN01'],
  ['edexcel-international-advanced-levels/arabic-2016', 'arabic', 'XAA01/YAA01'],
];

const RUNNING = /Pearson Edexcel International|Specification\s*[–-]\s*Issue|© Pearson Education|^\s*\d+\s*$/;
const firstCell = (line, gap = 3) => clean(line.trim().split(new RegExp(`\\s{${gap},}`))[0]);

/** The specification PDF linked from a qualification page. */
function findSpecLink(html) {
  const links = [...html.matchAll(/href="([^"]+\.pdf)"/gi)].map((m) => m[1]);
  const score = (h) => (/spec/i.test(h) ? 2 : 0) + (/specification/i.test(h) ? 1 : 0)
    - (/sam|sample|guide|getting|summary|changes|scheme|appendi|transition|mapping|grid/i.test(h.split('/').pop()) ? 3 : 0);
  const best = links.filter((h) => score(h) > 0).sort((a, b) => score(b) - score(a))[0];
  return best ? encodeURI(decodeURI(best.startsWith('http') ? best : `${SITE}${best}`)) : null;
}

function contentLines(text) {
  return text.split(/\r?\n/).map((l) => (RUNNING.test(l) ? '' : l));
}

// Layout A (Biology, Chemistry, Physics…): "3 Reproduction and inheritance",
// then "The following sub-topics are covered in this section." and "(a) …".
function layoutA(lines) {
  const topics = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/following (sub-)?topics are covered/i.test(lines[i])) continue;
    let h = i - 1;
    while (h > 0 && !lines[h].trim()) h -= 1;
    const m = lines[h].match(/^\s{0,6}(?:Topic\s+)?(\d{1,2})[:\s]\s*([A-Z].*)$/);
    if (!m) continue;
    const topic = { number: m[1], name: firstCell(m[2]), sub_topics: [] };
    for (let j = i + 1; j < Math.min(i + 40, lines.length); j += 1) {
      const s = lines[j].match(/^\s{0,8}\(([a-z])\)\s+(.+)$/);
      if (s) topic.sub_topics.push({ code: `${m[1]}${s[1]}`, name: firstCell(s[2]) });
      else if (lines[j].trim() && topic.sub_topics.length) break;
    }
    if (!topics.some((t) => t.number === topic.number)) topics.push(topic);
  }
  return topics;
}

// Layout B (Economics, Business…): "1.1 – The market system" topics with
// "1.1.1 The economic / problem" sub-topics in a narrow first column.
function layoutB(lines) {
  const topics = [];
  const subs = new Map();
  const plain = new Map(); // "1.1 Hardware": a heading without a dash
  for (let i = 0; i < lines.length; i += 1) {
    const p = lines[i].match(/^\s{0,6}(\d{1,2}\.\d{1,2})\s+([A-Z].{2,80})$/);
    if (p && !plain.has(p[1])) {
      const name = firstCell(p[2]);
      if (!/^(Unit (description|content)|Assessment|Specification|Using this|Introduction)/i.test(name) && !/continued$/i.test(name)) plain.set(p[1], name);
    }
    const t = lines[i].match(/^\s{0,6}(?:Topic\s+)?(\d{1,2}\.\d{1,2})\s*[–:-]\s*([A-Z].+)$/);
    if (t && !topics.some((x) => x.number === t[1])) {
      topics.push({ number: t[1], name: firstCell(t[2]), sub_topics: [] });
      continue;
    }
    const s = lines[i].match(/^\s{0,6}(\d{1,2}\.\d{1,2}\.\d{1,2})\s+(.+)$/);
    if (!s || subs.has(s[1])) continue;
    let name = firstCell(s[2], 2);
    // The title wraps in its column: following lines indented under it.
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j += 1) {
      const m = lines[j].match(/^(\s{4,14})(\S.*)$/);
      if (!m || /^\d/.test(m[2])) break;
      const part = firstCell(m[2], 2);
      if (!part || /^[a-z]\)|^•/.test(part) || part.length > 30) break;
      name = `${name} ${part}`;
    }
    // Learning statements ("Understand…", "Be able to…") are not headings:
    // they are the specification's own text, which we do not copy.
    if (STATEMENT.test(name)) continue;
    subs.set(s[1], { code: s[1], name: name.replace(/[,:]$/, '') });
  }
  for (const sub of subs.values()) {
    const parent = sub.code.split('.').slice(0, 2).join('.');
    let topic = topics.find((t) => t.number === parent);
    if (!topic) { topic = { number: parent, name: plain.get(parent) || `Topic ${parent}`, sub_topics: [] }; topics.push(topic); }
    topic.sub_topics.push(sub);
  }
  return topics.filter((t) => t.sub_topics.length).sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
}

const STATEMENT = /^(Understand|Know|Be able|Be aware|Describe|Explain|Identify|Use|Recognise|Demonstrate|Apply|Calculate|Analyse|Evaluate|Students)\b/;
const NOT_A_HEADING = /^(Unit (description|content)|Assessment|Description|Subject content|Specification|Using this|Introduction|Students should|Qualification)/i;

// Layout E (Computer Science, ICT, Geography, IAL Physics): two-level
// headings "1.1 Algorithms" in the first column, grouped under topic 1. The
// topic's name is the nearest "1 Data" / "Unit 1: …" / "Topic 1 – …" line
// above its first sub-topic.
const JUNK_HEADING = /CORE PRACTI|not required|Tier only|^Content( description)?$|^Paper \d|^Preparation|^Conduct|^Advice|^Overview/i;
const DANGLING_END = /\b(and|of|the|in|for|to|with|on|by|a|an|are|is|has|have|its|their)$|[,:–-]$/i;

function layoutE(lines) {
  const subs = new Map();
  const heads = [];
  lines.forEach((line, i) => {
    const t = line.match(/^\s{0,6}(?:Unit\s+|Topic\s+)?(\d{1,2})\s*[:–-]?\s+([A-Z][^•]{2,70}?)(?:\s{2,}.*)?$/);
    if (t && !NOT_A_HEADING.test(t[2]) && !STATEMENT.test(t[2]) && !/^(About|Administration|Assessment|Appendi|Pearson|OECD)/i.test(t[2])) {
      heads.push({ number: t[1], name: clean(t[2]).replace(/\s+\d+$/, ''), line: i });
    }
    const m = line.match(/^\s{0,6}(\d{1,2})\.(\d{1,2})\s+([A-Z][^•]{2,60}?)(?:\s{2,}.*)?$/);
    if (!m) return;
    const code = `${m[1]}.${m[2]}`;
    let name = clean(m[3]).replace(/\s+[a-z]\)$/, '');
    if (subs.has(code) || NOT_A_HEADING.test(name) || STATEMENT.test(name) || JUNK_HEADING.test(name) || /^[A-C]\s+[a-z]/.test(name) || /continued$/i.test(name)) return;
    // Titles wrap inside their column: "1.2 Decomposition and" / "abstraction".
    for (let j = i + 1; j < Math.min(i + 3, lines.length) && DANGLING_END.test(name); j += 1) {
      const next = lines[j].match(/^\s{0,16}([a-z][^\s].{0,40}?)(?:\s{2,}.*)?$/);
      if (!next) break;
      name = `${name} ${clean(next[1])}`;
    }
    subs.set(code, { code, name, line: i });
  });
  const topics = [];
  const list = [...subs.values()].sort((a, b) => a.line - b.line);
  for (const sub of list) {
    const num = sub.code.split('.')[0];
    let topic = topics.find((t) => t.number === num);
    if (!topic) {
      const prev = topics[topics.length - 1];
      const head = heads.filter((h) => h.number === num && h.line < sub.line && (!prev || h.line > prev.firstLine)).pop();
      topic = { number: num, name: head?.name || `Topic ${num}`, firstLine: sub.line, sub_topics: [] };
      topics.push(topic);
    }
    topic.sub_topics.push({ code: sub.code, name: sub.name });
  }
  topics.forEach((t) => { delete t.firstLine; });
  const size = topics.reduce((n, t) => n + t.sub_topics.length, 0);
  return topics.length >= 3 && size >= 8 ? topics.sort((a, b) => a.number - b.number) : [];
}

// Layout C (IAL units): "Unit 1: Mechanics and Materials" headings, then
// "Topic 1: Working as a physicist" or numbered topics under each unit.
function layoutC(lines) {
  const units = [];
  let unit = null;
  for (const line of lines) {
    const u = line.match(/^\s{0,6}Unit\s+([A-Z]{0,2}\d{1,2})\s*[:–-]\s*([A-Z].{3,90})$/);
    if (u) {
      const name = firstCell(u[2]).replace(/\s+\d+$/, '');
      unit = units.find((x) => x.number === `U${u[1]}`);
      if (!unit) { unit = { number: `U${u[1]}`, name: `Unit ${u[1]}: ${name}`, sub_topics: [] }; units.push(unit); }
      continue;
    }
    if (!unit) continue;
    // "Topic 1 – Molecules, Transport and Health" (sciences) or "3. Trigonometry" (maths units).
    const t = line.match(/^\s{0,6}(?:Topic|Option)\s+(\d{1,2}[A-Z]?)\s*[:–-]?\s*([A-Z].{3,90})$/)
      || line.match(/^\s{0,4}(\d{1,2})\.\s+([A-Z][^.]{2,70}?)(?:\s{2,}.*)?$/);
    if (t) {
      const name = firstCell(t[2]).replace(/\s+\d+$/, '');
      if (/^(Examination|Notation and formulae|Prerequisites|Unit description|Assessment)/i.test(name) || /continued$/i.test(name)) continue;
      if (!unit.sub_topics.some((s) => s.code === `${unit.number}.${t[1]}`)) unit.sub_topics.push({ code: `${unit.number}.${t[1]}`, name });
    }
  }
  return units.filter((x) => x.sub_topics.length);
}

// Layout D (Mathematics A, Business, History…): the content overview right
// after the "2 <Subject> content" heading: "1: Numbers and the number system
// 11", "1 – Business activity…", or option lists under each paper.
function layoutD(lines) {
  const topics = [];
  const starts = lines.map((l, i) => (/^\s{0,4}2\s+.*\bcontent\s*$/i.test(l) && !/\.{4}/.test(l) ? i : -1)).filter((i) => i >= 0);
  const glance = lines.findIndex((l) => /^\s*Qualification at a glance\s*$/i.test(l));
  const from = [...(glance >= 0 ? [glance] : []), ...starts];
  let group = null;
  for (const start of from) {
    let misses = 0;
    for (let i = start + 1; i < lines.length && misses < 25; i += 1) {
      const line = lines[i];
      if (!line.trim()) continue;
      const paper = line.match(/^\s{0,6}(Paper|Component)\s+(\d+)\s*[:–-]\s*([A-Z].{3,80}?)(?:\s{2,}.*)?$/);
      if (paper) { group = `${paper[1]} ${paper[2]}: ${clean(paper[3])}`; misses = 0; continue; }
      const m = line.match(/^\s{0,6}([A-Z]?\d{1,2})\s*[:–.-]?\s+([A-Z][^•]{3,100}?)\.?(?:\s{2,}\d+)?\s*$/);
      if (m && !/continued/i.test(m[2])) {
        const name = clean(m[2]).replace(/\s+\d+$/, '');
        const key = group && /^[A-Z]\d/.test(m[1]) ? m[1] : m[1];
        if (!topics.some((t) => t.number === key)) topics.push({ number: key, name, sub_topics: [], ...(group ? { group } : {}) });
        misses = 0;
      } else misses += 1;
    }
    if (topics.length >= 3) break;
  }
  return topics;
}

function extractComponents(text) {
  const seen = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s{0,6}((?:Paper|Unit|Component)\s+\d+[A-Z]?)\s*[:–-]?\s+([A-Z][A-Za-z ,&'()/-]{2,70}?)\s*(?:\s{2,}.*|\s\d+)?$/);
    if (m && !seen.has(m[1])) seen.set(m[1], clean(m[2]));
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

function extractTopics(text) {
  const lines = contentLines(text);
  const candidates = [
    ['subject_topic', layoutA(lines)],
    ['specification_sub_topic', layoutB(lines)],
    ['unit_topic', layoutC(lines)],
    ['section_heading', layoutE(lines)],
  ].map(([unit, topics]) => {
    const size = topics.reduce((n, t) => n + t.sub_topics.length, 0);
    const unnamed = topics.filter((t) => /^Topic /.test(t.name)).length;
    return { unit, topics, size, score: size - 2 * unnamed };
  });
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (best.size && best.score > 0) return best;
  const overview = layoutD(lines);
  if (overview.length >= 3) return { unit: 'content_overview', topics: overview, size: 0 };
  return { unit: 'assessment_component', topics: [], size: 0 };
}

async function collect(programme, list, qualification) {
  const rows = [];
  for (const [pagePath, subjectSlug, code, fixedSpec] of list) {
    const pageUrl = `${Q}/${pagePath}.html`;
    try {
      const html = await fetchText('pearson', pageUrl);
      const $ = cheerio.load(html);
      const specUrl = fixedSpec || findSpecLink(html);
      if (!specUrl) { rows.push({ subjectSlug, status: 'no specification link' }); continue; }
      const text = pdfToText(await fetchCached('pearson', specUrl, { ext: '.pdf' }));
      const issue = clean(text.match(/Issue\s+\d+\s*[–-]\s*[A-Z][a-z]+\s+\d{4}/)?.[0] || '');
      const { unit, topics, size } = extractTopics(text);
      const components = extractComponents(text);
      const anomalies = [];
      if (!topics.length) anomalies.push('no topic structure found: skills-based specification, see components');
      if (unit === 'content_overview') anomalies.push('topics from the content overview only: sub-topics not extracted');
      topics.filter((t) => /^Topic /.test(t.name)).forEach((t) => anomalies.push(`topic ${t.number}: no heading found`));
      // Column-wrapped titles we could not join: flag for the reviewer.
      for (const t of topics) {
        for (const x of [t, ...t.sub_topics]) {
          const label = x.name;
          if (DANGLING_END.test(label) || /^\S+$/.test(label) && /^(The|A|An)$/.test(label)) anomalies.push(`possibly truncated: ${x.code || x.number} "${label}"`);
        }
      }
      const upcoming = UPCOMING[subjectSlug] && programme === 'igcse' ? `${Q}/${UPCOMING[subjectSlug]}.html` : null;
      writeJson(`pearson/${programme}/${subjectSlug}.json`, {
        schema_version: 1,
        curriculum: 'pearson_edexcel',
        programme,
        subject_slug: subjectSlug,
        subject_name: clean($('h1').first().text()) || subjectSlug,
        qualification,
        qualification_code: code,
        source: {
          title: `Pearson Edexcel ${qualification} specification`,
          publisher: 'Pearson Education Limited',
          page_url: pageUrl,
          document_url: specUrl,
          issue: issue || null,
          licence: 'all_rights_reserved',
        },
        ...(upcoming ? { upcoming_specification: { page_url: upcoming, note: 'Redeveloped specification for first teaching from September 2027. Learners already on the course continue with this one.' } } : {}),
        extracted_on: today(),
        extraction_status: 'machine_extracted_unreviewed',
        topic_unit: unit,
        kept: 'Topic, sub-topic and component headings only. Specification statements are not copied.',
        counts: { topics: topics.length, sub_topics: size, components: components.length },
        anomalies,
        components,
        topics,
      });
      rows.push({ code, subjectSlug, unit, topics: topics.length, subTopics: size, components: components.length, issue });
    } catch (err) {
      rows.push({ subjectSlug, status: err.message.slice(0, 120) });
    }
  }
  return rows;
}

async function main() {
  const wanted = new Set(process.argv.slice(2));
  if (!wanted.size || wanted.has('igcse')) console.table(await collect('igcse', IGCSE, 'International GCSE (9–1)'));
  if (!wanted.size || wanted.has('ial')) console.table(await collect('ial', IAL, 'International Advanced Subsidiary / Advanced Level'));
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { extractTopics, findSpecLink };
