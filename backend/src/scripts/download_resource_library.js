const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { load } = require('cheerio');
const { organisedPath } = require('../services/resourceLibraryMetadata');

const ROOT = path.resolve(__dirname, '../../resource-library');
const INDEX = path.join(ROOT, 'manifest.json');
const SOURCE_ROOT = path.resolve(__dirname, '../../k12-sources');
const MAX_BYTES = 80 * 1024 * 1024;

function filePath(relative) {
  const resolved = path.resolve(ROOT, relative);
  if (!resolved.startsWith(`${ROOT}${path.sep}`)) throw new Error('Invalid library file path');
  return resolved;
}

function hashFile(filename) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filename);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function isPdf(filename) {
  const handle = fs.openSync(filename, 'r');
  const header = Buffer.alloc(5);
  try { fs.readSync(handle, header, 0, 5, 0); } finally { fs.closeSync(handle); }
  return header.toString() === '%PDF-';
}

function findDownload(html, base) {
  const $ = load(html);
  const candidates = [];
  $('a[href],iframe[src],embed[src],object[data]').each((_, element) => {
    const raw = $(element).attr('href') || $(element).attr('src') || $(element).attr('data');
    if (!raw) return;
    const url = new URL(raw, base);
    if (url.protocol !== 'https:') return;
    if (/\.pdf(?:[?#]|$)/i.test(url.href) || /\/api\/download\?/.test(url.href)) candidates.push(url.href);
  });
  return [...new Set(candidates)][0] || null;
}

async function download(url, temporary, depth = 0) {
  const response = await fetch(url, { signal: AbortSignal.timeout(90000), headers: { 'User-Agent': 'Learnda-Resource-Archiver/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const type = response.headers.get('content-type') || '';
  if (/text\/html/.test(type)) {
    if (depth >= 1) { await response.body?.cancel(); throw new Error('Download returned a web page instead of a PDF'); }
    const next = findDownload(await response.text(), response.url);
    if (!next) throw new Error('No public PDF download on the source page');
    return download(next, temporary, depth + 1);
  }
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    throw new Error('File exceeds the 80 MB download limit');
  }
  let bytes = 0;
  const limiter = new Transform({ transform(chunk, _, callback) {
    bytes += chunk.length;
    callback(bytes > MAX_BYTES ? new Error('File exceeds the 80 MB download limit') : null, chunk);
  } });
  await pipeline(Readable.fromWeb(response.body), limiter, fs.createWriteStream(temporary));
  if (!isPdf(temporary)) throw new Error('Downloaded data is not a PDF');
  return response.url;
}

async function main() {
  const catalog = require('../data/resource_catalog.json').items;
  const previous = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : { items: [] };
  const records = new Map(previous.items.map((item) => [item.id, item]));
  const storedHashes = new Map(previous.items.filter((item) => item.status === 'available').map((item) => [item.sha256, item.local_path]));
  const sourceManifest = path.join(SOURCE_ROOT, 'manifest.json');
  const sources = fs.existsSync(sourceManifest) ? JSON.parse(fs.readFileSync(sourceManifest, 'utf8')).items : [];
  const byUrl = new Map(sources.filter((item) => item.local_path).map((item) => [item.source_url, item]));
  fs.mkdirSync(path.join(ROOT, 'files'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, '.tmp'), { recursive: true });
  let cursor = 0;
  let processed = 0;
  const rateLimitedPublishers = new Set();
  const save = () => {
    const manifest = { ...previous, generated_at: new Date().toISOString(), items: [...records.values()] };
    fs.writeFileSync(`${INDEX}.tmp`, `${JSON.stringify(manifest, null, 2)}\n`);
    fs.renameSync(`${INDEX}.tmp`, INDEX);
  };
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (cursor < catalog.length) {
      const item = catalog[cursor++];
      // Retain historical failures, but do not retry this abandoned source.
      if (item.publisher === 'OtisamLMS') { processed += 1; continue; }
      const existing = records.get(item.id);
      if (process.argv.includes('--new-only') && existing) { processed += 1; continue; }
      if (existing?.status === 'quarantined' || (existing?.status === 'available' && fs.existsSync(filePath(existing.local_path)))) { processed += 1; continue; }
      const temporary = filePath(`.tmp/${item.id}.part`);
      try {
        if (rateLimitedPublishers.has(item.publisher)) throw new Error('Source daily download limit reached; retry on a later day');
        const source = byUrl.get(item.external_url);
        let resolvedUrl = item.external_url;
        let reused = false;
        if (source) {
          const original = path.resolve(SOURCE_ROOT, source.local_path);
          if (original.startsWith(`${SOURCE_ROOT}${path.sep}`) && fs.existsSync(original)) {
            await fs.promises.copyFile(original, temporary);
            if (!isPdf(temporary)) throw new Error('Existing reference file is not a PDF');
            reused = true;
          }
        }
        if (!reused) resolvedUrl = await download(item.external_url, temporary);
        const sha256 = await hashFile(temporary);
        let relative = storedHashes.get(sha256) || organisedPath(item, sha256);
        if (!storedHashes.has(sha256) && fs.existsSync(filePath(relative))) relative = organisedPath(item, sha256, '', true);
        const target = filePath(relative);
        const bytes = fs.statSync(temporary).size;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        if (!fs.existsSync(target)) fs.renameSync(temporary, target);
        else fs.unlinkSync(temporary);
        storedHashes.set(sha256, relative);
        records.set(item.id, { id: item.id, title: item.title, category: item.category,
          subject: item.course, class_levels: item.class_levels, year: item.year,
          source_url: item.source_url, original_url: item.external_url, resolved_url: resolvedUrl,
          publisher: item.publisher, status: 'available', local_path: relative, file_name: path.posix.basename(relative), sha256,
          bytes, mime_type: 'application/pdf', acquired_at: new Date().toISOString(), reused_reference: reused });
      } catch (error) {
        if (/HTTP 429/.test(error.message)) rateLimitedPublishers.add(item.publisher);
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        records.set(item.id, { id: item.id, title: item.title, category: item.category,
          original_url: item.external_url, publisher: item.publisher, status: 'unavailable',
          error: error.message, attempted_at: new Date().toISOString() });
      }
      processed += 1;
      if (processed % 20 === 0) {
        save();
        console.log(`${processed}/${catalog.length}: ${[...records.values()].filter((record) => record.status === 'available').length} saved`);
      }
    }
  }));
  save();
  const available = [...records.values()].filter((item) => item.status === 'available');
  const unique = new Map(available.map((item) => [item.sha256, item]));
  console.log(JSON.stringify({ resources: available.length, unique_pdfs: unique.size,
    megabytes: Math.round([...unique.values()].reduce((total, item) => total + item.bytes, 0) / 1024 / 1024),
    unavailable: [...records.values()].filter((item) => item.status === 'unavailable').length,
    quarantined: [...records.values()].filter((item) => item.status === 'quarantined').length }));
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { findDownload, isPdf, filePath };
