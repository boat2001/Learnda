// Step 2 of adding real photos to lessons: add the photos picked by eye.
//
// For each pick it:
//   1. reads the photo's record from Openverse and refuses any licence other
//      than CC BY, CC0 or public domain;
//   2. confirms that licence on the photo's own page (Flickr, Wikimedia,
//      iNaturalist…), because the Openverse index can be out of date;
//   3. downloads it and re-encodes it as WebP, 800px wide and under 100 KB,
//      into public/lesson-images/k12/<topic>/photos/<name>.webp;
//   4. adds it, with alt text, caption and full credit, to the lesson draft:
//      after the page's drawing on a school page, or into a KG picture stack.
// Re-running replaces a photo with the same file name rather than adding it twice.
//
// Usage (from frontend/): node scripts/lesson-images/photos/add.cjs <picks.json>
// picks.json: [{ "topic": "b3_history_2_4_1", "candidates": "<dir with candidates.json>", "id": "A4",
//               "name": "elmina-castle", "alt": "…", "caption": "…" }]
// The target page comes from the candidate (set in search.cjs's plan); a pick may override it with "target".
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const FRONTEND = path.join(__dirname, '..', '..', '..');
const DRAFTS = path.join(FRONTEND, '..', 'backend', 'content-drafts', 'k12');
const PUBLIC = path.join(FRONTEND, 'public');
const UA = 'learnda-content-tool';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const LICENCES = {
  by: (v) => ({ name: `CC BY ${v}`, page: new RegExp(`creativecommons\\.org/licenses/by/${v.replace('.', '\\.')}|\\bCC[- ]BY(?:[- ]${v.replace('.', '\\.')})?\\b(?![- ](?:NC|SA|ND))`, 'i') }),
  cc0: () => ({ name: 'CC0 1.0', page: /creativecommons\.org\/publicdomain\/zero|\bCC0\b/i }),
  pdm: () => ({ name: 'Public Domain', page: /creativecommons\.org\/publicdomain\/mark|public domain|no known copyright/i }),
};

const findDraft = (dir, name) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { const hit = findDraft(full, name); if (hit) return hit; } else if (entry.name === name) return full;
  }
  return null;
};

async function get(url, { as = 'json', ua = UA } = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': ua }, redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  if (as === 'json') return res.json();
  if (as === 'text') return res.text();
  return Buffer.from(await res.arrayBuffer());
}

/** Where on the lesson the photo goes, and the list it joins. */
function listFor(lesson, target) {
  if (target.chunk) {
    const want = target.chunk.trim().toLowerCase();
    const chunk = (lesson.chunks || []).find((c) => String(c.heading).trim().toLowerCase() === want);
    if (!chunk) throw new Error(`no page headed "${target.chunk}"`);
    return (chunk.illustrations ||= []);
  }
  if (target.story) return (lesson.story_illustrations ||= []);
  if (target.home) return (lesson.home_illustrations ||= []);
  if (Number.isInteger(target.activity)) {
    const activity = lesson.activities?.[target.activity];
    if (!activity) throw new Error(`no activity ${target.activity}`);
    return (activity.illustrations ||= []);
  }
  throw new Error(`unknown target ${JSON.stringify(target)}`);
}

(async () => {
  const picks = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const drafts = new Map(); // topic -> { file, raw, json }
  const failures = [];
  for (const pick of picks) {
    const label = `${pick.topic} ${pick.id} (${pick.name})`;
    try {
      if (!/^[a-z0-9-]+$/.test(pick.name)) throw new Error('name must be kebab-case');
      if (!pick.alt || !pick.caption) throw new Error('alt and caption are required');
      const candidate = JSON.parse(fs.readFileSync(path.join(pick.candidates, 'candidates.json'), 'utf8'))[pick.id];
      if (!candidate) throw new Error('no such candidate');
      const target = pick.target || candidate.target;

      // 1. the licence, from Openverse
      const record = await get(`https://api.openverse.org/v1/images/${candidate.openverse_id}/`);
      const rule = LICENCES[record.license];
      if (!rule) throw new Error(`licence ${record.license} ${record.license_version} is not allowed`);
      const licence = rule(record.license_version || '');
      // 2. the licence, on the photo's own page
      const page = await get(record.foreign_landing_url, { as: 'text', ua: BROWSER_UA });
      if (!licence.page.test(page)) throw new Error(`could not confirm ${licence.name} on ${record.foreign_landing_url}`);
      if (/\bCC[- ]BY[- ](?:NC|SA|ND)\b|licenses\/by-(?:nc|sa|nd)/i.test(page) && record.license === 'by' && !/licenses\/by\/\d/i.test(page)) {
        throw new Error(`the page shows a more restrictive licence: ${record.foreign_landing_url}`);
      }

      // 3. the file
      const rel = `lesson-images/k12/${pick.topic}/photos/${pick.name}.webp`;
      const out = path.join(PUBLIC, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const input = await get(record.url, { as: 'buf' });
      // Shrink until it is under 100 KB: lower quality first, then a narrower picture.
      shrink: for (const width of [800, 680, 560]) {
        for (const quality of [70, 60, 50]) {
          await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(out);
          if (fs.statSync(out).size < 100 * 1024) break shrink;
        }
      }

      // 4. the draft
      if (!drafts.has(pick.topic)) {
        const file = findDraft(DRAFTS, `${pick.topic}.json`);
        if (!file) throw new Error('draft not found');
        const raw = fs.readFileSync(file, 'utf8');
        drafts.set(pick.topic, { file, raw, json: JSON.parse(raw) });
      }
      const { json } = drafts.get(pick.topic);
      const list = listFor(json.generated.lesson, target);
      const photo = {
        image_url: `/${rel}`,
        alt: pick.alt,
        caption: pick.caption,
        credit: `“${String(record.title || 'Untitled').trim()}” by ${String(record.creator || 'unknown').trim()}, ${licence.name}`,
        credit_url: record.foreign_landing_url,
        license_url: record.license_url,
        type: 'photo',
      };
      const at = list.findIndex((p) => p.image_url === photo.image_url);
      if (at >= 0) list[at] = photo; else list.push(photo);
      console.log(`ok   ${label}: ${Math.round(fs.statSync(out).size / 1024)} KB, ${licence.name}`);
    } catch (error) {
      failures.push(label);
      console.log(`SKIP ${label}: ${error.message}`);
    }
  }
  for (const { file, raw, json } of drafts.values()) {
    fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}${raw.endsWith('\n') ? '\n' : ''}`);
  }
  console.log(`\n${picks.length - failures.length} added, ${failures.length} skipped.`);
  if (failures.length) process.exitCode = 1;
})();
