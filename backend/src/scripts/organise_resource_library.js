const fs = require('fs');
const path = require('path');
const { describeResource, organisedPath } = require('../services/resourceLibraryMetadata');

const ROOT = path.resolve(__dirname, '../../resource-library');
const CATALOG = path.resolve(__dirname, '../data/resource_catalog.json');
const MANIFEST = path.join(ROOT, 'manifest.json');
const AUDIT = path.join(ROOT, 'audit-report.json');
const TEMP = path.resolve(__dirname, '../../tmp/resource-audit');

function withinLibrary(relative) {
  const target = path.resolve(ROOT, relative);
  if (!relative || target === ROOT || !target.startsWith(`${ROOT}${path.sep}`)) throw new Error(`Path outside resource library: ${relative}`);
  return target;
}

function writeJson(filename, value) {
  fs.writeFileSync(`${filename}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(`${filename}.tmp`, filename);
}

function main() {
  const apply = process.argv.includes('--apply');
  const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const audit = JSON.parse(fs.readFileSync(AUDIT, 'utf8'));
  const covers = JSON.parse(fs.readFileSync(path.join(TEMP, 'cover-text.json'), 'utf8'));
  const overrides = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata-overrides.json'), 'utf8'));
  const byId = new Map(catalog.items.map((item) => [item.id, item]));
  const byHash = new Map(audit.files.map((item) => [item.sha256, item]));
  const groups = new Map();
  for (const record of manifest.items) {
    if (!['available', 'quarantined'].includes(record.status)) continue;
    if (!groups.has(record.sha256)) groups.set(record.sha256, []);
    groups.get(record.sha256).push(record);
  }
  const plans = [];
  const used = new Map();
  const currentOwners = new Map(manifest.items.filter((item) => item.sha256 && item.local_path)
    .map((item) => [item.local_path.toLowerCase(), item.sha256]));
  const now = new Date().toISOString();
  for (const [hash, entries] of groups) {
    const check = byHash.get(hash);
    if (!check) throw new Error(`Run the PDF audit before organising ${hash}`);
    const candidates = entries.map((entry) => byId.get(entry.id)).filter(Boolean);
    candidates.sort((a, b) => {
      const score = (item) => (/NaCCA|Ministry|WAEC Ghana/.test(item.publisher) ? 1000 : 0) + (item.original_title || item.title).length;
      return score(b) - score(a) || a.id.localeCompare(b.id);
    });
    const primary = candidates[0];
    if (!primary) throw new Error(`Catalogue entry missing for ${hash}`);
    const override = overrides[hash];
    if (override) Object.assign(primary, override);
    const info = describeResource(primary, covers[hash] || '');
    let target = check.status === 'valid' ? organisedPath(primary, hash, covers[hash] || '') : `quarantine/${info.file_name}`;
    if ((used.has(target.toLowerCase()) && used.get(target.toLowerCase()) !== hash)
      || (currentOwners.has(target.toLowerCase()) && currentOwners.get(target.toLowerCase()) !== hash)) {
      target = target.replace(/\.pdf$/, ` - ${hash.slice(0, 8)}.pdf`);
    }
    used.set(target.toLowerCase(), hash);
    const sources = [...new Set(entries.map((entry) => entry.local_path))];
    if (sources.length !== 1) throw new Error(`Multiple physical paths for the same PDF: ${hash}`);
    const previousPath = sources[0];
    // Validate both absolute paths before every Windows file move.
    const from = withinLibrary(previousPath);
    const to = withinLibrary(target);
    const exists = fs.existsSync(from);
    if (!exists && !fs.existsSync(to)) throw new Error(`Missing PDF: ${previousPath}`);
    if (from !== to && exists && fs.existsSync(to)) throw new Error(`Destination already exists: ${target}`);
    plans.push({ sha256: hash, from: previousPath, to: target, category: info.category,
      status: check.status === 'valid' ? 'available' : 'quarantined', title: info.title });
    for (const entry of entries) {
      const item = byId.get(entry.id);
      if (!item) continue;
      item.original_title ||= item.title;
      item.original_category ||= item.category;
      item.original_class_levels ||= item.class_levels;
      item.original_subject_slug ||= item.subject_slug;
      if (override) Object.assign(item, override);
      Object.assign(item, { title: info.title, category: info.category, class_levels: info.class_levels,
        level: info.class_levels[0], year: info.year, exam_series: info.exam_series,
        file_name: path.posix.basename(target), audited_at: now });
      entry.original_title ||= entry.title;
      Object.assign(entry, { title: info.title, category: info.category, class_levels: info.class_levels,
        year: info.year, local_path: target, file_name: path.posix.basename(target),
        subject: primary.course, subject_slug: primary.subject_slug,
        status: check.status === 'valid' ? 'available' : 'quarantined',
        audit: { checked_at: audit.audited_at, pages: check.pages || 0, checksum_verified: check.status === 'valid',
          needs_visual_review: Boolean(check.needs_visual_review), ...(check.error ? { error: check.error } : {}) } });
    }
    check.local_path = target;
    check.title = info.title;
    check.category = info.category;
  }
  const summary = { organised_at: now, apply, unique_pdfs: plans.length,
    renamed: plans.filter((plan) => plan.from !== plan.to).length,
    quarantined: plans.filter((plan) => plan.status === 'quarantined').length,
    categories: plans.reduce((counts, plan) => { counts[plan.category] = (counts[plan.category] || 0) + 1; return counts; }, {}),
    moves: plans };
  console.log(JSON.stringify({ ...summary, moves: plans.slice(0, 7) }, null, 2));
  if (!apply) return;
  fs.mkdirSync(TEMP, { recursive: true });
  for (const [label, filename] of [['catalogue', CATALOG], ['manifest', MANIFEST]]) {
    const backup = path.join(TEMP, `before-organisation-${label}.json`);
    if (!fs.existsSync(backup)) fs.copyFileSync(filename, backup);
  }
  writeJson(path.join(ROOT, 'organisation-report.json'), summary);
  for (const plan of plans) {
    const from = withinLibrary(plan.from);
    const to = withinLibrary(plan.to);
    if (from !== to && fs.existsSync(from)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
    }
  }
  manifest.organised_at = now;
  writeJson(CATALOG, catalog);
  writeJson(MANIFEST, manifest);
  writeJson(AUDIT, audit);
  const oldFlatFolder = withinLibrary('files');
  if (fs.existsSync(oldFlatFolder) && fs.readdirSync(oldFlatFolder).length === 0) fs.rmdirSync(oldFlatFolder);
}

if (require.main === module) main();
module.exports = { withinLibrary };
