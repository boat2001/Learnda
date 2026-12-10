// Ghana pre-tertiary schools directory, used to suggest a school as the learner
// types. Built by backend/data/schools/build_schools.py from MoE EMIS, GES, NaSIA
// and OpenStreetMap; see backend/data/schools/README.md for coverage and gaps.
// A suggestion only: learners may still type a school that is not listed.
const data = require('../data/ghana_schools.min.json');

const LEVEL_NAMES = data.levels;
const OWNERSHIP = data.ownership;

// Words people type in different ways: "M/A", "MA", "Municipal Assembly".
const normalize = (value) => String(value || '')
  .toLowerCase()
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/['’]/g, '')                    // St. John's -> st johns
  .replace(/\b([a-z])\.(?=[a-z]\.)/g, '$1')      // J.H.S. -> jhs
  .replace(/\b([a-z])\/([a-z])\b/g, '$1$2')       // m/a -> ma, r/c -> rc
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const SYNONYMS = {
  'junior high': 'jhs', 'senior high': 'shs', 'jss': 'jhs', 'sec': 'shs', 'secondary': 'shs',
  'roman catholic': 'rc', 'catholic': 'rc', 'municipal assembly': 'ma', 'district assembly': 'da',
  'local authority': 'la', 'presbyterian': 'presby', 'methodist': 'meth', 'kindergarten': 'kg', 'saint': 'st',
};
const canonical = (value) => {
  let text = ` ${normalize(value)} `;
  for (const [long, short] of Object.entries(SYNONYMS)) text = text.split(` ${long} `).join(` ${short} `);
  return text.trim();
};

// Which level letters suit each learner stage, for ranking (not filtering:
// one school in nine has no recorded level).
const LEVELS_FOR_GROUP = { KG: 'K', PRIMARY: 'P', JHS: 'J', SHS: 'ST' };

const schools = data.schools.map(([id, name, region, district, levels, ownership, town]) => ({
  id, name, region, district, levels, ownership, town,
  key: canonical(name),
  sameAs: canonical(String(name).split(',')[0])
    .replace(/\b(senior high|shs|high|school|girls|boys)\b/g, (word) => (word === 'girls' || word === 'boys' ? word : ''))
    .replace(/\s+/g, ''),
  tokens: canonical(`${name} ${town}`).split(' ').filter(Boolean),
  regionKey: normalize(region),
  districtKey: normalize(district),
}));

const REGIONS = (() => {
  const map = new Map();
  for (const school of schools) {
    if (!school.region) continue;
    if (!map.has(school.region)) map.set(school.region, new Set());
    if (school.district) map.get(school.region).add(school.district);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, districts]) => ({ name, districts: [...districts].sort((a, b) => a.localeCompare(b)) }));
})();

const toPublic = (school) => ({
  id: school.id,
  name: school.name,
  region: school.region || null,
  district: school.district || null,
  town: school.town || null,
  levels: [...(school.levels || '')].map((letter) => LEVEL_NAMES[letter]).filter(Boolean),
  ownership: OWNERSHIP[school.ownership] || null,
});

/**
 * Rank schools for a typed query. Every typed word must start some word of the
 * school's name (or town); then names that start with the query come first.
 */
function searchSchools({ q, region, district, levelGroup, limit = 12 } = {}) {
  const query = canonical(q);
  if (query.length < 2) return [];
  const words = query.split(' ');
  const regionKey = normalize(region);
  const districtKey = normalize(district);
  const wanted = LEVELS_FOR_GROUP[String(levelGroup || '').toUpperCase()] || '';
  const max = Math.min(Math.max(Number(limit) || 12, 1), 25);

  const scored = [];
  for (const school of schools) {
    if (regionKey && school.regionKey !== regionKey) continue;
    if (districtKey && school.districtKey !== districtKey) continue;
    if (!words.every((word) => school.tokens.some((token) => token.startsWith(word)))) continue;

    let score = 0;
    if (school.key === query) score += 100;
    else if (school.key.startsWith(query)) score += 60;
    else if (school.key.includes(query)) score += 30;
    if (wanted && [...wanted].some((letter) => school.levels.includes(letter))) score += 15;
    if (school.levels && !wanted) score += 2;
    score -= school.key.length / 40; // shorter, closer names first
    scored.push({ school, score });
  }

  scored.sort((a, b) => b.score - a.score || a.school.name.localeCompare(b.school.name));
  // Sources sometimes file one school under two districts ("Kumasi Wesley Girls'
  // SHS" in KMA and Old Tafo). Show it once per region: the best-ranked entry.
  const seen = new Set();
  const unique = [];
  for (const { school } of scored) {
    const key = `${school.region}|${school.sameAs}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(toPublic(school));
    if (unique.length === max) break;
  }
  return unique;
}

const getSchool = (id) => {
  const school = schools.find((entry) => entry.id === id);
  return school ? toPublic(school) : null;
};

module.exports = {
  searchSchools,
  getSchool,
  regions: REGIONS,
  attribution: data.attribution,
  total: schools.length,
};
