const { fromManifest, parseListing, parseRelease, subjectFor } = require('../collect_resource_catalog');

describe('resource metadata collector', () => {
  it('imports existing current syllabuses and excludes duplicate or superseded files', () => {
    const item = { title: 'Mathematics', subject_slug: 'mathematics', level_group: 'JHS', class_levels: ['JHS1', 'JHS2', 'JHS3'],
      doc_type: 'curriculum', local_path: 'private.pdf', source_url: 'https://nacca.gov.gh/maths.pdf', publisher: 'NaCCA' };
    const files = fromManifest({ items: [item, { ...item, duplicate_of: 'original' }, { ...item, superseded: true }] });
    expect(files).toHaveLength(1);
    expect(files[0].category).toBe('course_outline');
    expect(files[0].external_url).toBe(item.source_url);
    expect(files[0].local_path).toBeUndefined();
  });

  it('extracts paper metadata from actual table rows, resolving relative PDF links', () => {
    const files = parseListing('<table><tr><td>English BECE 2022</td><td><a href="../files/english.pdf">Download</a></td></tr></table>',
      'https://example.org/archive/index', 'UnihubGh');
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ title: 'English BECE 2022', external_url: 'https://example.org/files/english.pdf', year: '2022', subject_slug: 'english' });
  });

  it('keeps mock papers and marking schemes separate from actual exam papers', () => {
    const html = '<a href="/2025-BECE-Mathematics-MOCK.pdf">Download</a><a href="/2025-BECE-Mathematics-Marking-Scheme.pdf">Download</a>';
    const files = parseListing(html, 'https://example.org/papers', 'Coleman Publications');
    expect(files.map((file) => file.category)).toEqual(['quiz_external', 'sample_questions']);
  });

  it('preserves subject distinctions and extracts actual GitHub release assets', () => {
    expect(subjectFor('elective-maths-wassce-p1-2008', 'SHS').slug).toBe('additional_mathematics');
    expect(subjectFor('Literature in English 2023', 'SHS').slug).toBe('literature_in_english');
    const files = parseRelease({ assets: [{ name: 'core-maths-wassce-p1-2008.pdf', browser_download_url: 'https://github.com/example/2008.pdf' }] }, 'https://github.com/example/releases');
    expect(files[0]).toMatchObject({ year: '2008', subject_slug: 'mathematics', category: 'exam' });
    expect(files[0].title).toContain('Paper 1');
  });

  it('only includes actual Sronu paper links, not year filters or app downloads', () => {
    const files = parseListing('<a href="/bece/2015">2015</a><a href="/bece/english-language/2015">English</a>', 'https://papers.sronu.com/bece/2015', 'Sronu');
    expect(files).toHaveLength(1);
    expect(files[0].year).toBe('2015');
    expect(files[0].category).toBe('exam');
  });

  it('extracts years from underscore-separated question and answer PDF filenames', () => {
    const files = parseListing('<a href="/WASSCE_English_June_2022_Questions.pdf">Questions</a><a href="/WASSCE_English_June_2022_Answers.pdf">Answers</a>',
      'https://www.grammarcompass.com/wassce-past-questions', 'Grammar Compass');
    expect(files.map((file) => file.year)).toEqual(['2022', '2022']);
    expect(files.map((file) => file.category)).toEqual(['exam', 'sample_questions']);
  });
});
