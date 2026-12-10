const { parsePdfs, subjectPages } = require('../collect_past_papers');

it('extracts actual listed PDFs, upgrades public HTTP links and retains year and subject', () => {
  const html = '<a href="http://example.org/WASSCE-Chemistry-Paper-2-Part-A-2013.pdf">WASSCE Chemistry Paper 2 Part A 2013</a><a href="/login">Sign in to download</a>';
  const result = parsePdfs(html, 'https://example.org/chemistry', 'Example', { subject: 'chemistry' });
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ year: '2013', subject_slug: 'chemistry', category: 'exam', external_url: 'https://example.org/WASSCE-Chemistry-Paper-2-Part-A-2013.pdf' });
});

it('keeps answers separate and rejects mock papers, future papers and non-PDF links', () => {
  const html = '<a href="/BECE_English_2024_Answers.pdf">Answers PDF</a><a href="/BECE_English_2099.pdf">Future</a><a href="/BECE_English_2024_Mock.pdf">Mock</a><a href="/BECE_English_2024">Practice online</a>';
  const result = parsePdfs(html, 'https://example.org/bece', 'Grammar Compass', { group: 'JHS' });
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ category: 'worked_solutions', year: '2024', subject_slug: 'english', level: 'JHS3' });
});

it('only follows public subject links on the intended LarnEdu index', () => {
  const html = '<a href="http://larnedu.com/wassce-waec-past-practice-questions/chemistry/">Chemistry WASSCE papers</a><a href="https://other.example/chemistry">Chemistry</a><a href="/login">Sign in</a>';
  expect(subjectPages(html, 'https://www.larnedu.com/wassce-waec-past-practice-questions/')).toEqual([
    { url: 'https://larnedu.com/wassce-waec-past-practice-questions/chemistry/', subject: 'chemistry', context: 'Chemistry' },
  ]);
});
