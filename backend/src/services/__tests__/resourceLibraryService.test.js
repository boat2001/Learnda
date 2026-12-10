const path = require('path');
const { getLibraryIndex, getLibraryFile } = require('../resourceLibraryService');
const manifest = require('../../../resource-library/manifest.json');

it('resolves every organised resource to its existing PDF inside the library', () => {
  const root = path.resolve(__dirname, '../../../resource-library');
  const index = getLibraryIndex();
  expect(index.size).toBeGreaterThan(1000);
  for (const record of index.values()) {
    const file = getLibraryFile(record.id);
    expect(file).not.toBeNull();
    expect(file.absolutePath.startsWith(`${root}${path.sep}`)).toBe(true);
    expect(path.basename(file.absolutePath)).toBe(record.file_name);
    expect(file.local_path).not.toMatch(/^files\/[a-f0-9]{64}/);
  }
});

it('never offers the damaged PDF or pending downloads', () => {
  const hidden = manifest.items.filter((record) => record.status !== 'available');
  expect(hidden.some((record) => record.status === 'quarantined')).toBe(true);
  for (const record of hidden) expect(getLibraryFile(record.id)).toBeNull();
});

it('keeps the visually confirmed Ga paper out of the Science subject', () => {
  const overrides = require('../../../resource-library/metadata-overrides.json');
  const catalog = require('../../data/resource_catalog.json').items;
  for (const [hash, correction] of Object.entries(overrides)) {
    const records = manifest.items.filter((record) => record.sha256 === hash);
    for (const record of records) {
      const item = catalog.find((item) => item.id === record.id);
      expect(item.subject_slug).toBe(correction.subject_slug);
      expect(item.course).toBe(correction.course);
    }
  }
});
