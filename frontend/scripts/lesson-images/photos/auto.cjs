// Adds real photos to many lessons at once, without picking each one by eye.
// The photos are reviewed afterwards, all together, from a review folder.
//
// For each lesson in the plan it searches Wikimedia Commons, then Openverse
// if Commons had too few, keeps the best 4 photos for each search, and:
//   - attaches the first one whose licence is confirmed (CC BY, CC0 or public domain only)
//     to the lesson page whose words match the search best;
//   - keeps the other 3 as spares, so a photo rejected in review can be swapped at once;
//   - copies the photo into the review folder as <ID>_<topic>_<name>.webp;
//   - records everything in manifest.json (ID → lesson, page, photo, spares).
// It can be stopped and re-run: searches already in the manifest are skipped.
//
// Usage (from frontend/): node scripts/lesson-images/photos/auto.cjs <plan.txt> [more plans…] [--retry-misses]
// Searches that found nothing are remembered and skipped next time, unless --retry-misses.
// A plan has one lesson per line:  topic_id: Caption | Caption=search words | Caption@2
//   "Caption" is shown under the photo (and read aloud for KG to B6) and is also the search,
//   unless "=search words" is given. "@N" puts it on content page N (1 = first), or for KG
//   "@story", "@home" or "@aN" (activity N, from 0). Blank lines and lines starting with # are skipped.
// Then: node scripts/lesson-images/photos/review.cjs   (rebuilds the review page)
//       node scripts/lesson-images/photos/fix.cjs …     (removes or swaps photos after review)
const fs = require('fs');
const lib = require('./lib.cjs');

const RETRY = process.argv.includes('--retry-misses');
const plans = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!plans.length) throw new Error('Usage: auto.cjs <plan.txt> [more plans…]');

const KEEP = 4;
const WORKERS = 4; // lessons worked on at once

function parsePlan(file) {
  const lessons = [];
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([a-z0-9_]+)\s*:\s*(.+)$/);
    if (!m) { console.log(`plan line not understood: ${line}`); continue; }
    const slots = m[2].split('|').map((s) => s.trim()).filter(Boolean).map((s) => {
      const at = s.match(/@(\w+)\s*$/);
      const body = at ? s.slice(0, at.index).trim() : s;
      const [caption, query] = body.split('=').map((t) => t.trim());
      return { caption, query: query || caption, at: at ? at[1] : null };
    });
    lessons.push({ topic: m[1], slots });
  }
  return lessons;
}

/** The pages a photo can go on, each with its words, for matching searches to pages. */
function pagesOf(lesson) {
  if (lesson.chunks) {
    return lesson.chunks.map((c, i) => ({ i, c })).filter(({ c }) => !c.editorial_section)
      .map(({ c }) => ({ target: { chunk: c.heading }, words: lib.words(`${c.heading} ${c.heading} ${(c.paragraphs || []).join(' ')}`) }));
  }
  const pages = [{ target: { story: true }, words: lib.words(`${lesson.title} ${lesson.story_opening || ''} ${lesson.description || ''}`) }];
  (lesson.activities || []).forEach((a, i) => pages.push({ target: { activity: i }, words: lib.words(JSON.stringify(a)) }));
  return pages;
}

function chooseTarget(slot, pages, used) {
  if (slot.at) {
    if (slot.at === 'story') return { story: true };
    if (slot.at === 'home') return { home: true };
    if (/^a\d+$/.test(slot.at)) return { activity: Number(slot.at.slice(1)) };
    const page = pages.filter((p) => p.target.chunk)[Number(slot.at) - 1];
    if (page) return page.target;
  }
  const want = lib.words(`${slot.caption} ${slot.query}`).filter((w) => w.length > 2);
  let best = null;
  for (const [n, page] of pages.entries()) {
    const set = new Set(page.words);
    const hits = want.filter((w) => set.has(w) || set.has(`${w}s`) || set.has(w.replace(/s$/, ''))).length;
    // matching words count most; then pages with fewer photos so far; then earlier pages
    const score = hits * 10 - (used.get(n) || 0) * 6 - n * 0.1;
    if (!best || score > best.score) best = { score, n };
  }
  used.set(best.n, (used.get(best.n) || 0) + 1);
  return pages[best.n].target;
}

(async () => {
  const manifest = lib.loadManifest();
  const done = new Set(Object.values(manifest.photos).map((p) => `${p.topic}|${p.query}|${p.caption}`));
  manifest.misses ||= {};
  let added = 0, missed = 0;
  async function doLesson({ topic, slots }) {
    const draft = lib.openDraft(topic);
    if (!draft) { console.log(`${topic}: no draft`); return; }
    const lesson = draft.json.generated.lesson;
    const pages = pagesOf(lesson);
    const used = new Map();
    const names = new Set();
    const usedPhotos = new Set(lib.allLists(lesson).flatMap((x) => x.list).map((p) => p.credit_url).filter(Boolean));
    for (const slot of slots) {
      const key = `${topic}|${slot.query}|${slot.caption}`;
      if (done.has(key) || (manifest.misses[key] && !RETRY)) continue;
      const target = chooseTarget(slot, pages, used);
      let found = [];
      try { found = await lib.search(slot.query, KEEP + 4, usedPhotos); } catch (e) { console.log(`${topic}: search failed "${slot.query}": ${e.message}`); }
      let chosen = null; const spares = [];
      for (const candidate of found) {
        if (chosen) { if (spares.length < KEEP - 1) spares.push(candidate); continue; }
        let name = lib.slug(slot.caption);
        for (let k = 2; names.has(name); k++) name = `${lib.slug(slot.caption)}-${k}`;
        try {
          const photo = await lib.attach({ topic, name, candidate, caption: slot.caption, draft, target });
          names.add(name);
          chosen = { ...candidate, photo };
          usedPhotos.add(candidate.landing);
        } catch (e) { console.log(`  ${topic} "${slot.query}": passed over ${candidate.landing} (${e.message})`); }
      }
      if (!chosen) {
        missed++; manifest.misses[key] = { topic, caption: slot.caption, query: slot.query };
        lib.saveManifest(manifest); console.log(`MISS ${topic}: "${slot.query}"`); continue;
      }
      delete manifest.misses[key];
      const id = lib.nextId(manifest);
      manifest.photos[id] = { id, topic, caption: slot.caption, query: slot.query, target, image_url: chosen.photo.image_url, credit: chosen.photo.credit, source: chosen.landing, spares, status: 'live' };
      lib.copyForReview(id, manifest.photos[id]);
      lib.saveDraft(draft);
      lib.saveManifest(manifest);
      added++;
      console.log(`ok   ${id} ${topic}: ${slot.caption} ← ${chosen.title}`);
    }
  }
  const queue = plans.flatMap(parsePlan);
  const workers = Array.from({ length: WORKERS }, async () => {
    while (queue.length) {
      const next = queue.shift();
      try { await doLesson(next); } catch (e) { console.log(`${next.topic}: failed (${e.message})`); }
    }
  });
  await Promise.all(workers);
  console.log(`\n${added} photos added, ${missed} searches found nothing usable.`);
})();
