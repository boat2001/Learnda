// Extracts strands, sub-strands, content standards and indicators from the
// official NaCCA standards-based curricula (KG–JHS), which share one code
// scheme: <class>.<strand>.<sub-strand>.<standard>[.<indicator>], written as
// B7.1.1.1.1, B.7.1.1.1, B7/JHS1.1.1.1.1 or JHS 1.1.1.1.1 depending on the edition.
//
//   node curriculum/extract-basic-standards.cjs [JHS:mathematics ...]
//
// Reads the private reference PDFs in backend/k12-sources (see
// backend/src/scripts/collect_k12_sources.js) and writes
// curriculum/standards/<GROUP>/<subject>.json. Only codes, headings and the
// standard/indicator statements are kept; exemplars are not copied.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SOURCES_ROOT = path.resolve(__dirname, '../backend/k12-sources');
const OUT_ROOT = path.join(__dirname, 'standards');

// The edition each subject is aligned to. Where several uploads exist, the
// newest revision of the current curriculum wins.
const CANONICAL = {
  'JHS:english': { file: 'JHS/english/curriculum/nacca-English-Language.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  'JHS:mathematics': { file: 'JHS/mathematics/curriculum/nacca-MATHEMATICS.pdf', edition: 'CCP, September 2020' },
  'JHS:science': { file: 'JHS/science/curriculum/nacca-Science-Curriculum.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  'JHS:arabic': { file: 'JHS/arabic/curriculum/nacca-ARABIC.pdf', edition: 'CCP, September 2020' },
  'JHS:career_technology': { file: 'JHS/career_technology/curriculum/nacca-Career-Technology.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  'JHS:computing': { file: 'JHS/computing/curriculum/nacca-COMPUTING.pdf', edition: 'CCP, September 2020' },
  'JHS:creative_arts_design': { file: 'JHS/creative_arts_design/curriculum/nacca-Creative-Arts-and-Designs.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  'JHS:french': { file: 'JHS/french/curriculum/nacca-FRENCH-LANGUAGE.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)', headingCase: 'sentence' },
  'JHS:ghanaian_language': { file: 'JHS/ghanaian_language/curriculum/nacca-GHANAIAN-LANGUAGE.pdf', edition: 'CCP, September 2020' },
  'JHS:physical_health_education': { file: 'JHS/physical_health_education/curriculum/nacca-Physical-and-Hedalth-Education.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  'JHS:rme': { file: 'JHS/rme/curriculum/nacca-Religious-and-Moral-Education.pdf', edition: 'CCP, September 2020 (B7/JHS1 codes)' },
  // KG: one integrated thematic curriculum (September 2019). Each theme
  // (strand) is its own Learnda learning unit; see strandSubjects.
  'KINDERGARTEN:themes': { edition: 'Standards-based integrated thematic curriculum, September 2019', topicUnit: 'sub_strand', learningAreaTags: true, files: [
    { file: 'KINDERGARTEN/_general/curriculum/nacca-KG-Curriculum.pdf', classes: ['KG1', 'KG2'] }],
  strandSubjects: { 1: 'all_about_me', 2: 'my_family', 3: 'values_beliefs', 4: 'my_local_community', 5: 'my_nation_ghana', 6: 'all_around_us', 7: 'my_global_community' },
  // "Strands per Term" table (curriculum p. xxiv): themes 1–2 in Term 1, 3–5 in Term 2, 6–7 in Term 3.
  strandTerms: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3 } },
  // Primary: standards-based curriculum, September 2019. Computing and French
  // start at B4 officially; their B1–B3 topics stay as authored blocks.
  'PRIMARY:english': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/english/curriculum/nacca-ENGLISH-LOWER-PRIMARY-B1-B3.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/english/curriculum/nacca-ENGLISH-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:mathematics': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/mathematics/curriculum/nacca-MATHS-LOWER-PRIMARY-B1-B3.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/mathematics/curriculum/nacca-MATHS-UPPER-PRIMARY-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:science': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/science/curriculum/nacca-SCIENCE-LOWER-PRIMARY-B1-B3.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/science/curriculum/nacca-SCIENCE-UPPER-PRIMARY-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:ghanaian_language': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/ghanaian_language/curriculum/nacca-GHANAIAN-LANGUAGE-B1-B3.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/ghanaian_language/curriculum/nacca-GHANAIAN-LANGUAGE-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:owop': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/owop/curriculum/nacca-OUR-WORLD-AND-OUR-PEOPLE-B1-B3-1.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/owop/curriculum/nacca-OUR-WORLD-AND-OUR-PEOPLE-B4-B6-1.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:creative_arts': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/creative_arts/curriculum/nacca-CREATIVE-ARTS-B1-B3.pdf', classes: ['B1', 'B2', 'B3'] },
    { file: 'PRIMARY/creative_arts/curriculum/nacca-CREATIVE-ARTS-B4-B6-.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:history': { edition: 'Standards-based, September 2019', files: [
    { file: 'PRIMARY/history/curriculum/nacca-HISTORY-B1-B6.pdf', classes: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'] }] },
  'PRIMARY:rme': { edition: 'Standards-based, September 2019 (Ministry copy, complete B6)', files: [
    { file: 'PRIMARY/rme/curriculum/moe_basic-RELIGIOUS-AND-MORAL-EDUCATION-B1-B6.pdf', classes: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'] }] },
  // PRIMARY:pe is left out: its codes number each skill as a sub-strand
  // (B1.1.3.1.3, B1.1.4.1.4), so the document has no usable standard structure.
  'PRIMARY:computing': { edition: 'Standards-based, September 2019 (B4–B6)', files: [
    { file: 'PRIMARY/computing/curriculum/nacca-COMPUTING-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'PRIMARY:french': { edition: 'Standards-based, September 2019 (B4–B6)', headingCase: 'sentence', topicUnit: 'sub_strand', files: [
    { file: 'PRIMARY/french/curriculum/nacca-FRENCH-B4-B6.pdf', classes: ['B4', 'B5', 'B6'] }] },
  'JHS:social_studies': { file: 'JHS/social_studies/curriculum/moe_jhs-Social-Studies_CCP_JHS-1-3_Revised-1.pdf', edition: 'CCP, revised January 2024' },
};

const CLASS_FROM_BASIC = { 7: 'JHS1', 8: 'JHS2', 9: 'JHS3' };

// Any spacing/dot variant of a code -> "B7.1.1.1", "B7/JHS 1.1.1.1", "JHS 1.1.1.1".
// The class part may be followed by a dot or just a space ("B7/JHS1 1.1.1.1").
const CODE_TOKEN = /\b((?:B\s*\.?\s*[1-9]\s*\/\s*)?(?:JHS\s*[1-3]|B\s*\.?\s*[1-9]|KG?\s*[12]))(?:\s*\.\s*|\s+)(\d{1,2}(?:\s*\.\s*\d{1,2}){2,3})(?!\s*\.\s*\d)(?=[\s.:,\-–)]|$|\p{L})/giu;
const CODE_START = /\s+(?=(?:B[1-9]\/)?(?:JHS [1-3]|B[1-9]|KG?[12])\.\d{1,2}\.\d{1,2}\.\d{1,2}(?!\d))/g;
const CODE = /^(?:B([1-9])\/)?(?:JHS ([1-3])|B([1-9])|KG?([12]))\.(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?\.?:?\s*(.*)$/i;
// Lines that end a statement: exemplars, competency columns, table headers.
const STOP = /^(E\.?\s?g\.?|Example|i{1,3}\.|iv\.|v\.|\(?[a-h]\)|CONTENT STANDARDS?|INDICATORS|LEARNING INDICATORS|CORE COMPETENC|SUBJECT SPECIFIC|(CC|CP|CI|CG|PL|DL)\s?\d|STRAND|SUB-?STRAND|BASIC\s?\d|JHS\s?\d\s*$|•|�|\d+\s*$)/i;
// Competency labels printed between the wrapped lines of a statement are skipped.
const COMPETENCY_WORDS = '(Critical Thinking|Problem[- ]Solving|Communication|Collaboration|Cultural Identity|Global Citizenship|Creativity|Innovation|Personal Development|Leadership|Digital Literacy)';
const SKIP = new RegExp(`^((and )?${COMPETENCY_WORDS}( and)?( ${COMPETENCY_WORDS})?( \\((CP|CC|CI|CG|PL|DL)\\))?[,.]?\\s*)+$`, 'i');
// Heading styles across editions:
//   "STRAND 1: NUMBER Sub-strand 1: Number and Numeration Systems"
//   "STRAND: B7.1 LISTENING", "SUB-STRAND: B7.3.3 INTEGRATED GRAMMAR"
//   "SUB-STRAND 1.1.: DESIGN IN NATURE", "STRAND: 1.Design SUB-STRAND: 1.1 Design in ..."
const CLASS_PREFIX = '(?:(?:B\\s?[1-9]|JHS\\s?[1-3]|KG?\\s?[12])\\s?\\.\\s?)?';
const STRAND_PART = new RegExp(`^STRAND\\s*:?\\s*${CLASS_PREFIX}(\\d{1,2})\\s*\\.?\\s*:?\\s*(.*?)\\s*(?=SUB-?\\s?STRAND|$)`, 'i');
const SUB_PART = new RegExp(`SUB-?\\s?STRAND\\s*:?\\s*${CLASS_PREFIX}(?:(\\d{1,2})\\s?\\.\\s?)?(\\d{1,2})\\s*\\.?\\s*:?\\s*(.*)$`, 'i');

function parseHeading(line) {
  const strand = line.match(STRAND_PART);
  const sub = line.match(SUB_PART);
  if (!strand && !(sub && /^SUB-?\s?STRAND/i.test(line))) return null;
  return {
    strandNo: strand ? Number(strand[1]) : (sub && sub[1] ? Number(sub[1]) : null),
    strand: strand ? headingName(strand[2]) : null,
    subNo: sub ? Number(sub[2]) : null,
    sub: sub ? headingName(sub[3]) : null,
  };
}

function normaliseCodes(line) {
  return line.replace(CODE_TOKEN, (_, classPart, numbers) => {
    const cls = classPart.replace(/\s+/g, '').replace(/^B\./i, 'B').replace(/\/B\./i, '/B').replace(/JHS(?=[1-3])/i, 'JHS ');
    return `${cls}.${numbers.replace(/\s+/g, '')} `; // a following word may be glued on
  });
}

// Splits a -layout page at its table header ("CONTENT STANDARD  INDICATORS
// AND EXEMPLARS  CORE COMPETENCIES") and emits the standard column, then the
// indicator column. Narrow wrapped columns otherwise interleave line by line.
function columnise(page) {
  const lines = page.split('\n');
  const headerIndex = lines.findIndex((line) => /CONTENT STANDARDS?\s{2,}(LEARNING )?INDICATORS/i.test(line));
  if (headerIndex < 0) return page;
  const header = lines[headerIndex];
  const col2 = header.search(/(LEARNING )?INDICATORS/i);
  const col3 = header.search(/CORE COMPETENC|SUBJECT SPECIFIC|\bREFERENCES\b|\bCOMPETENCIES\b/i);
  // Step left onto whitespace: wrapped text can start a character early.
  const cut = (line, at) => {
    let index = Math.min(at, line.length);
    for (let back = 0; back < 3 && index > 0 && line[index - 1] !== ' '; back += 1) index -= 1;
    return index;
  };
  const left = [];
  const middle = [];
  for (const line of lines.slice(headerIndex + 1)) {
    const a = cut(line, col2);
    const b = col3 > 0 ? cut(line, col3) : line.length;
    left.push(line.slice(0, a).trim());
    middle.push(line.slice(a, Math.max(a, b)).trim());
  }
  return [...lines.slice(0, headerIndex + 1), ...left, '', ...middle].join('\n');
}

function pagesOf(pdfPath, { columns = false } = {}) {
  const args = columns ? ['-enc', 'UTF-8', '-layout', pdfPath, '-'] : ['-enc', 'UTF-8', pdfPath, '-'];
  const text = execFileSync('pdftotext', args, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
  const pages = text.split('\f');
  return columns ? pages.map(columnise) : pages;
}

// The competency column and exemplars bleed into statements when table
// columns are flattened.
const COMPETENCY_LABEL = /(Communication and Collaboration|Critical Thinking and Problem[- ]?Solving|Creativity and Innovation|Cultural Identity and Global Citizenship|Personal Development and Leadership|Digital Literacy)\b(\s*\((CC|CP|CI|CG|PL|DL)\))?,?/g;

// Some PDFs drop the space between words ("andcharacteristics"). Word
// frequencies across every extracted document decide: a token seen at most
// twice whole, splitting into two common words, is split.
const FREQ_CACHE = path.join(SOURCES_ROOT, '_wordfreq.json');
let wordFreq = null;
function frequencies() {
  if (wordFreq) return wordFreq;
  if (fs.existsSync(FREQ_CACHE)) return (wordFreq = new Map(Object.entries(JSON.parse(fs.readFileSync(FREQ_CACHE, 'utf8')))));
  const counts = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.txt')) {
        for (const word of fs.readFileSync(full, 'utf8').toLowerCase().match(/[a-z]+/g) || []) counts.set(word, (counts.get(word) || 0) + 1);
      }
    }
  };
  walk(path.join(SOURCES_ROOT, '_text'));
  const kept = Object.fromEntries([...counts].filter(([, n]) => n >= 3));
  fs.writeFileSync(FREQ_CACHE, JSON.stringify(kept));
  return (wordFreq = new Map(Object.entries(kept)));
}

// Pairs glued so often in these PDFs that they look like words by frequency.
const COMMON_GLUES = /^(in|of|and|to|on|for|at|by|is)(the|a|an)$/i;

function splitGluedWord(token) {
  const glued = token.match(COMMON_GLUES);
  if (glued) return `${glued[1]} ${glued[2]}`;
  const freq = frequencies();
  const lower = token.toLowerCase();
  if (lower.length < 6 || (freq.get(lower) || 0) > 2) return token;
  let best = null;
  for (let i = lower.startsWith("a") ? 1 : 2; i <= lower.length - 2; i += 1) {
    const a = freq.get(lower.slice(0, i)) || 0;
    const b = freq.get(lower.slice(i)) || 0;
    // Both halves common, or one a very common short word ("and", "of") and the other attested.
    const plausible = (a >= 50 && b >= 50) || (a >= 10 && b >= 5000) || (a >= 5000 && b >= 10);
    if (plausible && (!best || Math.min(a, b) > best.score)) best = { i, score: Math.min(a, b) };
  }
  if (best && process.env.DEBUG_SPLITS) console.error(`split ${token}`);
  return best ? `${token.slice(0, best.i)} ${token.slice(best.i)}` : token;
}

// Equation-editor glyphs extract as U+FFFD or private-use characters.
const FORMULA_GLYPHS = new RegExp(`[${String.fromCharCode(0xfffd)}${String.fromCharCode(0xe000)}-${String.fromCharCode(0xf8ff)}]{2,}`, 'g');
// Arabic-script example sentences inside the (English) Arabic curriculum statements,
// with the bidi control marks around them.
const ARABIC_SCRIPT = new RegExp(`[${String.fromCharCode(0x0600)}-${String.fromCharCode(0x06ff)}${String.fromCharCode(0xfb50)}-${String.fromCharCode(0xfdff)}${String.fromCharCode(0xfe70)}-${String.fromCharCode(0xfeff)}${String.fromCharCode(0x200e)}${String.fromCharCode(0x200f)}${String.fromCharCode(0x202a)}-${String.fromCharCode(0x202e)}${String.fromCharCode(0x25cc)}]+`, 'g');
const TRAILING_NB = /\s+NB\.?$/;
const LEARNING_AREA_TAG = /\b(?:LL|CA|WP)\s?\d{1,2}(?:\.\d{1,2})?\b|\bN\s?\d(?:\.\d{1,2})?\b/g;
const EXEMPLAR_BULLET = new RegExp(`\\s*[${String.fromCharCode(0xf000)}-${String.fromCharCode(0xf0ff)}•▪➢].*$`);
// An exemplar that follows its indicator without punctuation ("... and their
// uses Use school and community environments ..."): a capitalised instruction
// word directly after a lower-case word.
const EXEMPLAR_START = /(?<=[a-z,)])\s+(Learners (are to|[a-z]+)|Use|Show|Through|Have|Teacher|Watch|Model|Provide|Engage|Organise|Let|Discuss|Brainstorm|In (pairs|groups|small groups)|With guidance|Using)\b.*$/;

// Long statements usually carry exemplar text after their first sentence
// (sample data, worked examples, teaching notes); keep the first sentence.
function firstSentenceIfLong(text) {
  if (text.length <= 180) return text;
  const end = text.search(/\.\s+(?=[A-Z])/);
  return end > 40 ? text.slice(0, end + 1) : text;
}

function cleanStatement(lines) {
  const text = lines.join(' ')
    // Equation-editor glyphs extract as replacement or private-use characters.
    .replace(FORMULA_GLYPHS, ' [formula] ')
    .replace(ARABIC_SCRIPT, ' ')
    .replace(/\s+(i{1,3}|iv)\)\s.*$/, '')
    .replace(/[A-Za-z]{4,}/g, splitGluedWord)
    .replace(/\(CONTINUED\)\s*:?\s*/gi, '')
    .replace(/\s*\b(CONT[’']?I?[’']?D|COND)\b\.?/gi, '')
    .replace(/\s+INDICATORS?(\s+AND\b.*|\s*)$/i, '') // table header run into the statement
    .replace(/^Design\s+(?=Demonstrate)/, '') // column label in Creative Arts and Design
    // Exemplars: "Exemplar(s): ...", "E.g. 1 ...", numbered "1. Classify ..." or "i. Encourages ...".
    // A bracketed "(e.g., otoosa ...)" is part of the statement and stays.
    .replace(/\s*\bExemplars?(\(s\))?\b.*$/i, '')
    .replace(/\s+E\.\s?g\.?\s*[:\d].*$/i, '')
    // Exemplar lists start with Wingdings-style bullets (private-use glyphs) or "•".
    .replace(EXEMPLAR_BULLET, '')
    .replace(EXEMPLAR_START, (...args) => (args[args.length - 2] > 30 ? '' : args[0])) // offset precedes the input string
    // Primary tables run teacher instructions and French examples into indicators.
    .replace(/\s+(Guide|Put|Let|Ask|Lead|Take|Allow|Show)\s+(the\s+)?learners\b.*$/, '')
    .replace(/\s+(Exemples?|Ex)\s*[.:].*$/, '')
    .replace(/\s+\d{1,2}\.\s+[A-Z].*$/, '')
    .replace(/\s+(i{1,3}|iv)\.\s+[A-Z].*$/, '')
    .replace(/\s+\b(CC|CP|CI|CG|PL|DL)\s?\d+(\.\d+)*\s*:.*$/, '')
    .replace(COMPETENCY_LABEL, ' ')
    .replace(/\s*©.*$/, '') // page footer
    // Competency codes in other wordings ("Leadership and Personal Development (PL)", "(PDL), (CIGC)").
    .replace(/\s+(Critical Thinking|Leadership and Personal|Creativity and Imagination|Digital ?literacy)\b.*\((CP|PL|CI|DL|CC|CG)\).*$/i, '')
    .replace(/\s*\((PDL|CIGC|CP|PL|CI|DL|CC|CG)\),?/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/^[.:\s\-–]+|[\s,]+$/g, '')
    .trim();
  return firstSentenceIfLong(text).replace(TRAILING_NB, '');
}

const ACRONYMS = new Map(Object.entries({
  ict: 'ICT', ai: 'AI', pe: 'PE', peh: 'PEH', rme: 'RME', uav: 'UAV', uavs: 'UAVs', gdp: 'GDP',
  cad: 'CAD', pcb: 'PCB', pid: 'PID', iot: 'IoT', ict4d: 'ICT4D', redd: 'REDD', stem: 'STEM', dna: 'DNA',
}));

// Unicode-aware: a letter starts a word after a space, hyphen, slash or bracket,
// not after an accented letter ("Présenter", not "PréSenter").
function titleCase(value) {
  return value.toLowerCase()
    .replace(/(^|[\s\-/(])(\p{L}+)/gu, (_, lead, word) => lead + (ACRONYMS.get(word) || word[0].toUpperCase() + word.slice(1)))
    .replace(/(?<=\s)(And|Of|The|In|For|To|With|On|A|An|Or)(?=\s)/g, (m) => m.toLowerCase());
}

function sentenceCase(value) {
  const lower = value.toLowerCase();
  return lower[0].toUpperCase() + lower.slice(1);
}

let headingCase = titleCase; // French headings use sentence case (set per source)
let learningAreaTags = false; // KG only: LL/N/CA tags in the references column

function headingName(value) {
  const name = String(value || '')
    .replace(/\b(Content Standards?|Indicators? and Exemplars?|Core Competencies)\b.*$/i, '')
    .replace(/\s+sub\s*[–-]?\s*strand\b.*$/i, '') // "L’identité sub–strand 1 : saluer ..."
    .replace(/\s+B[1-9]\b.*$/, '') // "Manipulative Skills B1 B1.1.1.1 : ..."
    .replace(/^\(?(?:B[1-9]|JHS ?[1-3]|KG?[12])\s?(?:\.\s?\d{1,2}){1,2}\)?\s*[:—–-]?\s*/i, '') // "B7.1.1 Rites of Passage", "(K2.1.1): I am ..."
    .replace(/[A-Za-z]{4,}/g, splitGluedWord)
    .trim();
  return name ? headingCase(name) : null;
}

const codeTail = (code) => Number(code.split('.').pop());

function parse(pdfPath, options) {
  const pages = pagesOf(pdfPath, options);
  const classes = {};
  const strandNames = new Map(); // `${class}.${strand}` -> name
  const subStrandNames = new Map(); // `${class}.${strand}.${sub}` -> name
  // Strand names repeat across classes, so they also serve as a fallback.
  const fallbackStrand = new Map();
  const fallbackSub = new Map();
  const anomalies = [];
  let pending = null; // last heading; names the next code with matching numbers
  let started = false; // codes before the first strand heading are intro examples
  let open = null; // statement being accumulated

  const close = () => {
    if (!open) return;
    // KG margin tags name the learning area an activity serves (LL1 = literacy,
    // N1.1 = numeracy, CA3.1 = creative arts); keep them, out of the text.
    const tags = learningAreaTags ? open.lines.join(' ').match(LEARNING_AREA_TAG) || [] : [];
    if (tags.length) open.target.tags = new Set([...(open.target.tags || []), ...tags.map((tag) => tag.replace(/\s+/g, ''))]);
    const text = cleanStatement(learningAreaTags ? open.lines.map((line) => line.replace(LEARNING_AREA_TAG, ' ')) : open.lines);
    open = (({ target, page }) => {
      if (!text) return null;
      // Standards repeat at the top of each continuation page; the front-matter
      // overview prints all classes side by side, which interleaves columns.
      // Prefer the most repeated wording, then the later page, and avoid
      // fragments when a fuller wording exists.
      target.variants = target.variants || new Map();
      const seen = target.variants.get(text) || { count: 0, page: 0 };
      target.variants.set(text, { count: seen.count + 1, page });
      const all = [...target.variants.entries()];
      const full = all.filter(([t]) => t.split(' ').length >= 4);
      const pool = full.length ? full : all;
      pool.sort(([, a], [, b]) => b.count - a.count || b.page - a.page);
      target.text = pool[0][0];
      return null;
    })(open);
  };

  pages.forEach((pageText, pageIndex) => {
    const pdfPage = pageIndex + 1;
    const lines = pageText.split('\n').flatMap((raw) => {
      // Cross-references cite another standard's code mid-sentence; drop them.
      const line = normaliseCodes(raw.trim().replace(/^(B[1-9]\.\d{1,2}\.\d{1,2}\.\d{1,2})\.\s?I\s/, '$1.1 ')) // "B1.1.2.1. I Recognise" (letter I for 1)
        .replace(/Refer to [^.]*?\b(?:CS|content standard|curriculum)\b\s*\(?\s*(?:B[1-9]\/)?(?:JHS ?[1-3]|B[1-9])[\d.\s]*\)?\s*(?:for cross[-\s]?referencing)?\.?/gi, '');
      // Flattened table columns put codes mid-line; start a new line at each.
      return started ? line.replace(CODE_START, '\n').split('\n') : [line];
    });

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /\.{5,}/.test(line)) continue; // blank or table of contents

      const heading = parseHeading(line);
      if (heading) {
        close();
        started = true;
        const strandNo = heading.strandNo || (pending && pending.strandNo);
        pending = {
          strandNo,
          strand: heading.strand || (heading.strandNo ? null : pending && pending.strand),
          subNo: heading.subNo,
          sub: heading.sub,
        };
        if (strandNo && pending.strand && !fallbackStrand.has(strandNo)) fallbackStrand.set(strandNo, pending.strand);
        if (strandNo && pending.subNo && pending.sub && !fallbackSub.has(`${strandNo}.${pending.subNo}`)) fallbackSub.set(`${strandNo}.${pending.subNo}`, pending.sub);
        continue;
      }
      if (!started) continue;

      const code = line.match(CODE);
      if (code) {
        close();
        const basic = code[1] || code[3];
        const classCode = code[2] ? `JHS${code[2]}` : (code[4] ? `KG${code[4]}` : (CLASS_FROM_BASIC[basic] || `B${basic}`));
        const [strandNo, subNo, stdNo, indNo] = [code[5], code[6], code[7], code[8]].map((v) => (v ? Number(v) : null));
        const stdKey = `${strandNo}.${subNo}.${stdNo}`;
        const stdCode = `${classCode}.${stdKey}`;
        if (pending && pending.strandNo === strandNo) {
          if (pending.strand && !strandNames.has(`${classCode}.${strandNo}`)) strandNames.set(`${classCode}.${strandNo}`, pending.strand);
          if (pending.sub && pending.subNo === subNo && !subStrandNames.has(`${classCode}.${strandNo}.${subNo}`)) {
            subStrandNames.set(`${classCode}.${strandNo}.${subNo}`, pending.sub);
          }
        }

        if (!classes[classCode]) classes[classCode] = new Map();
        const standards = classes[classCode];
        if (!standards.has(stdKey)) {
          standards.set(stdKey, { code: stdCode, strand_no: strandNo, sub_strand_no: subNo, text: '', pdf_pages: new Set(), indicators: new Map() });
        }
        const standard = standards.get(stdKey);
        standard.pdf_pages.add(pdfPage);

        if (indNo === null) {
          open = { target: standard, lines: [code[9] || ''], page: pdfPage }; // repeated on continuation pages
        } else {
          if (!standard.indicators.has(indNo)) standard.indicators.set(indNo, { code: `${stdCode}.${indNo}`, text: '', pdf_pages: new Set() });
          const indicator = standard.indicators.get(indNo);
          indicator.pdf_pages.add(pdfPage);
          open = { target: indicator, lines: [code[9] || ''], page: pdfPage };
        }
        continue;
      }
      if (!open) continue;
      if (SKIP.test(line)) continue;
      if (STOP.test(line)) { close(); continue; }
      open.lines.push(line);
      if (open.lines.length > 12) close(); // statements are short; guard against runaway joins
    }
    close();
  });

  // A "standard" with no indicators anywhere is a misprinted indicator code
  // (B7.1.1.2 printed for B7.1.1.1.2): file it under the preceding standard.
  for (const standards of Object.values(classes)) {
    let previous = null;
    for (const [key, standard] of [...standards.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) {
      const sameSubStrand = previous && previous.strand_no === standard.strand_no && previous.sub_strand_no === standard.sub_strand_no;
      if (!standard.indicators.size && sameSubStrand) {
        // Take the first gap in the numbering (the misprint usually sits in one).
        let next = 1;
        while (previous.indicators.has(next)) next += 1;
        previous.indicators.set(next, { code: `${previous.code}.${next}`, text: standard.text, pdf_pages: standard.pdf_pages, code_reconstructed: true });
        standards.delete(key);
        anomalies.push(`${standard.code} has no indicators; filed as indicator ${previous.code}.${next}`);
        continue;
      }
      previous = standard;
    }
  }

  // Side-by-side columns append the parent standard to an indicator
  // ("Apply the techniques ... artworks Demonstrate understanding of ...").
  for (const standards of Object.values(classes)) {
    for (const standard of standards.values()) {
      const stem = (standard.text || '').replace(/^(Visual Arts|Performing Arts\s*-\s*Music|Music|Dance and Drama)\s*:?\s*/i, '').slice(0, 35);
      if (stem.length < 25) continue;
      for (const indicator of standard.indicators.values()) {
        const at = (indicator.text || '').indexOf(stem);
        if (at > 20) indicator.text = indicator.text.slice(0, at).trim();
      }
    }
  }

  const result = {};
  for (const [classCode, standards] of Object.entries(classes)) {
    const strands = new Map();
    const ordered = [...standards.values()].sort((a, b) => a.strand_no - b.strand_no || a.sub_strand_no - b.sub_strand_no || codeTail(a.code) - codeTail(b.code));
    for (const std of ordered) {
      const strandKey = `${classCode}.${std.strand_no}`;
      if (!strands.has(std.strand_no)) {
        strands.set(std.strand_no, { number: std.strand_no, name: strandNames.get(strandKey) || fallbackStrand.get(std.strand_no) || null, sub_strands: new Map() });
      }
      const strand = strands.get(std.strand_no);
      if (!strand.sub_strands.has(std.sub_strand_no)) {
        strand.sub_strands.set(std.sub_strand_no, {
          number: std.sub_strand_no,
          name: subStrandNames.get(`${strandKey}.${std.sub_strand_no}`) || fallbackSub.get(`${std.strand_no}.${std.sub_strand_no}`) || null,
          content_standards: [],
        });
      }
      strand.sub_strands.get(std.sub_strand_no).content_standards.push({
        code: std.code,
        statement: std.text || null,
        pdf_pages: [...std.pdf_pages].sort((a, b) => a - b),
        indicators: [...std.indicators.values()].sort((a, b) => codeTail(a.code) - codeTail(b.code)).map((ind) => ({
          code: ind.code,
          statement: ind.text || null,
          pdf_pages: [...ind.pdf_pages].sort((a, b) => a - b),
          ...(ind.code_reconstructed ? { code_reconstructed: true } : {}),
          ...(ind.tags ? { learning_area_tags: [...ind.tags].sort() } : {}),
        })),
      });
    }
    result[classCode] = [...strands.values()].map((s) => ({ ...s, sub_strands: [...s.sub_strands.values()] }));
  }
  return { classes: result, anomalies };
}

// curriculum/standards/overrides/<GROUP>-<subject>.json holds human review:
// corrected statements, and codes the source document misprints.
function applyOverrides(classes, overrides, anomalies) {
  const find = (code) => {
    for (const strand of classes[code.split('.')[0]] || []) {
      for (const sub of strand.sub_strands) {
        for (const standard of sub.content_standards) {
          if (standard.code === code) return { standard };
          const indicator = standard.indicators.find((ind) => ind.code === code);
          if (indicator) return { standard, indicator };
        }
      }
    }
    return {};
  };

  // Fragments that parse as standards but belong to another table.
  for (const [code, note] of Object.entries(overrides.remove || {})) {
    const { standard } = find(code);
    if (!standard) { anomalies.push(`Override remove ${code} not applied`); continue; }
    for (const strand of classes[code.split('.')[0]]) {
      for (const sub of strand.sub_strands) sub.content_standards = sub.content_standards.filter((x) => x !== standard);
    }
    anomalies.push(`${code} removed: ${note}`);
  }

  for (const [from, { to, note }] of Object.entries(overrides.recode || {})) {
    const { standard: origin, indicator } = find(from);
    const { standard: target } = find(to.split('.').slice(0, -1).join('.'));
    // A misprinted indicator can also parse as a standard of its own
    // (JHS3.9.31.4 for JHS3.9.3.1.4); it then has no indicators.
    const misparsedStandard = !indicator && origin && !origin.indicators.length;
    if ((!indicator && !misparsedStandard) || !target) { anomalies.push(`Override recode ${from} -> ${to} not applied`); continue; }
    let moved = indicator;
    if (misparsedStandard) {
      for (const strand of classes[from.split('.')[0]]) {
        for (const sub of strand.sub_strands) sub.content_standards = sub.content_standards.filter((s) => s !== origin);
      }
      moved = { code: from, statement: origin.statement, pdf_pages: origin.pdf_pages };
    } else {
      origin.indicators.splice(origin.indicators.indexOf(indicator), 1);
    }
    target.indicators.push({ ...moved, code: to, printed_code: from, recode_note: note });
    target.indicators.sort((a, b) => codeTail(a.code) - codeTail(b.code));
  }

  // Indicators whose printed code is too malformed to parse ("B7/JHS1. 6.1:1.1:").
  for (const [code, { statement, printed_code: printed }] of Object.entries(overrides.add_indicators || {})) {
    const { standard } = find(code.split('.').slice(0, -1).join('.'));
    if (!standard) { anomalies.push(`Override indicator ${code} not applied`); continue; }
    standard.indicators.push({ code, statement, pdf_pages: standard.pdf_pages, printed_code: printed, statement_source: 'manual_review' });
    standard.indicators.sort((a, b) => codeTail(a.code) - codeTail(b.code));
  }

  for (const [code, statement] of Object.entries(overrides.statements || {})) {
    const { standard, indicator } = find(code);
    const target = indicator || standard;
    if (!target) { anomalies.push(`Override statement ${code} not applied`); continue; }
    target.statement = statement;
    target.statement_source = 'manual_review';
  }

  for (const [code, name] of Object.entries(overrides.sub_strand_names || {})) {
    const [classCode, strandNo, subNo] = code.split('.');
    const sub = (classes[classCode] || []).find((s) => s.number === Number(strandNo))?.sub_strands.find((ss) => ss.number === Number(subNo));
    if (!sub) { anomalies.push(`Override sub-strand name ${code} not applied`); continue; }
    sub.name = name;
  }

  // Standards that only existed because of a misprinted code are now empty.
  for (const strands of Object.values(classes)) {
    for (const strand of strands) {
      for (const sub of strand.sub_strands) sub.content_standards = sub.content_standards.filter((s) => s.indicators.length || s.statement);
      strand.sub_strands = strand.sub_strands.filter((sub) => sub.content_standards.length);
    }
    strands.splice(0, strands.length, ...strands.filter((strand) => strand.sub_strands.length));
  }
}

// A standard with no indicators whose text is empty or starts mid-sentence is
// exemplar text that happened to begin with a code ("B5.7.1.1 ), learners
// provide reasons ..."). Real standards whose indicators failed to parse stay,
// and the counts report them.
function dropFragments(classes, anomalies) {
  for (const strands of Object.values(classes)) {
    for (const strand of strands) {
      for (const sub of strand.sub_strands) {
        // A strand with no indicators anywhere does not exist in the curriculum
        // (B4.7.1.1 in English, B6.5.2.2 in Mathematics).
        const orphanStrand = !strand.sub_strands.some((s) => s.content_standards.some((c) => c.indicators.length));
        sub.content_standards = sub.content_standards.filter((standard) => {
          const fragment = !standard.indicators.length && (orphanStrand || !/^[A-ZÀ-Ý]/.test(standard.statement || ''));
          if (fragment) anomalies.push(`${standard.code} dropped: no indicators, fragment "${String(standard.statement || '').slice(0, 40)}"`);
          return !fragment;
        });
      }
      strand.sub_strands = strand.sub_strands.filter((sub) => sub.content_standards.length);
    }
    strands.splice(0, strands.length, ...strands.filter((strand) => strand.sub_strands.length));
  }
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(SOURCES_ROOT, 'manifest.json'), 'utf8'));
  const wanted = process.argv.slice(2);
  for (const key of wanted.length ? wanted : Object.keys(CANONICAL)) {
    const source = CANONICAL[key];
    if (!source) throw new Error(`No canonical source for ${key}`);
    headingCase = source.headingCase === 'sentence' ? sentenceCase : titleCase;
    learningAreaTags = Boolean(source.learningAreaTags);
    // A subject may span documents (Primary: B1–B3 and B4–B6). Each keeps only
    // the classes it covers; overview tables also cite other classes' codes.
    const parts = source.files || [{ file: source.file, classes: null }];
    const classes = {};
    const anomalies = [];
    const sourceByClass = {};
    let item = null;
    for (const part of parts) {
      const partItem = manifest.items.find((entry) => entry.local_path === part.file);
      if (!partItem) throw new Error(`Not downloaded: ${part.file}`);
      item = item || partItem;
      const parsed = parse(path.join(SOURCES_ROOT, part.file), { columns: Boolean(source.columns) });
      anomalies.push(...parsed.anomalies);
      for (const [classCode, strands] of Object.entries(parsed.classes)) {
        if (part.classes && !part.classes.includes(classCode)) continue;
        classes[classCode] = strands;
        sourceByClass[classCode] = partItem.source_url;
      }
    }
    const overridePath = path.join(OUT_ROOT, 'overrides', `${key.replace(':', '-')}.json`);
    const overrides = fs.existsSync(overridePath) ? JSON.parse(fs.readFileSync(overridePath, 'utf8')) : null;
    if (overrides) applyOverrides(classes, overrides, anomalies);
    dropFragments(classes, anomalies);
    const [group, subject] = key.split(':');
    // KG: one document, one Learnda unit per theme (strand).
    const outputs = source.strandSubjects
      ? Object.entries(source.strandSubjects).map(([number, slug]) => [slug, Object.fromEntries(Object.entries(classes)
        .map(([classCode, strands]) => [classCode, strands.filter((strand) => strand.number === Number(number))])
        .filter(([, strands]) => strands.length))])
      : [[subject, classes]];
    for (const [slug, slugClasses] of outputs) {
      const counts = Object.fromEntries(Object.entries(slugClasses).map(([classCode, strands]) => {
        const stds = strands.flatMap((s) => s.sub_strands.flatMap((ss) => ss.content_standards));
        const inds = stds.flatMap((s) => s.indicators);
        return [classCode, {
          content_standards: stds.length,
          indicators: inds.length,
          missing_statements: stds.filter((s) => !s.statement).length + inds.filter((i) => !i.statement).length,
          unnamed_sub_strands: strands.flatMap((s) => s.sub_strands).filter((ss) => !ss.name).length,
        }];
      }));
      const output = {
        schema_version: 1,
        level_group: group,
        subject_slug: slug,
        source: { title: item.title, publisher: item.publisher, edition: source.edition, url: item.source_url, licence: item.licence },
        source_by_class: sourceByClass,
        topic_unit: source.topicUnit || 'content_standard',
        ...(source.strandTerms ? { term: source.strandTerms[Object.keys(source.strandSubjects).find((n) => source.strandSubjects[n] === slug)] } : {}),
        extracted_on: new Date().toISOString().slice(0, 10),
        extraction_status: overrides ? 'machine_extracted_partly_reviewed' : 'machine_extracted_unreviewed',
        counts,
        anomalies: source.strandSubjects
          ? anomalies.filter((a) => new RegExp(`\\bKG?[12]\\.${Object.keys(source.strandSubjects).find((n) => source.strandSubjects[n] === slug)}\\.`).test(a))
          : anomalies,
        classes: slugClasses,
      };
      fs.mkdirSync(path.join(OUT_ROOT, group), { recursive: true });
      fs.writeFileSync(path.join(OUT_ROOT, group, `${slug}.json`), `${JSON.stringify(output, null, 2)}\n`);
      console.log(`${group}:${slug}`, JSON.stringify(counts), output.anomalies.length ? `${output.anomalies.length} anomalies` : '');
    }
  }
}

// The SHS extractor reuses the statement cleaning.
if (require.main === module) main();

module.exports = { cleanStatement, titleCase, sentenceCase, splitGluedWord, SOURCES_ROOT };
