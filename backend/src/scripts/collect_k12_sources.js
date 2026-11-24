/* Indexes and downloads official KG–SHS curriculum documents (NaCCA and the
 * Ministry of Education curriculum microsites) as private reference copies.
 *
 *   node src/scripts/collect_k12_sources.js index      # metadata only -> manifest.json
 *   node src/scripts/collect_k12_sources.js download   # fetch selected doc types
 *   node src/scripts/collect_k12_sources.js extract    # PDF text -> k12-sources/_text/
 *   node src/scripts/collect_k12_sources.js reclassify # re-run the classifier offline
 *   node src/scripts/collect_k12_sources.js summary    # counts by level/subject/type
 *
 * Options: --source=<key>  --types=curriculum,learner_material,...  --max-mb=<n>
 *          --level=SHS  --subject=<slug>  --dry-run  --force  --no-ocr
 *          --path=<substring>  --min-chars=<n> (OCR below this many chars)
 *
 * Only one command may run at a time: each rewrites manifest.json.
 *
 * Output lives in backend/k12-sources/ (gitignored). See src/data/k12Sources.js
 * for why these files are never rehosted.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sources = require('../data/k12Sources');
const { classify, DEFAULT_DOWNLOAD_TYPES } = require('./lib/k12Classifier');

const ROOT = path.resolve(__dirname, '../../k12-sources');
const MANIFEST = path.join(ROOT, 'manifest.json');
const USER_AGENT = 'LearndaCurriculumIndexer/1.0 (+educational-resource-indexer)';
const PAGE_SIZE = 100;
const REQUEST_DELAY_MS = 750;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const args = { command: argv[0] || 'summary', dryRun: false };
  for (const arg of argv.slice(1)) {
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--force') args.force = true;
    else if (arg === '--no-ocr') args.noOcr = true;
    else if (arg.startsWith('--min-chars=')) args.minChars = Number(arg.slice(12));
    else if (arg.startsWith('--path=')) args.pathMatch = arg.slice(7);
    else if (arg.startsWith('--source=')) args.source = arg.slice(9);
    else if (arg.startsWith('--types=')) args.types = arg.slice(8).split(',').filter(Boolean);
    else if (arg.startsWith('--max-mb=')) args.maxMb = Number(arg.slice(9));
    else if (arg.startsWith('--level=')) args.level = arg.slice(8).toUpperCase();
    else if (arg.startsWith('--subject=')) args.subject = arg.slice(10);
  }
  return args;
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function atomicJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(temp, file);
}

function readManifest() {
  if (!fs.existsSync(MANIFEST)) return { generated_at: null, items: [] };
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}

async function fetchWithRetry(url, { attempts = 3, timeoutMs = 60000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: '*/*' }
      });
      if (response.ok) return response;
      if (response.status < 500 && response.status !== 429) throw new Error(`HTTP ${response.status}`);
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
    await sleep(Math.min(1000 * (2 ** attempt), 15000));
  }
  throw lastError || new Error('Request failed');
}

// WordPress lists every uploaded PDF through its media endpoint, which is
// more complete than crawling the subject pages.
async function indexSource(source) {
  const items = [];
  const fields = 'id,date,source_url,title,mime_type,media_details,post';
  for (let page = 1; ; page += 1) {
    const url = `${source.base}/wp-json/wp/v2/media?mime_type=application/pdf&per_page=${PAGE_SIZE}&page=${page}&_fields=${fields}`;
    const response = await fetchWithRetry(url);
    const batch = await response.json();
    const totalPages = Number(response.headers.get('x-wp-totalpages') || 1);
    for (const media of batch) {
      const title = decodeEntities(media.title && media.title.rendered).trim();
      items.push({
        id: `${source.key}:${media.id}`,
        source: source.key,
        publisher: source.publisher,
        licence: source.licence,
        title,
        source_url: media.source_url,
        uploaded_at: media.date,
        file_size: (media.media_details && media.media_details.filesize) || null,
        ...classify({ title, url: media.source_url, defaultLevelGroup: source.defaultLevelGroup, source: source.key })
      });
    }
    process.stdout.write(`  ${source.key}: page ${page}/${totalPages} (${items.length})\n`);
    if (page >= totalPages || batch.length === 0) break;
    await sleep(REQUEST_DELAY_MS);
  }
  return items;
}

async function runIndex(args) {
  const previous = new Map(readManifest().items.map((item) => [item.id, item]));
  const selected = sources.filter((source) => !args.source || source.key === args.source);
  const collected = [];
  for (const source of selected) {
    console.log(`Indexing ${source.publisher}`);
    collected.push(...await indexSource(source));
  }
  // Keep download state from earlier runs and entries from sources not re-indexed.
  const byId = new Map([...previous].filter(([, item]) => !selected.some((s) => s.key === item.source)));
  for (const item of collected) {
    const old = previous.get(item.id);
    byId.set(item.id, old && old.local_path ? { ...item, local_path: old.local_path, sha256: old.sha256, downloaded_at: old.downloaded_at } : item);
  }
  const items = [...byId.values()];
  markDuplicates(items);
  if (!args.dryRun) atomicJson(MANIFEST, { generated_at: new Date().toISOString(), items });
  console.log(`Indexed ${collected.length} PDFs; manifest holds ${items.length}.`);
  printSummary(items);
}

// Both microsites re-upload the same document under suffixed names
// (e.g. GHANAIAN-LANGUAGE-B4-B6-70.pdf, -71.pdf). Keep the oldest upload.
function markDuplicates(items) {
  const canonical = (item) => path.basename(new URL(item.source_url).pathname, '.pdf')
    .toLowerCase().replace(/-\d+$/, '').replace(/[^a-z0-9]+/g, '');
  const groups = new Map();
  for (const item of items) {
    const key = `${item.source}:${canonical(item)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => String(a.uploaded_at).localeCompare(String(b.uploaded_at)));
    group.forEach((item, index) => { item.duplicate_of = index === 0 || item.distinct_content ? null : group[0].id; });
  }
}

// Re-uploads often share a file name differing only in case (English-Language.pdf
// vs ENGLISH-LANGUAGE.pdf), which collide on Windows. A path another item already
// owns gets the media id appended.
function localPathFor(item, items) {
  const name = path.basename(new URL(item.source_url).pathname);
  const dir = path.join(item.level_group || 'UNSORTED', item.subject_slug || '_general', item.doc_type);
  const plain = path.join(dir, `${item.source}-${name}`);
  const owned = (candidate) => items.some((other) => other !== item && other.local_path
    && other.local_path.toLowerCase() === candidate.split(path.sep).join('/').toLowerCase());
  if (!owned(plain)) return plain;
  const mediaId = item.id.split(':').pop();
  return path.join(dir, `${item.source}-${path.basename(name, '.pdf')}-${mediaId}.pdf`);
}

async function runDownload(args) {
  const manifest = readManifest();
  if (!manifest.items.length) throw new Error('Run "index" first.');
  const types = new Set(args.types || DEFAULT_DOWNLOAD_TYPES);
  const budget = Number.isFinite(args.maxMb) ? args.maxMb * 1024 * 1024 : Infinity;
  // A teacher version of a learner section is the same book plus answers,
  // so the learner copy is skipped when its teacher copy exists.
  const editionKey = (item) => [item.subject_slug, item.class_levels.join(','), item.section, item.module, item.language_variant, item.subject_variant].join('|');
  const teacherEditions = new Set(manifest.items
    .filter((item) => item.doc_type === 'learner_material' && item.version === 'teacher' && !item.duplicate_of && !item.broken_at_source)
    .map(editionKey));
  const queue = manifest.items.filter((item) => !item.duplicate_of && !item.local_path
    && !(item.version === 'learner' && teacherEditions.has(editionKey(item)))
    && types.has(item.doc_type)
    && (!args.source || item.source === args.source)
    && (!args.level || item.level_group === args.level)
    && (!args.subject || item.subject_slug === args.subject));
  const plannedBytes = queue.reduce((sum, item) => sum + (item.file_size || 0), 0);
  console.log(`${queue.length} files to download (~${(plannedBytes / 1048576).toFixed(0)} MB reported).`);
  if (args.dryRun) return;

  let used = 0;
  let done = 0;
  for (const item of queue) {
    if (used >= budget) { console.log('Size budget reached.'); break; }
    try {
      const response = await fetchWithRetry(item.source_url, { timeoutMs: 180000 });
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.subarray(0, 5).toString() !== '%PDF-') throw new Error('not a PDF');
      const relative = localPathFor(item, manifest.items);
      fs.mkdirSync(path.dirname(path.join(ROOT, relative)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, relative), buffer);
      Object.assign(item, {
        local_path: relative.split(path.sep).join('/'),
        sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
        downloaded_at: new Date().toISOString(),
        download_error: undefined
      });
      used += buffer.length;
      done += 1;
      console.log(`  [${done}/${queue.length}] ${item.local_path}`);
    } catch (error) {
      item.download_error = error.message;
      console.warn(`  failed ${item.source_url}: ${error.message}`);
    }
    // Save progress regularly so an interrupted run resumes where it stopped.
    if (done % 10 === 0) atomicJson(MANIFEST, manifest);
    await sleep(REQUEST_DELAY_MS);
  }
  atomicJson(MANIFEST, manifest);
  console.log(`Downloaded ${done} files (${(used / 1048576).toFixed(0)} MB).`);
}

// Name-based duplicates are a guess: NaCCA re-uploads revised curricula under
// the same file name. Any "duplicate" whose size differs from the kept copy
// is released for download.
async function runVerifyDuplicates() {
  const manifest = readManifest();
  const types = new Set(DEFAULT_DOWNLOAD_TYPES);
  const byId = new Map(manifest.items.map((item) => [item.id, item]));
  const queue = manifest.items.filter((item) => item.duplicate_of && !item.size_verified && types.has(item.doc_type));
  console.log(`${queue.length} name-duplicates to check.`);
  let released = 0;
  let checked = 0;
  const check = async (item) => {
    const kept = byId.get(item.duplicate_of);
    if (!kept || !kept.local_path) return;
    try {
      const response = await fetch(item.source_url, { method: 'HEAD', headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
      const remoteSize = Number(response.headers.get('content-length'));
      const keptSize = fs.statSync(path.join(ROOT, kept.local_path)).size;
      item.size_verified = true;
      if (remoteSize && remoteSize !== keptSize) {
        item.duplicate_of = null;
        item.distinct_content = true;
        released += 1;
        console.log(`  differs: ${item.source_url}`);
      }
    } catch (error) {
      console.warn(`  HEAD failed ${item.source_url}: ${error.message}`);
    }
    checked += 1;
    if (checked % 50 === 0) {
      atomicJson(MANIFEST, manifest);
      console.log(`  ${checked}/${queue.length} checked`);
    }
  };
  // Three requests at a time, spread over the two hosts.
  const pending = [...queue];
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (pending.length) {
      await check(pending.shift());
      await sleep(300);
    }
  }));
  atomicJson(MANIFEST, manifest);
  console.log(`Released ${released} for download.`);
}

// Text goes to k12-sources/_text/<local_path>.txt for the lesson and
// practice builders; OCR only runs for scanned PDFs (see extraction.js).
async function runExtract(args) {
  const { extractSourceText } = require('./import_pipeline/extraction');
  const manifest = readManifest();
  const queue = manifest.items.filter((item) => item.local_path && !item.broken_at_source && (args.force || !item.text_path)
    && (!args.pathMatch || item.local_path.includes(args.pathMatch))
    && (!args.level || item.level_group === args.level)
    && (!args.subject || item.subject_slug === args.subject));
  console.log(`${queue.length} files to extract.`);
  let done = 0;
  for (const item of queue) {
    const { text, diagnostics } = await extractSourceText(
      { id: item.id, title: item.title, file_path: path.join(ROOT, item.local_path), file_name: path.basename(item.local_path) },
      { maxBytes: 300 * 1024 * 1024, ocr: !args.noOcr, ...(args.minChars ? { minTextChars: args.minChars } : {}) }
    );
    item.extract_status = diagnostics.status;
    item.extract_method = diagnostics.method;
    item.pages = diagnostics.pages;
    item.text_chars = text.length;
    if (text) {
      const relative = `_text/${item.local_path}.txt`;
      fs.mkdirSync(path.dirname(path.join(ROOT, relative)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, relative), text, 'utf8');
      item.text_path = relative;
    }
    done += 1;
    console.log(`  [${done}/${queue.length}] ${diagnostics.status} ${text.length} chars ${item.local_path}`);
    if (done % 20 === 0) atomicJson(MANIFEST, manifest);
  }
  atomicJson(MANIFEST, manifest);
}

function printSummary(items) {
  const unique = items.filter((item) => !item.duplicate_of);
  const count = (key) => unique.reduce((acc, item) => {
    acc[item[key] || '(none)'] = (acc[item[key] || '(none)'] || 0) + 1;
    return acc;
  }, {});
  console.log(`\n${unique.length} unique of ${items.length} PDFs`);
  for (const key of ['source', 'level_group', 'doc_type']) {
    console.log(`\nBy ${key}:`);
    console.table(count(key));
  }
  const unmatched = unique.filter((item) => !item.subject_slug && item.doc_type !== 'other');
  console.log(`\nWithout a subject match: ${unmatched.length}`);
  console.log(`Downloaded: ${unique.filter((item) => item.local_path).length}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === 'index') return runIndex(args);
  if (args.command === 'download') return runDownload(args);
  if (args.command === 'extract') return runExtract(args);
  if (args.command === 'verify-duplicates') return runVerifyDuplicates();
  if (args.command === 'summary') return printSummary(readManifest().items);
  if (args.command === 'reclassify') {
    // Re-run the classifier on the saved manifest without hitting the network.
    const manifest = readManifest();
    const sourceByKey = new Map(sources.map((source) => [source.key, source]));
    for (const item of manifest.items) {
      Object.assign(item, classify({ title: item.title, url: item.source_url, defaultLevelGroup: sourceByKey.get(item.source).defaultLevelGroup, source: item.source }));
    }
    markDuplicates(manifest.items);
    atomicJson(MANIFEST, manifest);
    return printSummary(manifest.items);
  }
  throw new Error(`Unknown command "${args.command}"`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
