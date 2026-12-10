// Collect public listing metadata. download_resource_library.js retrieves the
// actual PDFs; audited local copies are served through the resource library.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { load } = require('cheerio');
const { buildCurriculumCatalog } = require('./lib/curriculumCatalog');

const OUTPUT = path.resolve(__dirname, '../data/resource_catalog.json');
const MANIFEST = path.resolve(__dirname, '../../k12-sources/manifest.json');
const ONLINE_PUBLISHERS = ['UnihubGh', 'Lanbuk', 'OtisamLMS', 'OVEC', 'Coleman Publications', 'Grammar Compass', 'WAEC Drive archive', 'Sronu', 'Ghana Education News'];
const units = buildCurriculumCatalog().units;
const text = (value) => String(value || '').replace(/[_–—-]+/g, ' ').replace(/\s+/g, ' ').trim();
const aliases = [
  [/elective math|additional math/i, 'additional_mathematics'],
  [/core math|maths|mathematics/i, 'mathematics'],
  [/information.*communication|\bict\b|computing/i, 'computing'],
  [/agricultural science/i, 'agricultural_science'],
  [/general agriculture/i, 'agriculture'],
  [/integrated science|general science|\bscience\b/i, 'science'],
  [/literature.*english/i, 'literature_in_english'],
  [/english/i, 'english'], [/social studies/i, 'social_studies'],
  [/religious and moral|religious & moral|\brme\b/i, 'rme'],
  [/asante|asantse|akuapim|twi|fante|dagbani|ewe|ghanaian|\bga\b/i, 'ghanaian_language'],
  [/french/i, 'french'], [/career tech|c tech|ctech|basic design|pre technical|home economics/i, 'career_technology'],
  [/creative art|visual art/i, 'creative_arts_design'],
  [/financial accounting|cost accounting|accounting/i, 'accounting'],
  [/general agriculture/i, 'agriculture'],
];

function subjectFor(title, group, explicit) {
  title = text(title);
  let slug = explicit;
  if (!slug) slug = aliases.find(([pattern]) => pattern.test(title))?.[1];
  if (group === 'SHS' && slug === 'science') slug = 'general_science';
  if (group === 'SHS' && slug === 'computing' && /\bict\b|information.*communication/i.test(title)) slug = 'ict';
  if (slug === 'ghanaian_languages' && group !== 'SHS') slug = 'ghanaian_language';
  if (slug === 'ghanaian_language' && group === 'SHS') slug = 'ghanaian_languages';
  if (slug === 'religious_studies') slug = 'rme';
  return units.find((unit) => unit.level_group === group && unit.slug === slug)
    || units.filter((unit) => unit.level_group === group)
      .sort((a, b) => b.name.length - a.name.length)
      .find((unit) => text(title).toLowerCase().includes(text(unit.name).toLowerCase()));
}

function makeItem({ title, url, sourceUrl, publisher, group, subject, classes, category = 'exam', year, checkedAt }) {
  if (!/^https:\/\//.test(url || '')) return null;
  const unit = subjectFor(title, group, subject)
    || (group === 'KINDERGARTEN' && category === 'course_outline' ? { slug: '_general', name: 'All learning areas' } : null);
  if (!unit || !classes?.length) return null;
  return {
    id: `catalog-${createHash('sha256').update(url).digest('hex').slice(0, 20)}`,
    title: text(title), course: unit.name, subject_slug: unit.slug,
    level: classes[0], class_levels: classes, level_group: group,
    category, year: year || null, external_url: url, source_url: sourceUrl || url,
    publisher, file_type: /\.pdf(?:[?#]|$)/i.test(url) ? 'application/pdf' : 'text/html',
    is_premium: false, external: true, checked_at: checkedAt || null,
  };
}

function fromManifest(manifest) {
  const categories = { curriculum: 'course_outline', learner_material: 'learning_material', assessment: 'sample_questions', examiner_report: 'examiner_report', exam_guide: 'exam_guide' };
  return manifest.items.filter((item) => categories[item.doc_type] && !item.duplicate_of && !item.superseded && item.local_path)
    .map((item) => makeItem({ title: item.title, url: item.source_url,
      publisher: item.publisher, group: item.level_group, subject: item.subject_slug,
      classes: item.class_levels, category: categories[item.doc_type], checkedAt: item.downloaded_at }))
    .filter(Boolean);
}

function parseListing(html, url, publisher) {
  const $ = load(html);
  const found = [];
  $('a[href]').each((_, element) => {
    const anchor = $(element);
    const href = new URL(anchor.attr('href'), url).href;
    let title = anchor.text().replace(/\s+/g, ' ').trim();
    if (publisher === 'UnihubGh') {
      if (!/\.pdf(?:[?#]|$)/i.test(href)) return;
      title = anchor.closest('tr').find('td').first().text().trim();
    } else if (publisher === 'Lanbuk') {
      if (!/\(Ghana\)/.test(title) || !/\/library\/past-questions\//.test(href)) return;
    } else if (publisher === 'OtisamLMS') {
      if (!/^Free (?:BECE|WASSCE) past questions/i.test(title)) return;
      const card = anchor.find('span.mt-2').first().text().trim();
      title = card || title.replace(/^Free (?:BECE|WASSCE) past questions\s*/i, '').split(' · ')[0];
    } else if (publisher === 'OVEC') {
      if (!/2025.*BECE/i.test(title)) return;
      title = title.split('PDF')[0].trim();
    } else if (publisher === 'Sronu') {
      const match = new URL(href).pathname.match(/^\/bece\/([^/]+)\/(\d{4})$/);
      if (!match) return;
      title = `BECE ${match[2]} ${match[1]} questions and solutions`;
    } else if (['Coleman Publications', 'Grammar Compass', 'Ghana Education News'].includes(publisher)) {
      if (!/\.pdf(?:[?#]|$)/i.test(href)) return;
      const filename = decodeURIComponent(new URL(href).pathname.split('/').pop());
      if (!/BECE|WASSCE/i.test(filename)) return;
      title = filename.replace(/\.pdf$/i, '').replace(/_-_Grammar_Compass$/i, '');
    }
    if (/all subjects|general resume|arts subjects|business subjects|science subjects/i.test(title)) return;
    const group = /WASSCE|^SHS/i.test(title) ? 'SHS' : 'JHS';
    const category = /mock|trial|predicted/i.test(title) ? 'quiz_external'
      : /marking|worked solution|answers|scheme/i.test(text(title)) && publisher !== 'Sronu' ? 'sample_questions'
      : /chief examiner/i.test(title) ? 'examiner_report' : 'exam';
    const item = makeItem({ title, url: href, sourceUrl: url, publisher, group,
      classes: [`${group}3`], category, year: text(title).match(/\b(?:19|20)\d{2}\b/)?.[0], checkedAt: new Date().toISOString() });
    if (item) found.push(item);
  });
  return found;
}

function parseRelease(release, sourceUrl) {
  return (release.assets || []).filter((asset) => /\.pdf$/i.test(asset.name))
    .map((asset) => makeItem({ title: text(asset.name.replace(/\.pdf$/i, '')).replace(/\bp([12])\b/g, 'Paper $1'),
      url: asset.browser_download_url, sourceUrl, publisher: 'WAEC Drive archive', group: 'SHS', classes: ['SHS3'],
      year: asset.name.match(/\b(?:19|20)\d{2}\b/)?.[0], checkedAt: new Date().toISOString() }))
    .filter(Boolean);
}

async function fetchHtml(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000), headers: { 'User-Agent': 'Learnda-Resource-Catalog/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.text();
}

async function main() {
  const offline = process.argv.includes('--offline');
  const previous = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, 'utf8')) : { items: [] };
  const items = fs.existsSync(MANIFEST) ? fromManifest(JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))) : previous.items.filter((item) => !ONLINE_PUBLISHERS.includes(item.publisher));
  const failures = [];
  if (!offline) {
    const sources = [
      ['UnihubGh', 'https://unihubgh.com/TLMs/BECE-Pasco/BECE_Pasco.php'],
      ...[1, 2, 3].map((page) => ['Lanbuk', `https://www.lanbuk.com/library/past-questions?page=${page}`]),
      ['OVEC', 'https://www.ovecexams.com/downloads'],
      ['Grammar Compass', 'https://www.grammarcompass.com/wassce-past-questions'],
      ['Ghana Education News', 'https://ghanaeducation.org/download-all-2025-and-2024-bece-questions-and-marking-schemes-here/'],
      ...Array.from({ length: 12 }, (_, index) => ['Sronu', `https://papers.sronu.com/bece/${2015 + index}`]),
    ];
    for (const [publisher, url] of sources) {
      try {
        const found = parseListing(await fetchHtml(url), url, publisher);
        if (!found.length) throw new Error(`No recognised records: ${url}`);
        items.push(...found);
        console.log(`${publisher}: ${found.length} records`);
      } catch (error) {
        failures.push({ url, error: error.message });
        items.push(...previous.items.filter((item) => item.source_url === url));
        console.warn(error.message);
      }
    }
    for (const publisher of ['Coleman Publications', 'WAEC Drive archive']) {
      try {
        const url = publisher === 'Coleman Publications'
          ? 'https://colemanpublications.com/wp-json/wp/v2/posts?search=past%20questions&per_page=100&_fields=id,link,title,content'
          : 'https://api.github.com/repos/waecdrive/waecdrive.github.io/releases/tags/pdfs-v1';
        const data = JSON.parse(await fetchHtml(url));
        const found = publisher === 'Coleman Publications'
          ? data.filter((post) => /BECE|WASSCE/i.test(post.title.rendered)).flatMap((post) => parseListing(post.content.rendered, post.link, publisher))
          : parseRelease(data, 'https://github.com/waecdrive/waecdrive.github.io/releases/tag/pdfs-v1');
        if (!found.length) throw new Error(`No recognised records from ${publisher}`);
        items.push(...found);
        console.log(`${publisher}: ${found.length} records`);
      } catch (error) {
        failures.push({ publisher, error: error.message });
        items.push(...previous.items.filter((item) => item.publisher === publisher));
      }
    }
  } else items.push(...previous.items.filter((item) => ONLINE_PUBLISHERS.includes(item.publisher)));
  // Reapply classification fixes to retained records too, including offline runs.
  const normalised = items.map((item) => {
    if (!ONLINE_PUBLISHERS.includes(item.publisher)) return item;
    const unit = subjectFor(item.title, item.level_group);
    return { ...item, ...(unit ? { subject_slug: unit.slug, course: unit.name } : {}),
      year: item.year || text(item.title).match(/\b(?:19|20)\d{2}\b/)?.[0] || null,
      category: /marking/i.test(item.title) ? 'sample_questions' : item.category };
  });
  const audited = new Map(previous.items.filter((item) => item.audited_at).map((item) => [item.id, item]));
  const merged = new Map(previous.items.map((item) => [item.external_url, item]));
  for (const item of normalised) {
    // A metadata refresh must preserve corrections established by inspecting the PDF.
    const checked = audited.get(item.id);
    merged.set(item.external_url, checked ? { ...item, ...checked } : item);
  }
  const unique = [...merged.values()];
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, `${JSON.stringify({ generated_at: new Date().toISOString(), failures, items: unique }, null, 2)}\n`);
  console.log(`Saved ${unique.length} resources to ${OUTPUT}`);
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { fromManifest, parseListing, parseRelease, makeItem, subjectFor };
