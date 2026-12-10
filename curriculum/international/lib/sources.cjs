// Shared helpers for the international-curriculum collectors.
//
// Every page and document is cached under backend/k12-sources/INTERNATIONAL
// (gitignored), as the NaCCA pipeline does with its PDFs. Only the extracted
// structure (codes, headings, our own notes) is written to the repo.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const SOURCES_ROOT = path.join(REPO_ROOT, 'backend/k12-sources/INTERNATIONAL');
const OUT_ROOT = path.resolve(__dirname, '..');

const USER_AGENT = 'Mozilla/5.0 (compatible; learnda-curriculum-collector)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cachePath = (curriculum, url, ext) => {
  const u = new URL(url);
  const base = (u.pathname.split('/').filter(Boolean).pop() || 'index').replace(/[^\w.-]+/g, '_').slice(0, 80);
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 8);
  const name = base.endsWith(ext) ? `${base.slice(0, -ext.length)}-${hash}${ext}` : `${base}-${hash}${ext}`;
  return path.join(SOURCES_ROOT, curriculum, name);
};

/** Downloads `url` once and returns the cached file path. */
async function fetchCached(curriculum, url, { ext = '.html', refresh = false } = {}) {
  const file = cachePath(curriculum, url, ext);
  if (!refresh && fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      await sleep(400); // be polite to the publisher's site
      return file;
    } catch (err) {
      if (attempt === 3) throw new Error(`${url}: ${err.message}`);
      await sleep(1500 * attempt);
    }
  }
  return file;
}

async function fetchText(curriculum, url, opts) {
  return fs.readFileSync(await fetchCached(curriculum, url, opts), 'utf8');
}

/** Converts a cached PDF to layout-preserving UTF-8 text (cached beside it). */
function pdfToText(pdfFile) {
  const txt = pdfFile.replace(/\.pdf$/i, '.txt');
  if (!fs.existsSync(txt)) execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', pdfFile, txt]);
  // pdftotext leaves tabs and stray control characters (e.g. BEL) after codes.
  return fs.readFileSync(txt, 'utf8').replace(/\t/g, '  ').replace(/[\x00-\x08\x0b\x0e-\x1f]/g, '');
}

const clean = (s) => String(s || '')
  .replace(/ /g, ' ')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/\s+/g, ' ')
  .trim();

const slugify = (s) => clean(s).toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '');

function writeJson(relPath, data) {
  const file = path.join(OUT_ROOT, relPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  return file;
}

const today = () => new Date().toISOString().slice(0, 10);

module.exports = {
  REPO_ROOT, SOURCES_ROOT, OUT_ROOT,
  fetchCached, fetchText, pdfToText, clean, slugify, writeJson, today, sleep,
};
