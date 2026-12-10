// Expand the saved paper catalogue from public PDF indexes. Never follow
// sign-in/payment links or manufacture URLs for unlisted exam years.
const fs = require('fs');
const path = require('path');
const { load } = require('cheerio');
const { makeItem, subjectFor } = require('./collect_resource_catalog');

const OUTPUT = path.resolve(__dirname, '../data/resource_catalog.json');
const REPORT = path.resolve(__dirname, '../../resource-library/paper-expansion-report.json');

function parsePdfs(html, sourceUrl, publisher, { group = 'SHS', subject, context = '' } = {}) {
  const $ = load(html);
  const found = new Map();
  $('a[href]').each((_, element) => {
    let url;
    try { url = new URL($(element).attr('href'), sourceUrl); } catch { return; }
    if (!/^https?:$/.test(url.protocol) || !/\.pdf$/i.test(url.pathname)) return;
    url.protocol = 'https:';
    url.hash = '';
    const filename = decodeURIComponent(url.pathname.split('/').pop()).replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    const label = $(element).text().replace(/\s+/g, ' ').trim();
    const informative = /(?:19|20)\d{2}/.test(label) && /math|science|english|biology|chemistry|physics|economics|government|geography|religious|accounting|studies|french|language/i.test(label);
    const original = informative ? label : filename;
    const series = group === 'JHS' ? 'BECE' : 'WASSCE';
    const title = `${series} ${context ? `${context} ` : ''}${original}`.replace(/\b(BECE|WASSCE)\s+\1\b/gi, '$1').replace(/\s+/g, ' ').trim();
    const year = original.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/)?.[0];
    if (!year || Number(year) > new Date().getUTCFullYear()) return;
    if (/mock|trial|predicted|timetable|guideline|chief.examiner/i.test(title)) return;
    const category = /marking|scheme/i.test(title) ? 'marking_scheme'
      : /answers|solutions/i.test(title) ? 'worked_solutions' : 'exam';
    const item = makeItem({ title, url: url.href, sourceUrl, publisher, group, subject,
      classes: [`${group}3`], category, year, checkedAt: new Date().toISOString() });
    if (item) found.set(item.external_url, item);
  });
  return [...found.values()];
}

function subjectPages(html, sourceUrl) {
  const $ = load(html);
  const pages = new Map();
  $('a[href]').each((_, element) => {
    const label = $(element).text().replace(/\s+/g, ' ').trim();
    let unit = subjectFor(label, 'SHS');
    if (/book keeping/i.test(label)) unit = { slug: 'accounting' };
    if (/food.*nutrition/i.test(label)) unit = { slug: 'home_economics' };
    if (/computer studies/i.test(label)) unit = { slug: 'computing' };
    if (!unit) return;
    const url = new URL($(element).attr('href'), sourceUrl);
    if (!/^(www\.)?larnedu\.com$/.test(url.hostname) || !url.pathname.startsWith('/wassce-waec-past-practice-questions/') || url.hash) return;
    url.protocol = 'https:';
    pages.set(url.href, { url: url.href, subject: unit.slug, context: label.replace(/WASSCE[\s\S]*/i, '').trim() });
  });
  return [...pages.values()];
}

async function fetchPage(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'Learnda-Past-Paper-Indexer/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(OUTPUT, 'utf8'));
  const records = new Map(catalog.items.map((item) => [item.external_url, item]));
  const initial = records.size;
  const sources = [];
  const failures = [];
  const ingest = (html, url, publisher, options) => {
    const items = parsePdfs(html, url, publisher, options);
    for (const item of items) if (!records.has(item.external_url)) records.set(item.external_url, item);
    sources.push({ publisher, url, listed_pdfs: items.length });
    console.log(`${publisher}: ${items.length} PDFs (${records.size - initial} new catalogue entries)`);
  };
  for (const [publisher, url, group] of [
    ['Grammar Compass', 'https://www.grammarcompass.com/bece-past-questions', 'JHS'],
    ['Lekki Headmaster', 'https://lekkiheadmaster.com/wassce-past-questions/', 'SHS'],
    ['Education News Consult', 'https://educationnewsconsult.com/blog/2024-bece-actual-question-papers-released-download-here/', 'JHS'],
  ]) {
    try { ingest(await fetchPage(url), url, publisher, { group }); }
    catch (error) { failures.push({ url, error: error.message }); }
  }
  const root = 'https://www.larnedu.com/wassce-waec-past-practice-questions/';
  try {
    const pages = subjectPages(await fetchPage(root), root);
    for (const page of pages) {
      try { ingest(await fetchPage(page.url), page.url, 'LarnEdu', page); }
      catch (error) { failures.push({ url: page.url, error: error.message }); }
    }
  } catch (error) { failures.push({ url: root, error: error.message }); }
  catalog.items = [...records.values()];
  catalog.generated_at = new Date().toISOString();
  fs.writeFileSync(OUTPUT, `${JSON.stringify(catalog, null, 2)}\n`);
  const report = { collected_at: catalog.generated_at, new_catalogue_entries: records.size - initial, sources, failures };
  fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ new_entries: report.new_catalogue_entries, total: records.size, failed_indexes: failures.length }));
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { parsePdfs, subjectPages };
