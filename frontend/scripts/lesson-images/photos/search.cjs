// Step 1 of adding real photos to lessons: find candidates to look at.
//
// For each lesson in the plan, searches Openverse for every picture place
// (a "slot") and writes one contact sheet: a row per slot, each photo
// numbered A1, A2, … B1, … so they can be checked by eye and picked.
// Only public domain, CC0 and CC BY results are searched.
//
// Usage (from frontend/): node scripts/lesson-images/photos/search.cjs <plan.json> <outDir>
// plan.json: [{ "topic": "b3_history_2_4_1", "slots": [
//   { "key": "A", "target": { "chunk": "Some forts and castles" }, "queries": ["Elmina Castle", "Cape Coast Castle"] } ] }]
// target is one of { chunk: heading } (school), { story: true }, { activity: index }, { home: true } (KG).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const [planFile, outDir] = process.argv.slice(2);
if (!planFile || !outDir) throw new Error('Usage: search.cjs <plan.json> <outDir>');
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const UA = 'learnda-content-tool';
const PER_ROW = 6, W = 240, H = 170, LABEL_W = 200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function get(url, as = 'json') {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return as === 'json' ? res.json() : Buffer.from(await res.arrayBuffer());
    if (res.status === 429) { await sleep(5000 * (attempt + 1)); continue; }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`rate limited: ${url}`);
}

(async () => {
  for (const lesson of plan) {
    const dir = path.join(outDir, lesson.topic);
    fs.mkdirSync(dir, { recursive: true });
    const candidates = {}, tiles = [];
    for (const [row, slot] of lesson.slots.entries()) {
      const seen = new Set(), found = [];
      for (const q of slot.queries) {
        if (found.length >= PER_ROW) break;
        try {
          const data = await get(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm,by&page_size=10&mature=false`);
          for (const r of data.results) {
            if (found.length >= PER_ROW) break;
            if (!seen.has(r.id) && r.width >= 640) { seen.add(r.id); found.push({ ...r, query: q }); }
          }
        } catch (e) { console.log(`  ${lesson.topic} ${slot.key}: search failed for "${q}": ${e.message}`); }
        await sleep(700);
      }
      // the row label
      tiles.push({ input: Buffer.from(`<svg width="${LABEL_W}" height="${H}"><rect width="${LABEL_W}" height="${H}" fill="#1f3049"/><text x="12" y="40" font-size="34" font-family="Arial" font-weight="700" fill="#fff">${slot.key}</text><text x="12" y="75" font-size="15" font-family="Arial" fill="#dde">${esc((slot.queries[0] || '').slice(0, 24))}</text></svg>`), left: 0, top: row * (H + 4) });
      for (const [i, r] of found.entries()) {
        const id = `${slot.key}${i + 1}`;
        candidates[id] = { id, openverse_id: r.id, title: r.title, creator: r.creator, license: r.license, license_version: r.license_version, source: r.source, landing: r.foreign_landing_url, width: r.width, height: r.height, query: r.query, target: slot.target };
        try {
          const img = await sharp(await get(`https://api.openverse.org/v1/images/${r.id}/thumb/`, 'buf')).resize(W, H, { fit: 'cover' }).toBuffer();
          const tag = Buffer.from(`<svg width="${W}" height="${H}"><rect width="52" height="30" fill="#000" opacity=".75"/><text x="26" y="22" font-size="19" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">${id}</text></svg>`);
          tiles.push({ input: await sharp(img).composite([{ input: tag }]).png().toBuffer(), left: LABEL_W + 4 + i * (W + 4), top: row * (H + 4) });
        } catch (e) { console.log(`  ${id}: no thumbnail (${e.message})`); }
        await sleep(200);
      }
    }
    fs.writeFileSync(path.join(dir, 'candidates.json'), `${JSON.stringify(candidates, null, 2)}\n`);
    await sharp({ create: { width: LABEL_W + 4 + PER_ROW * (W + 4), height: lesson.slots.length * (H + 4), channels: 3, background: '#ffffff' } })
      .composite(tiles).jpeg({ quality: 78 }).toFile(path.join(dir, 'sheet.jpg'));
    console.log(lesson.topic, Object.keys(candidates).length, 'candidates');
  }
})();
