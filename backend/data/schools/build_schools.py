"""Merge Ghana pre-tertiary school sources into one dataset.

Usage: python build_schools.py sources <output-folder>   (see README.md)

Sources (sources/):
  MoE EMIS census tracker CSVs (2024/25, 2025/26)  -> code, name, region, district, level, ownership
  GES SHS list hosted by NTC (2021 PDF)             -> public SHS: town, gender, residency, GES email
  OpenStreetMap Ghana extract (Geofabrik)           -> name, coordinates, some ownership tags
  NaSIA Cambridge list (Graphic Online, 2021)       -> curriculum signal for private schools
"""
import csv, json, re, sys, difflib, collections
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

RAW = sys.argv[1]; OUT = sys.argv[2]

def load_js(name): return json.load(open(f'{RAW}/moe_{name}.json', encoding='utf8'))
REGION_CODES = load_js('REGION_CODES'); REGION_DISTRICTS = load_js('REGION_DISTRICTS'); DISTRICT_CODES = load_js('DISTRICT_CODES')

def dkey(s):
    s = (s or '').lower().replace('&', ' and ')
    s = re.sub(r'\b(municipal|metropolitan|metro|municipality|district|assembly|mun|dist)\b', ' ', s)
    return re.sub(r'[^a-z0-9]', '', s)
REGION_BY_KEY = {re.sub(r'[^a-z]', '', r.lower()): r for r in REGION_CODES}
REGION_BY_KEY.update({'northerneast': 'North East', 'northeastregion': 'North East'})
DIST_BY_KEY = {}
for region, ds in REGION_DISTRICTS.items():
    for d in ds: DIST_BY_KEY[(region, dkey(d))] = d
# Older or abbreviated names -> current MoE names. Districts that have since been
# split (New Juaben, Berekum, Akatsi, Garu-Tempane, Obuasi, ...) are left as given,
# uncoded, rather than guessing which half a school is in.
DISTRICT_ALIASES = {
    'capecoast': 'CCMA', 'sekonditakoradi': 'STMA', 'sekonditakoradimetropolis': 'STMA',
    'accra': 'AMA', 'accrametropolis': 'AMA', 'kumasi': 'KMA', 'tema': 'Tema Metro',
    'bolgaeast': 'Bolgatanga East', 'lowermanya': 'Lower Manya Krobo Municipal', 'uppermanya': 'Upper Manya Krobo',
    'dormaa': 'Dormaa Central Municipal', 'anloketa': 'Keta Municipal', 'aseneakrosomanso': 'Asene Manso Akroso',
    'ejisujuaben': 'Ejisu Municipal', 'ejisuonwe': 'Ejisu Municipal', 'adansiakrofuom': 'Akrofuom',
    'aframplainskwahunorth': 'Kwahu Afram Plains North', 'aframplainskwahusouth': 'Kwahu Afram Plains South',
    'nkawie': 'Atwima Nwabiagya Municipal', 'ekumficentral': 'Ekumfi', 'twifuattimokwaa': 'Twifo Ati Morkwa',
    'akuapemnorth': 'Akwapim North Municipal', 'akuapemsouth': 'Akwapim South Municipal',
    'ablekumanorthmunicpal': 'Ablekuma North Municipal', 'adakluanyigbe': 'Adaklu', 'eastmamprusi': 'East Mamprusi Municipal',
}
def canon_region(r):
    return REGION_BY_KEY.get(re.sub(r'[^a-z]', '', (r or '').lower()), (r or '').strip().title() or None)
def canon_district(region, d):
    if not d: return None
    k = dkey(d)
    if (region, k) in DIST_BY_KEY: return DIST_BY_KEY[(region, k)]
    alias = DISTRICT_ALIASES.get(k)
    if alias and alias in REGION_DISTRICTS.get(region, []): return alias
    cands = [kk for (rg, kk) in DIST_BY_KEY if rg == region]
    m = difflib.get_close_matches(k, cands, n=1, cutoff=0.85)
    return DIST_BY_KEY[(region, m[0])] if m else d.strip().title()

STOP = r'\b(the|school|schools|sch|basic|primary|prim|pry|junior|senior|high|jhs|shs|j\.?h\.?s|s\.?h\.?s|kg|kindergarten|nursery|preparatory|prep|complex|academy|and|of|da|d/a|l/a|ma|m/a|r/c|rc|community|comm|international|intl)\b'
NAME_SYNONYMS = [(r'\bpresbyterian\b', 'presby'), (r'\broman catholic\b|\bcatholic\b', 'rc'), (r'\bmethodist\b', 'meth'),
                 (r'\bsaint\b', 'st'), (r'\bseventh day adventist\b|\bs\.?d\.?a\b', 'sda'), (r'\btechnical\b', 'tech')]
def nkey(name):
    # "Wesley Girls SHS, Cape Coast": the part after a comma is the town.
    s = (name or '').split(',')[0].lower().replace("'", '')
    for pattern, short in NAME_SYNONYMS: s = re.sub(pattern, short, s)
    s = re.sub(r'[/.,()\-&]', ' ', s)
    s = re.sub(STOP, ' ', s)
    return re.sub(r'[^a-z0-9]', '', s)

def levels_from_name(name, hint=None):
    n = (name or '').upper(); L = set()
    if hint == 'shs': L.add('SHS')
    if hint == 'tvet': L.add('TVET')
    if re.search(r'\bKG\b|KINDERGARTEN|NURSERY|CRECHE|MONTESSORI|PRE-?SCHOOL', n): L.add('KG')
    if re.search(r'PRIMARY|\bPRIM\b|\bPRY\b|\bP/S\b', n): L.add('Primary')
    if re.search(r'\bJ\.?H\.?S\b|JUNIOR HIGH|\bJSS\b|\bJHS\b', n): L.add('JHS')
    if re.search(r'\bS\.?H\.?S\b|SENIOR HIGH|\bSHTS\b|SECONDARY|COLLEGE', n) and 'TVET' not in L: L.add('SHS')
    if re.search(r'TECHNICAL INSTITUTE|VOCATIONAL|\bTVET\b|\bNVTI\b|\bITVET\b', n): L.add('TVET')
    if re.search(r'\bBASIC\b|PREPARATORY|\bPREP\b|\bACADEMY\b', n) and not L & {'SHS', 'TVET'}: L |= {'KG', 'Primary', 'JHS'}
    if hint == 'basic' and not L: L |= {'KG', 'Primary', 'JHS'}
    return sorted(L, key=['KG', 'Primary', 'JHS', 'SHS', 'TVET'].index)

records = []; index = collections.defaultdict(list)
def add(rec):
    records.append(rec); index[(rec['region'], rec['district'])].append(rec)
def find(region, district, name):
    k = nkey(name)
    if not k: return None
    pool = index.get((region, district), [])
    for r in pool:
        if r['_key'] == k: return r
    m = difflib.get_close_matches(k, [r['_key'] for r in pool], n=1, cutoff=0.9)
    return next((r for r in pool if r['_key'] == m[0]), None) if m else None

# 1. MoE EMIS census tracker
moe = {}
for f, yr in [('moe_emis_tracker_2024_25.csv', '2024/25'), ('moe_emis_tracker_2025_26.csv', '2025/26')]:
    for r in csv.DictReader(open(f'{RAW}/{f}', encoding='utf-8-sig')):
        code = r['School Code'].strip(); name = r['School Name'].strip()
        if not code or not name or name.lower() == 'null': continue
        if code not in moe or yr == '2025/26': moe[code] = r
# MoE lists some schools twice, under an old 10-digit and a new 11-digit code.
# Merge only exact normalized names, so a site's Primary and JHS units stay apart.
moe_seen = {}
for code, r in moe.items():
    region = canon_region(r['Region']); district = canon_district(region, r['District'])
    status = r['Status'].strip().lower(); hint = r['School Type'].strip().lower()
    own = 'public' if status == 'public' else ('private' if status.startswith('private') else None)
    exact = (re.sub(r'[^a-z0-9]', '', r['School Name'].lower()), district)
    if exact in moe_seen:
        moe_seen[exact]['emis_code'] += ';' + code
        continue
    moe_seen[exact] = rec = {}
    rec.update({'name': re.sub(r'\s+', ' ', r['School Name']).strip(), 'region': region, 'district': district,
         'levels': levels_from_name(r['School Name'], hint), 'level_group': hint if hint in ('basic', 'shs', 'tvet') else None,
         'ownership': own, 'private_registration': {'private_registered': 'registered', 'private_notregistered': 'not_registered'}.get(status),
         'emis_code': code, 'sources': ['moe_emis'], '_key': nkey(r['School Name'])})
    add(rec)

# 2. GES SHS list (NTC-hosted PDF)
shs_new = shs_matched = 0
for r in csv.DictReader(open(f'{RAW}/ges_shs_list_2021.csv', encoding='utf8')):
    region = canon_region(r['region']); district = canon_district(region, r['district'])
    fields = {'town': r['location'].title(), 'gender': r['gender'].lower(), 'residency': r['residency'].lower().replace('/', '_'),
              'ges_email': r['email'].lower() or None}
    hit = find(region, district, r['school'])
    if hit:
        shs_matched += 1; hit.update({k: v for k, v in fields.items() if v}); hit['ownership'] = 'public'
        hit['levels'] = sorted(set(hit['levels']) | {'SHS'}, key=['KG', 'Primary', 'JHS', 'SHS', 'TVET'].index); hit['sources'].append('ges_shs_list')
    else:
        shs_new += 1
        add({'name': r['school'].title(), 'region': region, 'district': district, 'levels': ['SHS'], 'level_group': 'shs',
             'ownership': 'public', **fields, 'sources': ['ges_shs_list'], '_key': nkey(r['school'])})

# 3. OpenStreetMap, placed with MoE district boundaries
feats = json.load(open(f'{RAW}/gha_admin2.geojson', encoding='utf8'))['features']
geoms = [shape(f['geometry']) for f in feats]; tree = STRtree(geoms)
def locate(lat, lon):
    p = Point(lon, lat)
    for i in tree.query(p):
        if geoms[i].contains(p):
            pr = feats[i]['properties']; region = canon_region(pr['adm1_name'])
            return region, canon_district(region, pr['adm2_name'])
    return None, None
osm_new = osm_matched = 0
for o in json.load(open(f'{RAW}/osm_schools_2026-12-08.json', encoding='utf8')):
    name = (o.get('name') or '').strip()
    # Skip unnamed or generic entries ("Primary School") that no one could search for.
    if not name or not nkey(name) or re.search(r'universit|polytechnic|nursing training|college of education|driving school', name, re.I): continue
    region, district = locate(o['lat'], o['lon'])
    if not region: continue
    optype = (o.get('operator:type') or '').lower()
    own = 'public' if optype in ('public', 'government') else ('private' if optype in ('private', 'religious', 'ngo', 'religious_body') else None)
    hint = 'kg' if o['amenity'] == 'kindergarten' else None
    hit = find(region, district, name)
    if hit:
        osm_matched += 1; hit.setdefault('lat', o['lat']); hit.setdefault('lon', o['lon']); hit['osm_id'] = o['osm']
        if not hit.get('ownership') and own: hit['ownership'] = own
        hit['sources'].append('osm')
    else:
        osm_new += 1
        lv = levels_from_name(name)
        if hint and 'KG' not in lv: lv = ['KG'] + lv
        add({'name': name, 'region': region, 'district': district, 'levels': lv,
             'level_group': 'shs' if 'SHS' in lv else ('tvet' if 'TVET' in lv else ('basic' if lv else None)),
             'ownership': own, 'lat': o['lat'], 'lon': o['lon'], 'osm_id': o['osm'],
             'website': o.get('website'), 'sources': ['osm'], '_key': nkey(name)})

# 4. Curriculum
CAMBRIDGE_LICENSED = ['Takoradi International School', 'The Roman Ridge School', 'Al-Rayan International School', 'German Swiss International School',
    "Lycee Francais Jacques Prevert", 'Citadel Valley School', 'Pinnacle Heights Academy', 'The Ridge School', 'Galaxy International School',
    'Right to Dream Academy', 'Multikids Inclusive Academy', "St Peter's International School", 'African Science Academy',
    'Aves International Academy', 'British International School', 'Beacon College International']
CAMBRIDGE_CLAIMED = ['Ghana International School', 'Faith Montessori School', 'Golden Sunbeam International School', 'East Airport International School',
    'Merton International', 'Hilltop School', 'Morning Star International', 'Vilac International School', 'Enas Hybrid School',
    'Delhi Private International School', 'Angels Specialist School', 'Temple Christian School', 'Victoria Grammar School', 'Penfield School',
    'Aga School', 'British Columbia College', "Angel's Ridge School", 'Tartrate Christian College', 'Savannah International Academy']
# Whole-name matching: substrings matched "Gifted Ridge School" to "The Ridge School".
LICENSED_REGION = {'Takoradi International School': 'Western', "St Peter's International School": 'Western',
                   'The Ridge School': 'Ashanti', 'Right to Dream Academy': 'Eastern'}
def ckey(s):
    s = re.sub(r'\(.*?\)|,.*$', ' ', s.lower().replace("'", ''))   # drop "(Basic)", ", Nkwatia"
    s = re.sub(r"\b(the|limited|ltd|school|schools|primary|basic|shs|high|complex|daccra|1966)\b", ' ', s)
    return re.sub(r'[^a-z]', '', s)
lic = {ckey(n): n for n in CAMBRIDGE_LICENSED}; claimed = {ckey(n): n for n in CAMBRIDGE_CLAIMED}
cam_hits = collections.Counter()
for r in records:
    k = ckey(r['name'])
    match = None
    if k in lic and LICENSED_REGION.get(lic[k], 'Greater Accra') == r['region']:
        match = ('cambridge', 'nasia_licensed_2021')
    elif k in claimed:
        match = ('cambridge', 'school_claims_nasia_2021')
    # Many ordinary GES private schools carry "International" in their name, so
    # this is only a hint, never a curriculum.
    r['international_name'] = bool(re.search(r'\b(international|american|british|lycee|french|cambridge)\b', r['name'], re.I))
    if match:
        r['curriculum'], r['curriculum_basis'] = match; cam_hits[match[1]] += 1
    elif r.get('ownership') == 'public':
        r['curriculum'], r['curriculum_basis'] = 'ges_nacca', 'public_school'
    elif r.get('ownership') == 'private':
        r['curriculum'], r['curriculum_basis'] = 'ges_nacca', 'assumed_private'
    else:
        r['curriculum'], r['curriculum_basis'] = 'ges_nacca', 'assumed_unknown_ownership'

# 5. Write
for i, r in enumerate(sorted(records, key=lambda r: (r['region'] or '', r['district'] or '', r['name'].lower()))):
    r['id'] = f'gh-{i+1:05d}'; r['district_code'] = DISTRICT_CODES.get(r['district']); r['region_code'] = REGION_CODES.get(r['region'])
    r['sources'] = sorted(set(r['sources'])); r.pop('_key', None)
records.sort(key=lambda r: r['id'])
COLS = ['id', 'name', 'region', 'region_code', 'district', 'district_code', 'town', 'levels', 'level_group', 'ownership', 'private_registration',
        'curriculum', 'curriculum_basis', 'international_name', 'gender', 'residency', 'emis_code', 'ges_email', 'website', 'lat', 'lon', 'osm_id', 'sources']
with open(f'{OUT}/ghana_schools.csv', 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.DictWriter(f, COLS); w.writeheader()
    for r in records: w.writerow({c: (';'.join(r[c]) if isinstance(r.get(c), list) else r.get(c)) for c in COLS})
json.dump([{c: r.get(c) for c in COLS if r.get(c) not in (None, [], '')} for r in records],
          open(f'{OUT}/ghana_schools.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)

# 6. Compact copy for the API's school picker (backend/src/data/ghana_schools.min.json).
# Public fields only: never private_registration or emails.
KEEP_UPPER = {'KG', 'JHS', 'SHS', 'SHTS', 'TVET', 'D/A', 'M/A', 'L/A', 'R/C', 'DA', 'MA', 'RC', 'AME', 'A.M.E', 'SDA', 'S.D.A', 'EP', 'E.P',
              'AEE', 'ICT', 'II', 'III', 'IV', 'UMC', 'CAC', 'ICGC', 'COP', 'TI', 'NVTI', 'GES', 'KTI', 'OLA', 'JSS', 'PTA', 'UN', 'USA', 'UK'}
SMALL = {'of', 'and', 'the', 'de', 'la', 'in', 'for', 'at'}
def display_name(name):
    if not (name.isupper() or name.islower()): return name           # already mixed case: trust it
    out = []
    for i, w in enumerate(name.split()):
        bare = w.strip('(),.\'"').upper()
        if bare in KEEP_UPPER or re.fullmatch(r'(?:[A-Z]\.){2,}[A-Z]?\.?', w.upper()) or re.fullmatch(r"[BCDFGHJKLMNPQRSTVWXZ/]{2,4}", bare):
            out.append(w.upper())
        elif i and w.lower() in SMALL:
            out.append(w.lower())
        else:
            out.append('-'.join('/'.join(p.upper() if p.upper() in KEEP_UPPER else p[:1].upper() + p[1:].lower()
                                         for p in part.split('/')) for part in w.split('-')))
    return ' '.join(out)
compact = [[r['id'], display_name(r['name']), r['region'] or '', r['district'] or '', ''.join(l[0] for l in r['levels']) if r['levels'] else '',
            {'public': 'u', 'private': 'p'}.get(r.get('ownership'), ''), r.get('town') or ''] for r in records]
json.dump({'fields': ['id', 'name', 'region', 'district', 'levels', 'ownership', 'town'],
           'levels': {'K': 'KG', 'P': 'Primary', 'J': 'JHS', 'S': 'SHS', 'T': 'TVET'}, 'ownership': {'u': 'public', 'p': 'private'},
           'attribution': 'Ministry of Education EMIS, Ghana Education Service, NaSIA, © OpenStreetMap contributors (ODbL)',
           'built': '2026-12-09', 'schools': compact},
          open(f'{OUT}/ghana_schools.min.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

C = collections.Counter
print('TOTAL', len(records))
print('moe', len(moe), '| ges shs matched', shs_matched, 'new', shs_new, '| osm matched', osm_matched, 'new', osm_new)
print('sources', C(';'.join(r['sources']) for r in records).most_common())
print('ownership', C(r.get('ownership') for r in records).most_common())
print('level_group', C(r.get('level_group') for r in records).most_common())
print('curriculum', C((r['curriculum'], r['curriculum_basis']) for r in records).most_common(), dict(cam_hits))
print('cambridge', sorted((r['name'], r['region'], r['curriculum_basis']) for r in records if r['curriculum'] == 'cambridge'))
print('with coords', sum(1 for r in records if r.get('lat')), '| district not in MoE list', C(r['district'] for r in records if r['district'] and not r['district_code']).most_common(12))
print('by region', C(r['region'] for r in records).most_common())
