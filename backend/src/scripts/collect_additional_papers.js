// Collect only PDFs explicitly linked by public source indexes.
const fs = require('fs');
const path = require('path');
const { load } = require('cheerio');
const { makeItem } = require('./collect_resource_catalog');
const OUTPUT = path.resolve(__dirname, '../data/resource_catalog.json');
const REPORT = path.resolve(__dirname, '../../resource-library/additional-paper-report.json');

function legacySubject(title, group) {
  if (/elective math|further math|e.maths/i.test(title)) return 'additional_mathematics';
  if (/\bmath\b/i.test(title)) return 'mathematics';
  if (/food.*nutrition|management in living|clothing/i.test(title)) return 'home_economics';
  if (/graphic design|general knowledge in art|basketry|leatherwork|textiles/i.test(title)) return 'art_design_studio';
  if (/christian religious|\bCRS\b/i.test(title)) return 'rme';
  if (/financial account|cost account|book keeping/i.test(title)) return 'accounting';
  if (/\bga\b|twi|dagbani|ewe|fante/i.test(title)) return group === 'SHS' ? 'ghanaian_languages' : 'ghanaian_language';
  if (/pre.tech/i.test(title)) return 'career_technology';
  return undefined;
}

function parseDirectory(html, sourceUrl, publisher, group) {
  const $ = load(html);
  const found = new Map();
  let headingYear;
  $('h1,h2,h3,h4,a[href]').each((_, element) => {
    const anchor = $(element);
    const label = anchor.text().replace(/\s+/g, ' ').trim();
    if (element.tagName !== 'a') {
      const year = label.match(/^(?:19|20)\d{2}$/)?.[0];
      if (year) headingYear = year;
      return;
    }
    let url;
    try { url = new URL(anchor.attr('href'), sourceUrl); } catch { return; }
    if (!/^https?:$/.test(url.protocol) || !/\.pdf$/i.test(url.pathname)) return;
    url.protocol = 'https:';
    url.hash = '';
    const filename = decodeURIComponent(url.pathname.split('/').pop()).replace(/\.pdf$/i, '').replace(/[_-]/g, ' ');
    const year = filename.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/)?.[0] || headingYear;
    if (!year || Number(year) > new Date().getUTCFullYear()) return;
    const description = (label && !/^download|open file/i.test(label) ? label : filename)
      .replace(/(?<!paper )\b([123](?:\s*[, &]+\s*[123])*)(?=\s*(?:\(|$))/i, 'Paper $1');
    if (/mock|trial|predicted|timetable|chief.examiner|instructions/i.test(description + filename)) return;
    const series = group === 'JHS' ? 'BECE' : 'WASSCE';
    let title = `${series} ${year} ${description}`;
    if (/private|novdec/i.test(filename) && !/private candidates/i.test(title)) title += ' Private Candidates';
    const category = /marking|scheme/i.test(title) ? 'marking_scheme' : /solution|answers|qna/i.test(title) ? 'worked_solutions' : 'exam';
    const item = makeItem({ title, url: url.href, sourceUrl, publisher, group,
      subject: legacySubject(description + ' ' + filename, group), classes: [group + '3'], category, year,
      checkedAt: new Date().toISOString() });
    if (item) found.set(url.href, item);
  });
  return [...found.values()];
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(OUTPUT, 'utf8'));
  const items = new Map(catalog.items.map((item) => [item.external_url, item]));
  const additions = [];
  const previousReport = fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, 'utf8')) : { additions: [] };
  const sources = [];
  for (const [url, publisher, group] of [
    ['https://kuulchat.com/bece/papers/', 'Kuulchat', 'JHS'],
    ['https://kuulchat.com/wassce/papers/', 'Kuulchat', 'SHS'],
    ['https://ghanaeducation.org/download-2024-wassce-elective-subject-questions-for-sc-and-pc/', 'Ghana Education News', 'SHS'],
    ['https://ghanaeducation.org/download-2024-wassce-core-subject-questions-for-sc-and-pc/', 'Ghana Education News', 'SHS'],
    ['https://www.waeccards.com/view-past-questions.php?id=BECE%20PAST%20QUESTIONS', 'WAECCARDS', 'JHS'],
    ['https://www.larnedu.com/wassce-waec-past-practice-questions/wassce-waec-government-past-questions/', 'LarnEdu', 'SHS'],
  ]) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = parseDirectory(await response.text(), url, publisher, group);
      for (const item of parsed) {
        if (!items.has(item.external_url)) { items.set(item.external_url, item); additions.push(item); }
        else if (items.get(item.external_url).publisher === publisher) {
          const previous = items.get(item.external_url);
          // Preserve audit corrections until the next audit/organisation pass.
          items.set(item.external_url, { ...previous, ...item, original_title: item.title });
        }
      }
      sources.push({ url, publisher, listed_pdfs: parsed.length });
      console.log(`${publisher}: ${parsed.length} PDFs; ${additions.length} new entries so far`);
    } catch (error) { sources.push({ url, publisher, error: error.message }); }
  }
  catalog.items = [...items.values()];
  catalog.generated_at = new Date().toISOString();
  fs.writeFileSync(OUTPUT, JSON.stringify(catalog, null, 2) + '\n');
  const collected = [...new Map([...previousReport.additions, ...additions].map((item) => [item.id, item])).values()];
  fs.writeFileSync(REPORT, JSON.stringify({ collected_at: catalog.generated_at, new_entries: additions.length, total_collected_entries: collected.length, sources, additions: collected }, null, 2) + '\n');
}
if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { parseDirectory };
