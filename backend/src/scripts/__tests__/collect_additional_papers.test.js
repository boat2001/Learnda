const { parseDirectory } = require('../collect_additional_papers');

it('uses the listed year and subject for abbreviated filenames and keeps legacy subjects', () => {
  const html = '<h2>2025</h2><a href="/wassce_emaths.pdf">Further Mathematics/Mathematics (Elective)</a><a href="/2021_clothing.pdf">Clothing And Textiles 1 &amp; 2</a><a href="/2021_graphic.pdf">Graphic Design 1</a><a href="/2021_ga.pdf">Ga 1 &amp; 2</a>';
  const papers = parseDirectory(html, 'https://example.org/', 'Example', 'SHS');
  expect(papers).toHaveLength(4);
  expect(papers[0]).toMatchObject({ year: '2025', subject_slug: 'additional_mathematics' });
  expect(papers[1]).toMatchObject({ year: '2021', subject_slug: 'home_economics' });
  expect(papers[1].title).toContain('Paper 1 & 2');
  expect(papers[2].subject_slug).toBe('art_design_studio');
  expect(papers[3].subject_slug).toBe('ghanaian_languages');
});

it('keeps solutions and private papers distinct and rejects adverts and mocks', () => {
  const html = '<a href="/2010_math_solution.pdf">2010 Mathematics 1 Solution</a><a href="/2024_math_private.pdf">Mathematics 1</a><a href="/2024_math_mock.pdf">Mock Mathematics</a><a href="/2024_math.pdf">Download</a><a href="/sign-in">Download</a>';
  const papers = parseDirectory(html, 'https://example.org/', 'Example', 'JHS');
  expect(papers).toHaveLength(3);
  expect(papers[0].category).toBe('worked_solutions');
  expect(papers[1].title).toContain('Private Candidates');
  expect(papers.every((paper) => paper.external_url.endsWith('.pdf'))).toBe(true);
});
