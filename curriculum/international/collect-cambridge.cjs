// Collects the Cambridge International (CAIE) pathway used by Ghanaian
// Cambridge schools: Early Years → Primary → Lower Secondary → IGCSE →
// International AS & A Level.
//
//   node curriculum/international/collect-cambridge.cjs [igcse|a_level|primary|lower_secondary|early_years ...]
//
// IGCSE and AS/A Level: reads each subject's public page, picks the syllabus
// that covers the exam year our current learners sit (TARGET_EXAM_YEAR), and
// extracts its topic and sub-topic headings. Learning objectives, notes and
// examples are NOT copied: the syllabi are © Cambridge University Press &
// Assessment. The PDFs stay in backend/k12-sources/INTERNATIONAL/cambridge.
//
// Early Years, Primary and Lower Secondary: Cambridge publishes the curriculum
// frameworks only to registered schools (School Support Hub). We keep what the
// public subject pages say (subject code, strands) and, for core subjects,
// sub-strands authored from the framework structure, flagged for review
// against a partner school's copy of the framework.
//
// Output: curriculum/international/cambridge/<programme>/<subject>.json
const cheerio = require('cheerio');
const { fetchCached, fetchText, pdfToText, clean, writeJson, today } = require('./lib/sources.cjs');

const SITE = 'https://www.cambridgeinternational.org';
const PQ = `${SITE}/programmes-and-qualifications`;
// The 2026/27 academic year: IGCSE and A Level candidates sit in May/June or
// Oct/Nov 2027. Learners starting a two-year course now sit in 2028.
const TARGET_EXAM_YEAR = 2027;

// Subjects offered (or plausibly offered) by Ghanaian Cambridge schools. The
// list is broad on purpose: a school picks its own options. [page slug, our subject slug]
const IGCSE = [
  ['cambridge-igcse-mathematics-0580', 'mathematics'],
  ['cambridge-igcse-international-mathematics-0607', 'international_mathematics'],
  ['cambridge-igcse-mathematics-additional-0606', 'additional_mathematics'],
  ['cambridge-igcse-statistics-0479', 'statistics'],
  ['cambridge-igcse-english-first-language-0500', 'english_first_language'],
  ['cambridge-igcse-english-second-language-oral-endorsement-0510', 'english_second_language'],
  ['english-literature-0475', 'english_literature'],
  ['cambridge-igcse-biology-0610', 'biology'],
  ['cambridge-igcse-chemistry-0620', 'chemistry'],
  ['cambridge-igcse-physics-0625', 'physics'],
  ['cambridge-igcse-science-combined-0653', 'combined_science'],
  ['cambridge-igcse-sciences-co-ordinated-double-0654', 'coordinated_sciences'],
  ['cambridge-igcse-physical-science-0652', 'physical_science'],
  ['cambridge-igcse-environmental-management-0680', 'environmental_management'],
  ['cambridge-igcse-agriculture-0600', 'agriculture'],
  ['cambridge-igcse-computer-science-0478', 'computer_science'],
  ['cambridge-igcse-computer-science-0265', 'computer_science'],
  ['cambridge-igcse-information-and-communication-technology-0417', 'ict'],
  ['cambridge-igcse-accounting-0452', 'accounting'],
  ['cambridge-igcse-business-studies-0450', 'business'],
  ['cambridge-igcse-business-0264', 'business'],
  ['cambridge-igcse-economics-0455', 'economics'],
  ['cambridge-igcse-enterprise-0454', 'enterprise'],
  ['cambridge-igcse-commerce-0715', 'commerce'],
  ['cambridge-igcse-travel-and-tourism-0471', 'travel_tourism'],
  ['cambridge-igcse-geography-0460', 'geography'],
  ['cambridge-igcse-history-0470', 'history'],
  ['cambridge-igcse-global-perspectives-0457', 'global_perspectives'],
  ['cambridge-igcse-sociology-0495', 'sociology'],
  ['cambridge-igcse-psychology-0266', 'psychology'],
  ['cambridge-igcse-religious-studies-0490', 'religious_studies'],
  ['cambridge-igcse-islamiyat-0493', 'islamiyat'],
  ['cambridge-igcse-french-foreign-language-0520', 'french'],
  ['cambridge-igcse-french-first-language-0501', 'french_first_language'],
  ['cambridge-igcse-spanish-foreign-language-0530', 'spanish'],
  ['cambridge-igcse-german-foreign-language-0525', 'german'],
  ['cambridge-igcse-chinese-mandarin-foreign-language-0547', 'mandarin'],
  ['cambridge-igcse-arabic-foreign-language-0544', 'arabic'],
  ['cambridge-igcse-arabic-first-language-0508', 'arabic_first_language'],
  ['cambridge-igcse-art-and-design-0400', 'art_design'],
  ['cambridge-igcse-design-and-technology-0445', 'design_technology'],
  ['cambridge-igcse-drama-0411', 'drama'],
  ['cambridge-igcse-music-0410', 'music'],
  ['cambridge-igcse-physical-education-0413', 'physical_education'],
  ['cambridge-igcse-food-and-nutrition-0648', 'food_nutrition'],
];

const A_LEVEL = [
  ['cambridge-international-as-and-a-level-mathematics-9709', 'mathematics'],
  ['cambridge-international-as-and-a-level-mathematics-further-9231', 'further_mathematics'],
  ['cambridge-international-as-and-a-level-biology-9700', 'biology'],
  ['cambridge-international-as-and-a-level-chemistry-9701', 'chemistry'],
  ['cambridge-international-as-and-a-level-physics-9702', 'physics'],
  ['cambridge-international-as-and-a-level-computer-science-9618', 'computer_science'],
  ['cambridge-international-as-and-a-level-information-technology-9626', 'information_technology'],
  ['cambridge-international-as-and-a-level-economics-9708', 'economics'],
  ['cambridge-international-as-and-a-level-business-9609', 'business'],
  ['cambridge-international-as-and-a-level-accounting-9706', 'accounting'],
  ['cambridge-international-as-and-a-level-english-language-9093', 'english_language'],
  ['cambridge-international-as-and-a-level-english-literature-9695', 'english_literature'],
  ['cambridge-international-as-and-a-level-english-language-and-literature-as-level-only-8695', 'english_language_literature'],
  ['cambridge-international-as-and-a-level-general-paper-as-level-only-8021', 'general_paper'],
  ['cambridge-international-as-and-a-level-geography-9696', 'geography'],
  ['cambridge-international-as-and-a-level-history-9489', 'history'],
  ['cambridge-international-as-and-a-level-global-perspectives-and-research-9239', 'global_perspectives_research'],
  ['cambridge-international-as-and-a-level-psychology-9990', 'psychology'],
  ['cambridge-international-as-and-a-level-sociology-9699', 'sociology'],
  ['cambridge-international-as-and-a-level-law-9084', 'law'],
  ['cambridge-international-as-level-government-politics-8293', 'government_politics'],
  ['cambridge-international-as-and-a-level-thinking-skills-9694', 'thinking_skills'],
  ['cambridge-international-as-and-a-level-environmental-management-8291', 'environmental_management'],
  ['cambridge-international-as-and-a-level-marine-science-9693', 'marine_science'],
  ['cambridge-international-as-and-a-level-travel-and-tourism-9395', 'travel_tourism'],
  ['cambridge-international-as-and-a-level-media-studies-9607', 'media_studies'],
  ['cambridge-international-as-and-a-level-biblical-studies-9484', 'biblical_studies'],
  ['cambridge-international-as-and-a-level-islamic-studies-9488', 'islamic_studies'],
  ['cambridge-international-as-and-a-level-french-language-literature-9898', 'french'],
  ['cambridge-international-as-level-french-language-8028', 'french_language_as'],
  ['cambridge-international-as-and-a-level-spanish-language-and-literature-9844', 'spanish'],
  ['cambridge-international-as-and-a-level-german-9897', 'german'],
  ['cambridge-international-as-and-a-level-arabic-9680', 'arabic'],
  ['cambridge-international-as-and-a-level-art-and-design-9479', 'art_design'],
  ['cambridge-international-as-and-a-level-design-and-technology-9705', 'design_technology'],
  ['cambridge-international-as-and-a-level-digital-media-design-9481', 'digital_media_design'],
  ['cambridge-international-as-and-a-level-drama-9482', 'drama'],
  ['cambridge-international-as-and-a-level-music-9483', 'music'],
  ['cambridge-international-as-level-sport-and-physical-education-8386', 'sport_physical_education'],
];

// ── Syllabus selection ───────────────────────────────────────────────────────

function listSyllabi(html) {
  const found = new Map();
  for (const m of html.matchAll(/\/Images\/(\d+)-(\d{4})(?:-(\d{4}))?-syllabus(?:-[a-z0-9-]+)?\.pdf/gi)) {
    if (/update|changes|amend/i.test(m[0])) continue;
    const from = Number(m[2]);
    const to = Number(m[3] || m[2]);
    found.set(m[0], { url: `${SITE}${m[0]}`, from, to });
  }
  return [...found.values()].sort((a, b) => a.from - b.from);
}

/** The syllabus for TARGET_EXAM_YEAR; else the earliest one still to come. */
function pickSyllabus(syllabi) {
  return syllabi.find((s) => s.from <= TARGET_EXAM_YEAR && TARGET_EXAM_YEAR <= s.to)
    || syllabi.find((s) => s.from > TARGET_EXAM_YEAR)
    || null;
}

// ── Syllabus text → topics ───────────────────────────────────────────────────

const OBJECTIVE_VERB = /^(State|Describe|Explain|Define|Identify|Calculate|Recall|Use|Know|Understand|Show|Draw|Interpret|Recognise|Recognize|Investigate|Outline|Discuss|Compare|Evaluate|Analyse|Analyze|Name|List|Determine|Sketch|Find|Solve|Apply|Construct|Distinguish|Demonstrate|Select|Plot|Convert|Write|Read|Give|Classify|Represent|Form|Estimate|Measure|Predict|Suggest|Plan|Carry|Record|Present|Prepare|Assess|Consider|Examine|Justify|Summarise|Illustrate|Appreciate|Interpret|Manipulate|Perform|Obtain|Deduce|Derive|Prove|Express|Be able|Candidates|Learners|Students|Including|Example|Note|This|The candidate)\b/;
const RUNNING_HEAD = /Back to contents page|syllabus for \d{4}|www\.cambridgeinternational\.org/i;
const DANGLING = /\b(and|of|the|in|for|to|with|on|by|a|an|its|their)$|[,:–-]$/i;

const firstCell = (line) => clean(line.trim().split(/\s{3,}/)[0]);

function sectionBounds(lines) {
  const start = lines.findIndex((l) => /^\s*\d+\s+Subject content\s*$/i.test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start
    && /^\s*\d+\s+(Details of the assessment|What else you need to know|Assessment|Appendix|Additional information|Practical)/i.test(l)
    && !/\.{4}/.test(l));
  if (end < 0) end = lines.length;
  return { start, end };
}

function overviewTopicNames(lines, contentStart) {
  const names = {};
  const from = lines.findIndex((l) => /^\s*\d+\s+Syllabus overview\s*$/i.test(l));
  if (from < 0) return names;
  for (let i = from + 1; i < contentStart; i += 1) {
    const m = lines[i].match(/^\s{0,4}(\d{1,2})\s+([A-Z].*)$/);
    if (!m) continue;
    const name = firstCell(m[2]);
    if (name.length > 3 && name.length < 90 && !OBJECTIVE_VERB.test(name) && !names[m[1]]) names[m[1]] = name;
  }
  return names;
}

function joinWrapped(lines, i, title) {
  let t = title;
  for (let j = i + 1; j < Math.min(i + 3, lines.length) && DANGLING.test(t); j += 1) {
    const next = firstCell(lines[j]);
    if (!next || next.length > 60 || /^(\d|•|Topic|Notes|Core|Supplement|Candidates)/.test(next)) break;
    t = `${t} ${next}`;
  }
  return t;
}

function extractTopics(text) {
  const anomalies = [];
  const lines = text.split(/\r?\n/).map((l) => (RUNNING_HEAD.test(l) ? '' : l));
  const bounds = sectionBounds(lines);
  if (!bounds) return { topics: [], groups: [], anomalies: ['no "Subject content" section found'] };
  const overview = overviewTopicNames(lines, bounds.start);

  // Sub-topics: "1.1 Title" (or "C1.1"/"E1.1" for Core/Extended tiers).
  const subs = new Map();
  const topicCandidates = [];
  for (let i = bounds.start + 1; i < bounds.end; i += 1) {
    const line = lines[i];
    let m = line.match(/^\s{0,6}([CE])?(\d{1,2})\.(\d{1,2})\s+(\S.*)$/);
    if (m) {
      const title = joinWrapped(lines, i, firstCell(m[4]));
      if (!/^[A-Z(]/.test(title) || title.length < 3 || title.length > 110 || /continued/i.test(title)) continue;
      const code = `${m[2]}.${m[3]}`;
      const tier = m[1] === 'C' ? 'core' : m[1] === 'E' ? 'extended' : null;
      const name = title.replace(/\.$/, '');
      if (!subs.has(code)) subs.set(code, { code, name, line: i, tiers: new Set() });
      // Core columns print "Extended content only" where only the Extended tier has the sub-topic.
      else if (/content only$/i.test(subs.get(code).name) && !/content only$/i.test(name)) subs.get(code).name = name;
      if (tier && !/content only$/i.test(name)) subs.get(code).tiers.add(tier);
      continue;
    }
    // Left-aligned ("1 Number   Notes…"), or a heading centred on its own line.
    m = line.match(/^\s{0,6}(Topic\s+)?([CE])?(\d{1,2})\s+(?![\d.])(\S.*)$/)
      || line.match(/^\s{7,70}(Topic\s+)?()(\d{1,2})\s+(?![\d.])(\S(?:(?!\s{3}).)*)$/);
    if (m) {
      const title = joinWrapped(lines, i, firstCell(m[4]));
      if (/^[A-Z]/.test(title) && title.length >= 3 && title.length <= 100 && !/continued/i.test(title)
        && !OBJECTIVE_VERB.test(title) && !/[.;]$/.test(title)) {
        topicCandidates.push({ number: m[3], name: title, line: i, prefixed: !!m[1] });
      }
    }
  }

  const subList = [...subs.values()].sort((a, b) => {
    const [a1, a2] = a.code.split('.').map(Number);
    const [b1, b2] = b.code.split('.').map(Number);
    return a1 - b1 || a2 - b2;
  });

  if (subList.length) {
    const topicNumbers = [...new Set(subList.map((s) => s.code.split('.')[0]))];
    const topics = topicNumbers.map((num) => {
      const mine = subList.filter((s) => s.code.split('.')[0] === num);
      const firstLine = Math.min(...mine.map((s) => s.line));
      // The nearest heading with this number above its first sub-topic.
      const above = topicCandidates.filter((c) => c.number === num && c.line < firstLine);
      const heading = above.filter((c) => c.prefixed).pop() || above.pop();
      const name = heading?.name || overview[num] || null;
      if (!name) anomalies.push(`topic ${num}: no heading found`);
      for (let k = 1; k <= Math.max(...mine.map((s) => Number(s.code.split('.')[1]))); k += 1) {
        if (!mine.some((s) => s.code === `${num}.${k}`)) anomalies.push(`sub-topic ${num}.${k} not found`);
      }
      return {
        number: num,
        name: name || `Topic ${num}`,
        line: firstLine,
        sub_topics: mine.map((s) => ({
          code: s.code,
          name: s.name,
          ...(s.tiers.size ? { tiers: [...s.tiers].sort() } : {}),
        })),
      };
    });
    // Topics printed without numbered sub-topics (e.g. Computer Science 7–10)
    // fill gaps in the topic numbering, or continue it past the last one.
    const lastNumber = Math.max(...topics.map((t) => Number(t.number)));
    for (let n = 1; n <= lastNumber + 10; n += 1) {
      if (topics.some((t) => Number(t.number) === n)) continue;
      const prev = topics.filter((t) => Number(t.number) < n).sort((a, b) => b.number - a.number)[0];
      const next = topics.filter((t) => Number(t.number) > n).sort((a, b) => a.number - b.number)[0];
      const heading = topicCandidates.find((c) => Number(c.number) === n
        && (!prev || c.line > prev.line) && (!next || c.line < next.line)
        && lines.slice(c.line + 1, c.line + 4).some((l) => /should be able to|Notes and guidance|Learners|Candidates/i.test(l)));
      if (!heading) { if (n < lastNumber) anomalies.push(`topic ${n}: not found`); continue; }
      topics.push({ number: String(n), name: heading.name, line: heading.line, sub_topics: [] });
      anomalies.push(`topic ${n}: no numbered sub-topics`);
    }
    topics.sort((a, b) => a.number - b.number);
    topics.forEach((t) => { delete t.line; });
    return { topics, groups: [], anomalies };
  }

  // Numbered topics without numbered sub-topics (Statistics, PE): take the
  // headings 1, 2, 3 … in order.
  const sequential = [];
  for (const c of topicCandidates) {
    const want = sequential.length + 1;
    if (Number(c.number) === want && (!sequential.length || c.line > sequential[sequential.length - 1].line)) sequential.push(c);
  }
  const hasOptions = lines.slice(bounds.start, bounds.end).some((l) => /^\s{0,4}(Core content|Depth stud(y|ies)|Option [A-Z0-9]+)\b/.test(l));
  if (sequential.length >= 3 && !hasOptions) {
    anomalies.push('topics have no numbered sub-topics');
    return { topics: sequential.map((c) => ({ number: c.number, name: c.name, sub_topics: [] })), groups: [], anomalies };
  }

  // Modern foreign languages: topic areas A–E, each with example sub-topics.
  const areas = [];
  for (let i = bounds.start + 1; i < bounds.end; i += 1) {
    const m = lines[i].match(/^\s{0,4}([A-E])\s{1,4}([A-Z][^•]{2,40}?)\s{2,}•\s*(.+)$/);
    if (m && !/continued/i.test(m[2])) {
      areas.push({ number: m[1], name: clean(m[2]), sub_topics: [] });
    }
    const area = areas[areas.length - 1];
    if (!area) continue;
    const bullet = (m ? `• ${m[3]}` : lines[i]).match(/•\s*([^•]+)$/);
    if (bullet) {
      const name = clean(bullet[1]).replace(/\s*\(e\.g\..*$/, '').replace(/[.,;]$/, '');
      if (name.length > 2 && name.length < 80) area.sub_topics.push({ code: `${area.number}.${area.sub_topics.length + 1}`, name });
    }
  }
  if (areas.length >= 3) {
    const skills = [];
    for (let i = bounds.start + 1; i < bounds.end; i += 1) {
      const s = firstCell(lines[i]);
      if (/^(Listening|Reading|Speaking|Writing)$/.test(s) && !skills.includes(s)) skills.push(s);
    }
    return { topics: areas, groups: skills.length ? [{ name: 'Skills', items: skills.map((s, k) => ({ number: String(k + 1), name: s })) }] : [], anomalies, topicUnit: 'topic_area' };
  }

  // No numbered sub-topics: a skills- or option-based syllabus (languages,
  // literature, history, art). Keep its option/component headings and the
  // numbered key questions under them.
  const groups = [];
  let current = null;
  for (let i = bounds.start + 1; i < bounds.end; i += 1) {
    const cell = firstCell(lines[i]);
    if (/^(Core content|Depth stud(y|ies)|Option [A-Z0-9]+|Section [A-Z0-9]+|Component \d+|Paper \d+|Topic \d+|Unit \d+|Theme \d+|Part \d+)\b/.test(cell)
      && cell.length < 120 && !/continued/i.test(cell)) {
      current = groups.find((g) => g.name === cell);
      if (!current) { current = { name: cell, items: [] }; groups.push(current); }
      continue;
    }
    const m = lines[i].match(/^\s{0,6}(\d{1,2})\s+([A-Z].*)$/);
    if (current && m) {
      const q = joinWrapped(lines, i, firstCell(m[2]));
      if (q.length > 3 && !current.items.some((it) => it.number === m[1])) current.items.push({ number: m[1], name: q });
    }
  }
  if (!groups.length) anomalies.push('no topic structure: skills-based syllabus, see components');
  return { topics: [], groups, anomalies };
}

/** Assessment components ("Paper 1 Reading", "Component 2 Coursework"). */
function extractComponents(text) {
  const seen = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s{0,8}((?:Paper|Component)\s+\d+[A-Z]?)\s*(?:[–—:-]\s*)?([A-Z][A-Za-z ,&'()/–-]{2,70}?)\s*(?:\.{3,}\s*\d+|\s{2,}.*)?$/);
    if (!m) continue;
    const name = clean(m[2]).replace(/\s+\d.*$/, '').replace(/[\s–-]+$/, '');
    if (/^(Paper|Component|and|or)\b/i.test(name)) continue;
    if (!seen.has(m[1]) && name.length > 2 && !OBJECTIVE_VERB.test(name)) seen.set(m[1], name);
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

// Hand corrections where the PDF layout defeats the parser. Keyed
// "<programme>/<subject>_<code>"; each records why.
const OVERRIDES = require('./cambridge/overrides.json');
function applyOverrides(key, out) {
  const o = OVERRIDES[key];
  if (!o) return;
  for (const [num, name] of Object.entries(o.topic_names || {})) {
    const t = out.topics.find((x) => x.number === num);
    if (t) t.name = name;
    out.anomalies = out.anomalies.filter((a) => !a.startsWith(`topic ${num}:`));
  }
  for (const [code, name] of Object.entries(o.sub_topic_names || {})) {
    const st = out.topics.flatMap((t) => t.sub_topics).find((x) => x.code === code);
    if (st) st.name = name;
  }
  out.overrides_applied = { reviewed_on: o.reviewed_on, why: o.why };
}

// ── IGCSE / AS & A Level ─────────────────────────────────────────────────────

async function collectQualification(programme, list, label) {
  const summary = [];
  for (const [pageSlug, subjectSlug] of list) {
    const pageUrl = `${PQ}/${pageSlug}/`;
    const code = pageSlug.match(/(\d{4})$/)?.[1];
    let html;
    try { html = await fetchText('cambridge', pageUrl); } catch (err) {
      summary.push({ code, subjectSlug, status: `page failed: ${err.message}` });
      continue;
    }
    const $ = cheerio.load(html);
    const title = clean($('h1').first().text()) || pageSlug;
    const syllabi = listSyllabi(html);
    const chosen = pickSyllabus(syllabi);
    if (!chosen) {
      summary.push({ code, subjectSlug, status: `no syllabus for ${TARGET_EXAM_YEAR} or later (${syllabi.map((s) => `${s.from}-${s.to}`).join(', ') || 'none listed'})` });
      continue;
    }
    const pdf = await fetchCached('cambridge', chosen.url, { ext: '.pdf' });
    const text = pdfToText(pdf);
    const { topics, groups, anomalies, topicUnit } = extractTopics(text);
    const components = extractComponents(text);
    const subTopicCount = topics.reduce((n, t) => n + t.sub_topics.length, 0);
    const out = {
      schema_version: 1,
      curriculum: 'cambridge',
      programme,
      subject_slug: subjectSlug,
      subject_name: title.replace(/\s*\(\d{4}\)\s*$/, '').replace(/^Cambridge (IGCSE|International AS (&|and) A Level|International AS Level)\s*(™)?\s*/i, '').trim(),
      syllabus_code: code,
      qualification: label,
      source: {
        title: `${title} syllabus`,
        publisher: 'Cambridge University Press & Assessment (Cambridge International Education)',
        page_url: pageUrl,
        document_url: chosen.url,
        exam_years: chosen.from === chosen.to ? [chosen.from] : [chosen.from, chosen.to],
        licence: 'all_rights_reserved',
      },
      other_syllabi: syllabi.filter((s) => s !== chosen).map((s) => ({ exam_years: [s.from, s.to], document_url: s.url })),
      extracted_on: today(),
      extraction_status: 'machine_extracted_unreviewed',
      topic_unit: topicUnit || (topics.length ? 'syllabus_sub_topic' : groups.length ? 'option_key_question' : 'assessment_component'),
      kept: 'Topic, sub-topic and component headings only. Learning objectives, notes and examples are not copied.',
      counts: { topics: topics.length, sub_topics: subTopicCount, groups: groups.length, components: components.length },
      anomalies,
      components,
      topics,
      ...(groups.length ? { groups } : {}),
    };
    applyOverrides(`${programme}/${subjectSlug}_${code}`, out);
    writeJson(`cambridge/${programme}/${subjectSlug}${list.filter(([, s]) => s === subjectSlug).length > 1 ? `_${code}` : ''}.json`, out);
    summary.push({ code, subjectSlug, years: `${chosen.from}-${chosen.to}`, topics: topics.length, subTopics: subTopicCount, groups: groups.length, components: components.length, anomalies: anomalies.length });
  }
  return summary;
}

// ── Early Years, Primary, Lower Secondary (public pages + authored) ──────────

const FRAMEWORK_NOTE = 'Cambridge publishes this curriculum framework only to registered schools (School Support Hub). Strands come from the public subject page; sub-strands are authored from the framework structure and must be checked against a partner school\'s copy before content is written.';

// Sub-strands of the current (2020-onwards) frameworks for the core subjects.
// Stage-specific learning objectives are coded <stage><strand letters>.<nn>,
// e.g. 4Nc.01 (Stage 4, Number: counting and sequences, objective 1).
const AUTHORED = {
  mathematics: {
    primary: [
      ['Thinking and Working Mathematically', ['Specialising and generalising', 'Conjecturing and convincing', 'Characterising and classifying', 'Critiquing and improving']],
      ['Number', ['Counting and sequences', 'Integers and powers', 'Money', 'Place value, ordering and rounding', 'Fractions, decimals, percentages, ratio and proportion']],
      ['Geometry and Measure', ['Time', 'Geometrical reasoning, shapes and measurements', 'Position and transformation']],
      ['Statistics and Probability', ['Statistics', 'Probability']],
    ],
    lower_secondary: [
      ['Thinking and Working Mathematically', ['Specialising and generalising', 'Conjecturing and convincing', 'Characterising and classifying', 'Critiquing and improving']],
      ['Number', ['Integers, powers and roots', 'Place value, ordering and rounding', 'Fractions, decimals, percentages, ratio and proportion']],
      ['Algebra', ['Expressions, equations and formulae', 'Sequences, functions and graphs']],
      ['Geometry and Measure', ['Geometrical reasoning, shapes and measurements', 'Position and transformation']],
      ['Statistics and Probability', ['Statistics', 'Probability']],
    ],
  },
  science: {
    both: [
      ['Thinking and Working Scientifically', ['Models and representations', 'Scientific enquiry: purpose and planning', 'Carrying out scientific enquiry', 'Scientific enquiry: analysis, evaluation and conclusions']],
      ['Science in Context', ['How science develops and is used in everyday life and around the world']],
      ['Biology', ['Structure and function', 'Life processes', 'Ecosystems']],
      ['Chemistry', ['Materials and their structure', 'Properties of materials', 'Changes to materials']],
      ['Physics', ['Forces and energy', 'Light and sound', 'Electricity and magnetism']],
      ['Earth and Space', ['Planet Earth', 'Earth in space', 'Cycles on Earth']],
    ],
  },
  english: {
    primary: [
      ['Reading', ['Word structure (phonics, spelling and morphology)', 'Grammar and punctuation', 'Fiction and poetry', 'Non-fiction']],
      ['Writing', ['Word structure (phonics, spelling and morphology)', 'Grammar and punctuation', 'Text structure', 'Creating texts', 'Presentation and reviewing']],
      ['Speaking and Listening', ['Speaking', 'Group work and discussion', 'Listening and responding', 'Presentation and performance']],
    ],
    lower_secondary: [
      ['Reading', ['Vocabulary and language', 'Grammar and punctuation', 'Structure', 'Interpretation', 'Appreciation and reflection']],
      ['Writing', ['Vocabulary and language', 'Grammar and punctuation', 'Structure', 'Creating texts', 'Presentation and reviewing']],
      ['Speaking and Listening', ['Making yourself understood', 'Showing understanding', 'Group work and discussion', 'Performance', 'Reflection and evaluation']],
    ],
  },
  english_as_a_second_language: {
    both: [
      ['Reading', ['Reading for main points and detail', 'Reading for opinion and implied meaning', 'Range of texts']],
      ['Writing', ['Planning and organising', 'Accuracy and range of language', 'Range of text types']],
      ['Use of English', ['Grammatical forms', 'Vocabulary']],
      ['Listening', ['Listening for main points and detail', 'Listening for opinion and implied meaning']],
      ['Speaking', ['Communication', 'Fluency and accuracy']],
    ],
  },
  computing: {
    both: [
      ['Computational Thinking', ['Abstraction and decomposition', 'Algorithms', 'Patterns and generalisation']],
      ['Programming', ['Program design and development', 'Programming constructs', 'Testing and debugging']],
      ['Managing Data', ['Collecting and storing data', 'Analysing and presenting data']],
      ['Networks and Digital Communication', ['Networks', 'Digital communication and the internet']],
      ['Computer Systems', ['Hardware and software', 'Computers in the world', 'Data representation']],
    ],
  },
};
// Strands that the public subject pages name in prose rather than a list
// (checked 2026-12-09).
const PROSE_STRANDS = {
  english: ['Reading', 'Writing', 'Speaking and Listening'],
  humanities: ['People', 'Past', 'Places'],
  global_perspectives: ['Research', 'Analysis', 'Evaluation', 'Reflection', 'Collaboration', 'Communication'],
};

const authoredFor = (subject, stage) => (AUTHORED[subject] && (AUTHORED[subject][stage] || AUTHORED[subject].both)) || null;

const STAGE_PAGES = {
  primary: { path: 'cambridge-primary/curriculum', stages: ['Stage 1', 'Stage 2', 'Stage 3', 'Stage 4', 'Stage 5', 'Stage 6'], ages: '5–11' },
  lower_secondary: { path: 'cambridge-lower-secondary/curriculum', stages: ['Stage 7', 'Stage 8', 'Stage 9'], ages: '11–14' },
};

function pageMainText($) {
  $('script,style,nav,header,footer').remove();
  const main = $('main').length ? $('main') : $('body');
  const out = [];
  main.find('h1,h2,h3,h4,p,li').each((_, el) => {
    const t = clean($(el).text());
    if (t && !out.includes(t)) out.push(t);
  });
  return out;
}

/** The bullet list that follows "Learners will develop skills in:"-style text. */
function publicStrands($) {
  const strands = [];
  $('main p, main div').each((_, el) => {
    if (strands.length) return;
    const t = clean($(el).text());
    if (/(strands|areas|learners will (develop|learn)|skills in|focus(es)? on)\s*[^.]*:$/i.test(t) && t.length < 400) {
      const list = $(el).nextAll('ul,ol').first();
      // Keep the strand name, not the sentence describing it.
      list.find('li').each((__, li) => strands.push(clean($(li).text()).split(/\s[–-]\s|\s(?:supports|helps|encourages|shows|develops)\s/)[0].replace(/[.;]$/, '')));
    }
  });
  return strands;
}

async function collectFramework(programme) {
  const conf = STAGE_PAGES[programme];
  const indexHtml = await fetchText('cambridge', `${PQ}/${conf.path}/`);
  const links = [...new Set([...indexHtml.matchAll(new RegExp(`/programmes-and-qualifications/${conf.path}/([a-z0-9-]+)"`, 'g'))].map((m) => m[1]))]
    .filter((s) => s !== 'index.aspx');
  const summary = [];
  for (const slug of links) {
    const url = `${PQ}/${conf.path}/${slug}/`;
    const $ = cheerio.load(await fetchText('cambridge', url));
    const title = clean($('h1').first().text());
    const code = title.match(/\((\d{4})\)/)?.[1] || null;
    const name = title.replace(/\s*\(\d{4}\)\s*$/, '').replace(/^Cambridge (Primary|Lower Secondary)\s*/i, '').trim();
    const subjectSlug = name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const strandsPublic = publicStrands($).length ? publicStrands($) : (PROSE_STRANDS[subjectSlug] || []);
    const authored = authoredFor(subjectSlug, programme);
    writeJson(`cambridge/${programme}/${subjectSlug}.json`, {
      schema_version: 1,
      curriculum: 'cambridge',
      programme,
      subject_slug: subjectSlug,
      subject_name: name,
      curriculum_code: code,
      stages: conf.stages,
      ages: conf.ages,
      source: {
        title: `${title} curriculum framework`,
        publisher: 'Cambridge University Press & Assessment (Cambridge International Education)',
        page_url: url,
        document_url: null,
        licence: 'all_rights_reserved',
        access: 'framework restricted to registered Cambridge schools',
      },
      extracted_on: today(),
      extraction_status: authored ? 'public_page_plus_authored_unverified' : strandsPublic.length ? 'public_page_only' : 'subject_listed_only',
      note: FRAMEWORK_NOTE,
      strands_public: strandsPublic,
      strands: (authored || strandsPublic.map((s) => [s, []])).map(([strand, subStrands]) => ({
        name: strand,
        sub_strands: subStrands,
        applies_to: 'all stages',
      })),
    });
    summary.push({ code, subjectSlug, publicStrands: strandsPublic.length, authored: !!authored });
  }
  return summary;
}

async function collectEarlyYears() {
  const url = `${PQ}/cambridge-early-years/curriculum/`;
  const $ = cheerio.load(await fetchText('cambridge', url));
  const text = pageMainText($).join('\n');
  // The six curriculum areas and four development areas the public page names.
  const AREAS = [
    ['communication_literacy', 'Communication and literacy'],
    ['creative_expression', 'Creative expression'],
    ['mathematics', 'Mathematics'],
    ['physical_development', 'Physical development'],
    ['personal_social_emotional', 'Personal, social and emotional development'],
    ['understanding_the_world', 'Understanding the world'],
  ];
  const missing = AREAS.filter(([, name]) => name !== 'Physical development' && !text.includes(name)).map(([, n]) => n);
  writeJson('cambridge/early_years/curriculum.json', {
    schema_version: 1,
    curriculum: 'cambridge',
    programme: 'early_years',
    stages: ['Early Years 1', 'Early Years 2', 'Early Years 3'],
    ages: '3–6',
    source: { title: 'Cambridge Early Years curriculum', publisher: 'Cambridge University Press & Assessment', page_url: url, licence: 'all_rights_reserved', access: 'curriculum framework restricted to registered Cambridge schools' },
    extracted_on: today(),
    extraction_status: 'public_page_only',
    note: 'Areas as named on the public page (the physical area is described there without its heading). Sub-areas and milestones are in the framework, which only registered centres receive: check with a partner school before writing content.',
    development_areas: ['Physical development', 'Cognitive development', 'Language and communication development', 'Social and emotional development'],
    learning_areas: AREAS.map(([slug, name]) => ({ slug, name })),
    anomalies: missing.map((n) => `area not found on page: ${n}`),
  });
  return [{ programme: 'early_years', areas: AREAS.length, missing: missing.length }];
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const wanted = new Set(process.argv.slice(2));
  const want = (p) => !wanted.size || wanted.has(p);
  const report = {};
  if (want('early_years')) report.early_years = await collectEarlyYears();
  if (want('primary')) report.primary = await collectFramework('primary');
  if (want('lower_secondary')) report.lower_secondary = await collectFramework('lower_secondary');
  if (want('igcse')) report.igcse = await collectQualification('igcse', IGCSE, 'Cambridge IGCSE');
  if (want('a_level')) report.a_level = await collectQualification('a_level', A_LEVEL, 'Cambridge International AS & A Level');
  for (const [programme, rows] of Object.entries(report)) {
    console.log(`\n== ${programme}`);
    console.table(rows);
  }
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { extractTopics, extractComponents, listSyllabi, pickSyllabus };
