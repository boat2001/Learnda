// Shared helpers for auto.cjs, review.cjs and fix.cjs.
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');

const FRONTEND = path.join(__dirname, '..', '..', '..');
const DRAFTS = path.join(FRONTEND, '..', 'backend', 'content-drafts', 'k12');
const PUBLIC = path.join(FRONTEND, 'public');
const MANIFEST = path.join(__dirname, 'manifest.json');
const REVIEW_DIR = process.env.PHOTO_REVIEW_DIR || path.join(os.homedir(), 'Documents', 'learnda-photo-review');
const UA = 'lesson-photo-tool/1.0 (educational image lookup)';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Never used, whatever the search: unsafe or unsuitable for children.
const UNSAFE = /\b(nude|nudes|nudity|naked|topless|nipples?|genitals?|penis|vagina|sex|sexual|sexy|erotic|porn\w*|lingerie|bikini|underwear|blood|bloody|gore|corpses?|dead body|cadaver|carcass|slaughter\w*|butcher\w*|killed|killing|murder\w*|execution|hanged|lynch\w*|massacre|war|wars|warfare|battle|soldiers?|army|military|guns?|rifles?|pistol|weapons?|bombs?|bombing|explosion|wounds?|wounded|injur\w*|surgery|autopsy|skull|skeleton|torture|cigarettes?|smoking|tobacco|alcohol|beer|wine|whisky|drunk\w*|nazi|swastika|protest\w*|riot\w*|police|prison|crime|accident|crash|funeral|coffin|grave|cemetery|hunting|hunter|trophy|fur coat|tattoo\w*|bullfight\w*|cockfight\w*)\b/i;
// Not a photo, or someone else's artwork or brand: skipped unless the search asks for it.
const NOT_PHOTO = /\b(stamps?|postage|banknotes?|coins?|logos?|posters?|paintings?|drawings?|illustrations?|engraving|lithograph|etching|cartoons?|diagrams?|maps?|charts?|graphs?|screenshots?|stained glass|window|icons?|clipart|clip art|svg|render(?:ing)?|3d|book cover|album|magazine|advert\w*|billboard|selfie|statue|sculpture|mural|graffiti|museum|canvas|oil on|artwork|monet|met dt\d*|rijksmuseum|smithsonian american art)\b/i;
// Openverse sources that are photo collections (not museums of paintings and prints).
const PHOTO_SOURCES = new Set(['flickr', 'wikimedia', 'nappy', 'stocksnap', 'wordpress', 'nasa', 'spacex', 'geographorguk']);

const words = (s) => String(s || '').replace(/<[^>]+>/g, ' ').toLowerCase().match(/[a-z]+/g) || [];
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'with', 'from', 'by', 'is', 'are', 'its', 'photo', 'jpg', 'jpeg', 'png', 'file']);
const slug = (s) => words(s).filter((w) => !STOP.has(w)).slice(0, 5).join('-') || 'photo';
const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

async function get(url, { as = 'json', ua = UA, tries = 5 } = {}) {
  let last;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': ua }, redirect: 'follow' });
      if (res.ok) {
        if (as === 'json') {
          const json = await res.json();
          if (json?.error?.code && /busy|maxlag|ratelimit/i.test(json.error.code)) throw new Error(json.error.code);
          return json;
        }
        return as === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
      }
      if (res.status !== 429 && res.status < 500) throw Object.assign(new Error(`${res.status}`), { fatal: true });
      last = new Error(`${res.status}`);
    } catch (e) {
      if (e.fatal) throw e;
      last = e;
    }
    await sleep(2000 * (attempt + 1));
  }
  throw last;
}

// ---------- searching ----------

function allowedCommonsLicence(meta) {
  const code = String(meta.License?.value || '').toLowerCase();
  const short = plain(meta.LicenseShortName?.value);
  if (/^cc-by-\d/.test(code)) return { name: `CC BY ${code.replace('cc-by-', '')}`, url: meta.LicenseUrl?.value || `https://creativecommons.org/licenses/by/${code.replace('cc-by-', '')}/` };
  if (code === 'cc0' || /^cc0/i.test(short)) return { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  if (/^pd/.test(code) || /^public domain$/i.test(short)) return { name: 'Public Domain', url: meta.LicenseUrl?.value || 'https://creativecommons.org/publicdomain/mark/1.0/' };
  return null;
}

// Wikimedia asks for one request at a time: searches queue here, half a second apart.
let commonsQueue = Promise.resolve();
function searchCommons(query) {
  const run = commonsQueue.then(() => searchCommonsNow(query));
  // after a refusal (busy or 429), give Commons a rest; the search goes to Openverse instead
  commonsQueue = run.then(() => sleep(600), () => sleep(5000));
  return run;
}

async function searchCommonsNow(query) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', maxlag: '5', generator: 'search', gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`, gsrlimit: '40', prop: 'imageinfo',
    iiprop: 'url|size|extmetadata|mime', iiurlwidth: '960',
    iiextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Artist|Categories|ImageDescription',
  });
  const data = await get(`https://commons.wikimedia.org/w/api.php?${params}`, { tries: 1 });
  const pages = Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index);
  const out = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !/jpeg|png|webp|tiff/.test(info.mime)) continue;
    const meta = info.extmetadata || {};
    const licence = allowedCommonsLicence(meta);
    if (!licence) continue;
    out.push({
      source: 'commons',
      title: p.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '),
      creator: plain(meta.Artist?.value).slice(0, 120) || 'unknown',
      licence: licence.name, license_url: licence.url,
      landing: info.descriptionurl, url: info.thumburl || info.url,
      width: info.width, height: info.height,
      about: `${plain(meta.Categories?.value)} ${plain(meta.ImageDescription?.value).slice(0, 400)}`,
      check: false,
    });
  }
  return out;
}

async function searchOpenverse(query) {
  const params = new URLSearchParams({ q: query, license: 'cc0,pdm,by', page_size: '20', mature: 'false' });
  const data = await get(`https://api.openverse.org/v1/images/?${params}`, { tries: 3 });
  return (data.results || []).filter((r) => PHOTO_SOURCES.has(r.source)).map((r) => ({
    source: r.source === 'wikimedia' ? 'commons' : r.source,
    title: String(r.title || 'Untitled').trim(), creator: String(r.creator || 'unknown').trim(),
    licence: r.license === 'by' ? `CC BY ${r.license_version}` : r.license === 'cc0' ? 'CC0 1.0' : 'Public Domain',
    license_url: r.license_url, license: r.license, license_version: r.license_version,
    landing: r.foreign_landing_url, url: r.url, width: r.width, height: r.height,
    about: (r.tags || []).map((t) => t.name).join(' '), check: true,
  }));
}

/** The best photos for a search, safest and most on-topic first. */
async function search(query, count, exclude = new Set()) {
  const want = words(query).filter((w) => !STOP.has(w));
  // Most of the search's words must be in the photo's title, categories or tags:
  // all of them for a one- or two-word search, all but one for a longer one.
  const need = want.length <= 2 ? want.length : want.length - 1;
  const seen = new Set();
  const rank = (found, offset) => found
    .map((c, i) => ({ c, i: i + offset }))
    .filter(({ c }) => usable(c, query) && !exclude.has(c.landing) && !seen.has(c.landing))
    .map(({ c, i }) => {
      const text = new Set(words(`${c.title} ${c.about}`));
      const hits = want.filter((w) => text.has(w) || text.has(`${w}s`) || text.has(`${w}es`) || text.has(w.replace(/e?s$/, ''))).length;
      const inTitle = want.filter((w) => words(c.title).some((t) => t.startsWith(w.replace(/e?s$/, '')))).length;
      return { c, hits, score: hits * 3 + inTitle * 2 - i * 0.1 };
    })
    .filter(({ hits }) => hits >= need)
    .filter(({ c }) => seen.add(c.landing));
  let ranked = [];
  try { ranked = rank(await searchCommons(query), 0); } catch (e) { console.log(`  commons failed for "${query}": ${e.message}`); }
  await sleep(400);
  if (ranked.length < Math.min(count, 4)) { // saves the Openverse daily allowance
    try { ranked = ranked.concat(rank(await searchOpenverse(query), 20)); } catch (e) { console.log(`  openverse failed for "${query}": ${e.message}`); }
    await sleep(700);
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, count).map(({ c }) => c);
}

function usable(c, query) {
  if (!c.url || !c.width || c.width < 640) return false;
  const ratio = c.width / c.height;
  if (ratio < 0.6 || ratio > 2.4) return false;
  const text = `${c.title} ${c.about}`;
  if (UNSAFE.test(text)) return false;
  const m = text.match(new RegExp(NOT_PHOTO.source, 'gi')) || [];
  return m.every((w) => new RegExp(`\\b${w}`, 'i').test(query));
}

// ---------- licences on the photo's own page (Flickr and others) ----------

const PAGE_LICENCE = {
  by: (v) => new RegExp(`creativecommons\\.org/licenses/by/${String(v).replace('.', '\\.')}|\\bCC[- ]BY(?:[- ]${String(v).replace('.', '\\.')})?\\b(?![- ](?:NC|SA|ND))`, 'i'),
  cc0: () => /creativecommons\.org\/publicdomain\/zero|\bCC0\b/i,
  pdm: () => /creativecommons\.org\/publicdomain\/mark|public domain|no known copyright/i,
};

async function confirmOnPage(c) {
  const rule = PAGE_LICENCE[c.license];
  if (!rule) throw new Error(`licence ${c.license} not allowed`);
  const page = await get(c.landing, { as: 'text', ua: BROWSER_UA, tries: 2 });
  if (!rule(c.license_version || '').test(page)) throw new Error('licence not shown on its page');
  if (c.license === 'by' && /\bCC[- ]BY[- ](?:NC|SA|ND)\b|licenses\/by-(?:nc|sa|nd)/i.test(page) && !/licenses\/by\/\d/i.test(page)) throw new Error('page shows a stricter licence');
}

// ---------- drafts ----------

const draftCache = new Map();
function findDraft(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { const hit = findDraft(full, name); if (hit) return hit; } else if (entry.name === name) return full;
  }
  return null;
}
function openDraft(topic) {
  if (draftCache.has(topic)) return draftCache.get(topic);
  const file = findDraft(DRAFTS, `${topic}.json`);
  if (!file) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const draft = { topic, file, raw, json: JSON.parse(raw) };
  draftCache.set(topic, draft);
  return draft;
}
function saveDraft(draft) {
  const lesson = draft.json.generated.lesson;
  const prune = (o, k) => { if (o && Array.isArray(o[k]) && !o[k].length) delete o[k]; };
  (lesson.chunks || []).forEach((c) => prune(c, 'illustrations'));
  (lesson.activities || []).forEach((a) => prune(a, 'illustrations'));
  prune(lesson, 'story_illustrations'); prune(lesson, 'home_illustrations');
  let text = `${JSON.stringify(draft.json, null, 2)}${draft.raw.endsWith('\n') ? '\n' : ''}`;
  if (draft.raw.includes('\r\n')) text = text.replace(/\n/g, '\r\n');
  fs.writeFileSync(draft.file, text);
}

/** The picture list a target points at, created if missing. */
function listFor(lesson, target, create = true) {
  if (target.chunk) {
    const want = target.chunk.trim().toLowerCase();
    const chunk = (lesson.chunks || []).find((c) => String(c.heading).trim().toLowerCase() === want);
    if (!chunk) throw new Error(`no page headed "${target.chunk}"`);
    return create ? (chunk.illustrations ||= []) : chunk.illustrations || [];
  }
  const holder = target.story ? [lesson, 'story_illustrations'] : target.home ? [lesson, 'home_illustrations']
    : Number.isInteger(target.activity) ? [lesson.activities?.[target.activity], 'illustrations'] : null;
  if (!holder || !holder[0]) throw new Error(`unknown target ${JSON.stringify(target)}`);
  return create ? (holder[0][holder[1]] ||= []) : holder[0][holder[1]] || [];
}

/** Every picture list in a lesson, with where it is. */
function allLists(lesson) {
  const out = [];
  for (const c of lesson.chunks || []) if (c.illustrations) out.push({ target: { chunk: c.heading }, list: c.illustrations });
  if (lesson.story_illustrations) out.push({ target: { story: true }, list: lesson.story_illustrations });
  (lesson.activities || []).forEach((a, i) => a.illustrations && out.push({ target: { activity: i }, list: a.illustrations }));
  if (lesson.home_illustrations) out.push({ target: { home: true }, list: lesson.home_illustrations });
  return out;
}

/** Downloads, checks and shrinks a photo, then adds it to the draft (in memory). */
async function attach({ topic, name, candidate: c, caption, draft, target, alt }) {
  if (c.check) await confirmOnPage(c);
  const input = await get(c.url, { as: 'buf', tries: 3 });
  const meta = await sharp(input).metadata();
  if (!meta.width || meta.width < 500) throw new Error('picture too small');
  const rel = `lesson-images/k12/${topic}/photos/${name}.webp`;
  const out = path.join(PUBLIC, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  shrink: for (const width of [800, 680, 560]) {
    for (const quality of [68, 58, 48]) {
      await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(out);
      if (fs.statSync(out).size < 90 * 1024) break shrink;
    }
  }
  const photo = {
    image_url: `/${rel}`,
    alt: alt || `Photo: ${caption}`,
    caption,
    credit: `“${c.title.slice(0, 120)}” by ${c.creator}, ${c.licence}`,
    credit_url: c.landing,
    license_url: c.license_url,
    type: 'photo',
  };
  const list = listFor(draft.json.generated.lesson, target);
  const at = list.findIndex((p) => p.image_url === photo.image_url);
  if (at >= 0) list[at] = photo; else list.push(photo);
  return photo;
}

// ---------- manifest and review folder ----------

function loadManifest() {
  return fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { next: 1, photos: {} };
}
function saveManifest(m) { fs.writeFileSync(MANIFEST, `${JSON.stringify(m, null, 1)}\n`); }
function nextId(m) { const id = `P${String(m.next).padStart(4, '0')}`; m.next += 1; return id; }
const reviewName = (id, entry) => `${id}_${entry.topic}_${path.basename(entry.image_url, '.webp')}.webp`;
function copyForReview(id, entry) {
  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  for (const f of fs.readdirSync(REVIEW_DIR)) if (f.startsWith(`${id}_`)) fs.rmSync(path.join(REVIEW_DIR, f));
  fs.copyFileSync(path.join(PUBLIC, entry.image_url.slice(1)), path.join(REVIEW_DIR, reviewName(id, entry)));
}

module.exports = {
  FRONTEND, DRAFTS, PUBLIC, REVIEW_DIR, words, slug, plain, search, attach, openDraft, saveDraft,
  listFor, allLists, findDraft, loadManifest, saveManifest, nextId, copyForReview, reviewName,
};
