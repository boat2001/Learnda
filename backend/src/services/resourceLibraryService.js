const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../resource-library');
const MANIFEST = path.join(ROOT, 'manifest.json');
let modified = null;
let records = new Map();

function getLibraryIndex() {
  try {
    const stamp = fs.statSync(MANIFEST).mtimeMs;
    if (stamp !== modified) {
      const data = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
      records = new Map(data.items.filter((item) => item.status === 'available').map((item) => [item.id, item]));
      modified = stamp;
    }
    return records;
  } catch { return new Map(); }
}

function getLibraryFile(id) {
  const record = getLibraryIndex().get(id);
  if (!record || typeof record.local_path !== 'string' || record.local_path.includes('\\')
    || record.local_path.split('/').some((segment) => segment === '..' || segment === '.' || !segment)
    || !/\.pdf$/i.test(record.local_path)) return null;
  const absolutePath = path.resolve(ROOT, record.local_path);
  if (!absolutePath.startsWith(`${ROOT}${path.sep}`)) return null;
  if (!fs.existsSync(absolutePath)) return null;
  return { ...record, absolutePath };
}

module.exports = { getLibraryIndex, getLibraryFile };
