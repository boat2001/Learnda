// Acts on the review: takes photos out of lessons, or swaps them for better ones.
// IDs are the P0001… numbers at the start of each file in the review folder.
//
// Usage (from frontend/):
//   node scripts/lesson-images/photos/fix.cjs remove P0012 P0040 …      take them out of their lessons
//   node scripts/lesson-images/photos/fix.cjs swap P0012 P0040 …        use the next spare photo instead
//   node scripts/lesson-images/photos/fix.cjs search P0012 "new words"  search again with other words
//   node scripts/lesson-images/photos/fix.cjs caption P0012 "New caption"
// Swapped photos keep their ID, and the review folder copy is replaced.
const fs = require('fs');
const path = require('path');
const lib = require('./lib.cjs');

const [command, ...args] = process.argv.slice(2);
const manifest = lib.loadManifest();

function entryFor(id) {
  const entry = manifest.photos[String(id).toUpperCase()];
  if (!entry) throw new Error(`${id}: no such photo`);
  if (entry.status === 'removed') throw new Error(`${id}: already removed`);
  return entry;
}

function takeOff(entry) {
  const draft = lib.openDraft(entry.topic);
  const list = lib.listFor(draft.json.generated.lesson, entry.target, false);
  const at = list.findIndex((p) => p.image_url === entry.image_url);
  if (at >= 0) list.splice(at, 1);
  const file = path.join(lib.PUBLIC, entry.image_url.slice(1));
  if (fs.existsSync(file)) fs.rmSync(file);
  return draft;
}

function dropReviewCopy(id) {
  if (!fs.existsSync(lib.REVIEW_DIR)) return;
  for (const f of fs.readdirSync(lib.REVIEW_DIR)) if (f.startsWith(`${id}_`)) fs.rmSync(path.join(lib.REVIEW_DIR, f));
}

async function replace(entry, candidates) {
  const draft = takeOff(entry);
  if (entry.status === 'live') (entry.rejected ||= []).push(entry.source);
  const name = path.basename(entry.image_url, '.webp');
  const used = new Set(lib.allLists(draft.json.generated.lesson).flatMap((x) => x.list).map((p) => p.credit_url));
  for (const [n, candidate] of candidates.entries()) {
    if (used.has(candidate.landing)) continue;
    try {
      const photo = await lib.attach({ topic: entry.topic, name, candidate, caption: entry.caption, draft, target: entry.target });
      Object.assign(entry, { image_url: photo.image_url, credit: photo.credit, source: candidate.landing, spares: candidates.slice(n + 1), status: 'live' });
      lib.saveDraft(draft);
      lib.copyForReview(entry.id, entry);
      return true;
    } catch (e) { console.log(`  passed over ${candidate.landing} (${e.message})`); }
  }
  // nothing better: the old photo stays out of the lesson
  entry.status = 'removed';
  lib.saveDraft(draft);
  dropReviewCopy(entry.id);
  return false;
}

(async () => {
  if (command === 'remove') {
    for (const id of args) {
      const entry = entryFor(id);
      lib.saveDraft(takeOff(entry));
      entry.status = 'removed';
      dropReviewCopy(entry.id);
      console.log(`${entry.id} removed from ${entry.topic}`);
    }
  } else if (command === 'swap') {
    for (const id of args) {
      const entry = entryFor(id);
      const ok = await replace(entry, entry.spares || []);
      console.log(ok ? `${entry.id} swapped: ${entry.credit}` : `${entry.id}: no spare worked, so it was removed. Try: fix.cjs search ${entry.id} "other words"`);
    }
  } else if (command === 'search') {
    const [id, query] = args;
    if (!query) throw new Error('Usage: fix.cjs search P0012 "new words"');
    const entry = entryFor(id);
    const found = await lib.search(query, 4, new Set(entry.rejected || []));
    entry.query = query;
    const ok = await replace(entry, found);
    console.log(ok ? `${entry.id} replaced: ${entry.credit}` : `${entry.id}: nothing found for "${query}", so it was removed`);
  } else if (command === 'caption') {
    const [id, caption] = args;
    if (!caption) throw new Error('Usage: fix.cjs caption P0012 "New caption"');
    const entry = entryFor(id);
    const draft = lib.openDraft(entry.topic);
    const photo = lib.listFor(draft.json.generated.lesson, entry.target, false).find((p) => p.image_url === entry.image_url);
    if (!photo) throw new Error(`${id}: not found in its lesson`);
    Object.assign(photo, { caption, alt: `Photo: ${caption}` });
    entry.caption = caption;
    lib.saveDraft(draft);
    console.log(`${entry.id} caption: ${caption}`);
  } else {
    throw new Error('Usage: fix.cjs remove|swap|search|caption …');
  }
  lib.saveManifest(manifest);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
