const fs = require('fs');
const os = require('os');
const path = require('path');
const { findDownload, isPdf, filePath } = require('../download_resource_library');

it('finds a public PDF download without treating a normal source link as a file', () => {
  expect(findDownload('<a href="/about">About</a><a href="/api/download?key=paper.pdf">Download PDF</a>', 'https://example.org/paper'))
    .toBe('https://example.org/api/download?key=paper.pdf');
  expect(findDownload('<a href="/login">Sign in</a>', 'https://example.org/paper')).toBeNull();
  expect(findDownload('<iframe src="/papers/maths.pdf"></iframe>', 'https://example.org/paper')).toBe('https://example.org/papers/maths.pdf');
});

it('rejects paths outside the resource library', () => {
  expect(() => filePath('../private.txt')).toThrow('Invalid library file path');
  expect(filePath('files/abc.pdf')).toContain(path.join('resource-library', 'files', 'abc.pdf'));
});

it('checks actual PDF bytes instead of trusting the filename or response headers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learnda-pdf-check-'));
  const pdf = path.join(dir, 'real.pdf');
  const html = path.join(dir, 'fake.pdf');
  try {
    fs.writeFileSync(pdf, '%PDF-1.7\n');
    fs.writeFileSync(html, '<html>Please sign in</html>');
    expect(isPdf(pdf)).toBe(true);
    expect(isPdf(html)).toBe(false);
  } finally {
    fs.unlinkSync(pdf);
    fs.unlinkSync(html);
    fs.rmdirSync(dir);
  }
});
