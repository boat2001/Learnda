// Builds the review page: every photo in every lesson, by class and lesson, with its ID.
// Photos added by hand earlier (add.cjs) get an ID too, so all are reviewed the same way.
// Writes index.html and photos.csv into the review folder (Documents/learnda-photo-review).
// On the page, tap the photos that are not good; the IDs gather at the top to copy.
//
// Usage (from frontend/): node scripts/lesson-images/photos/review.cjs
const fs = require('fs');
const path = require('path');
const lib = require('./lib.cjs');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const where = (t) => (t.chunk ? `page “${t.chunk}”` : t.story ? 'story' : t.home ? 'try it at home' : `activity ${t.activity + 1}`);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('_') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []));
const CLASS_ORDER = ['kg1', 'kg2', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'jhs1', 'jhs2', 'jhs3', 'shs1', 'shs2', 'shs3'];

fs.mkdirSync(lib.REVIEW_DIR, { recursive: true });
const manifest = lib.loadManifest();
const byUrl = new Map(Object.values(manifest.photos).filter((p) => p.status === 'live').map((p) => [p.image_url, p]));
const lessons = [];
for (const file of walk(lib.DRAFTS)) {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lesson = json.generated?.lesson;
  if (!lesson) continue;
  const photos = [];
  for (const { target, list } of lib.allLists(lesson)) {
    for (const p of list) {
      if (p.type !== 'photo') continue;
      let entry = byUrl.get(p.image_url);
      if (!entry) { // added by hand before: give it an ID
        const id = lib.nextId(manifest);
        entry = manifest.photos[id] = { id, topic: json.topic_id, caption: p.caption, query: null, target, image_url: p.image_url, credit: p.credit, source: p.credit_url, spares: [], status: 'live' };
        byUrl.set(p.image_url, entry);
      }
      if (!fs.existsSync(path.join(lib.PUBLIC, p.image_url.slice(1)))) { console.log(`missing file: ${p.image_url}`); continue; }
      lib.copyForReview(entry.id, entry);
      photos.push({ ...entry, caption: p.caption, credit: p.credit, credit_url: p.credit_url, where: where(target) });
    }
  }
  if (photos.length) lessons.push({ topic: json.topic_id, title: lesson.title, cls: json.topic_id.split('_')[0], photos });
}
lib.saveManifest(manifest);
lessons.sort((a, b) => CLASS_ORDER.indexOf(a.cls) - CLASS_ORDER.indexOf(b.cls) || a.topic.localeCompare(b.topic, 'en', { numeric: true }));

const total = lessons.reduce((n, l) => n + l.photos.length, 0);
const classes = [...new Set(lessons.map((l) => l.cls))];
const card = (p) => `<label class="card" data-id="${p.id}"><input type="checkbox" value="${p.id}">
<img loading="lazy" src="${esc(lib.reviewName(p.id, p))}" alt="${esc(p.caption)}">
<b>${p.id}</b> <span class="cap">${esc(p.caption)}</span><small>${esc(p.where)} · <a href="${esc(p.credit_url)}" target="_blank" rel="noopener">source</a></small></label>`;
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Learnda photo review</title><style>
body{font:15px/1.4 system-ui,sans-serif;margin:0;background:#f6f3ec;color:#1d2433}
header{position:sticky;top:0;z-index:2;background:#1f3049;color:#fff;padding:10px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
header h1{font-size:17px;margin:0 12px 0 0}header nav a{color:#cfe0ff;margin-right:8px}
#picked{flex:1 1 260px;min-height:1.4em;font-family:monospace;background:#0f1b2d;padding:6px 8px;border-radius:6px;word-break:break-word}
button{font:inherit;padding:6px 12px;border-radius:6px;border:0;cursor:pointer}
main{padding:8px 16px 80px}h2{margin:28px 0 4px;border-bottom:2px solid #1f3049}h3{margin:16px 0 6px;font-size:15px}h3 small{color:#667;font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.card{display:block;background:#fff;border-radius:10px;padding:6px;border:3px solid transparent;cursor:pointer}
.card input{display:none}.card img{width:100%;height:150px;object-fit:cover;border-radius:6px;display:block;margin-bottom:4px}
.card small{display:block;color:#667}.card:has(input:checked){border-color:#d3302f;background:#ffe9e7}
.card:has(input:checked) img{opacity:.55}
</style></head><body>
<header><h1>${total} photos in ${lessons.length} lessons</h1>
<nav>${classes.map((c) => `<a href="#${c}">${c.toUpperCase()}</a>`).join('')}</nav>
<div id="picked" title="Photos you marked as not good"></div><button id="copy">Copy IDs</button><button id="clear">Clear</button></header>
<main><p>Tap every photo that is not good for us. Its ID is added at the top. When you are done, press <b>Copy IDs</b> and send them, saying for each whether to take it out or replace it (or just send them all to be replaced). Your choices are kept if you close this page.</p>
${classes.map((c) => `<h2 id="${c}">${c.toUpperCase()}</h2>${lessons.filter((l) => l.cls === c).map((l) => `<h3>${esc(l.title)} <small>${l.topic}</small></h3><div class="grid">${l.photos.map(card).join('')}</div>`).join('')}`).join('\n')}
</main><script>
const KEY='learnda-photo-review';const boxes=[...document.querySelectorAll('.card input')];
const saved=new Set(JSON.parse(localStorage.getItem(KEY)||'[]'));boxes.forEach(b=>b.checked=saved.has(b.value));
const show=()=>{const ids=boxes.filter(b=>b.checked).map(b=>b.value);localStorage.setItem(KEY,JSON.stringify(ids));document.getElementById('picked').textContent=ids.length?ids.join(' '):'No photos marked yet';};
boxes.forEach(b=>b.addEventListener('change',show));show();
document.getElementById('copy').onclick=()=>navigator.clipboard.writeText(document.getElementById('picked').textContent);
document.getElementById('clear').onclick=()=>{if(confirm('Clear all marks?')){boxes.forEach(b=>b.checked=false);show();}};
</script></body></html>`;
fs.writeFileSync(path.join(lib.REVIEW_DIR, 'index.html'), html);
const csv = ['id,class,topic,lesson,where,caption,credit,source'].concat(lessons.flatMap((l) => l.photos.map((p) => [p.id, l.cls, l.topic, l.title, p.where, p.caption, p.credit, p.credit_url].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))));
fs.writeFileSync(path.join(lib.REVIEW_DIR, 'photos.csv'), `${csv.join('\n')}\n`);
// copies of photos no longer in any lesson
const live = new Set(lessons.flatMap((l) => l.photos.map((p) => lib.reviewName(p.id, p))));
for (const f of fs.readdirSync(lib.REVIEW_DIR)) if (f.endsWith('.webp') && !live.has(f)) fs.rmSync(path.join(lib.REVIEW_DIR, f));
console.log(`${total} photos in ${lessons.length} lessons → ${path.join(lib.REVIEW_DIR, 'index.html')}`);
