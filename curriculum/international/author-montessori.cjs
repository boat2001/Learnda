#!/usr/bin/env node
// Writes the Montessori curriculum structure (AMI and AMS traditions).
//
// Montessori has no single published syllabus: the curriculum is carried in
// teacher-training "albums" (AMI, AMS and others), which are not public. The
// structure below is authored from knowledge of the standard albums and is
// marked unverified: check it against a partner Montessori school's scope and
// sequence before content is written against it. Usage: node author-montessori.cjs
const { slugify, writeJson, today } = require('./lib/sources.cjs');

const LEVELS = {
  infant_community: { label: 'Infant community / Nido (toddler)', ages: '1-3', years: ['Toddler 1', 'Toddler 2'] },
  childrens_house: { label: "Children's House (Casa dei Bambini, also called 'Primary')", ages: '3-6', years: ['Year 1 (age 3-4)', 'Year 2 (age 4-5)', 'Year 3, the kindergarten year (age 5-6)'] },
  lower_elementary: { label: 'Lower Elementary', ages: '6-9', years: ['Year 1 (age 6-7)', 'Year 2 (age 7-8)', 'Year 3 (age 8-9)'] },
  upper_elementary: { label: 'Upper Elementary', ages: '9-12', years: ['Year 4 (age 9-10)', 'Year 5 (age 10-11)', 'Year 6 (age 11-12)'] },
  adolescent: { label: 'Adolescent programme (Erdkinder)', ages: '12-15', years: ['Year 7', 'Year 8', 'Year 9'] },
};

// Strand with sub-strands; each sub-strand may list typical materials/lessons.
const S = (name, subs = []) => ({
  name,
  sub_strands: subs.map((s) => (Array.isArray(s) ? { name: s[0], typical_materials: s[1] } : { name: s })),
});

const AREAS = [
  // ---------------------------------------------------------- toddler
  { level: 'infant_community', name: 'Toddler areas', confidence: 'medium',
    note: 'Programmes vary more at this level than at any other.',
    strands: [
      S('Movement', ['Gross motor', 'Fine motor and hand-eye coordination']),
      S('Practical life', ['Care of self (dressing, toileting, eating)', 'Care of the environment', 'Food preparation']),
      S('Language', ['Vocabulary (objects, pictures)', 'Songs, rhymes and books']),
      S('Sensorial exploration', []),
      S('Art and music', []),
    ] },
  // ---------------------------------------------------------- 3-6
  { level: 'childrens_house', name: 'Practical life', confidence: 'high',
    note: 'Builds independence, concentration, coordination and order; done before and alongside the other areas.',
    strands: [
      S('Preliminary exercises', [['Carrying and handling', 'tray, chair, mat, rolling and unrolling a mat'], ['Pouring and transferring', 'dry and wet pouring, spooning, tonging']]),
      S('Care of self', [['Dressing', 'dressing frames (buttons, zips, buckles, bows)'], ['Hygiene', 'hand washing, nose blowing']]),
      S('Care of the environment', [['Indoor', 'dusting, sweeping, table washing, polishing'], ['Outdoor', 'gardening, plant care, animal care']]),
      S('Grace and courtesy', ['Greeting and introducing', 'Interrupting politely', 'Offering help and saying thank you']),
      S('Control of movement', [['Walking on the line', 'line work, silence game']]),
      S('Food preparation', ['Washing, peeling and cutting', 'Serving and setting the table']),
    ] },
  { level: 'childrens_house', name: 'Sensorial', confidence: 'high',
    note: 'Refines each sense and gives the child names for qualities; indirect preparation for mathematics and language.',
    strands: [
      S('Visual: dimension', [['Size', 'knobbed cylinders, pink tower, brown stair, red rods, knobless cylinders']]),
      S('Visual: colour', [['Colour', 'colour tablets boxes 1-3']]),
      S('Visual: form', [['Shape', 'geometric cabinet, geometric solids, constructive triangles, binomial and trinomial cubes']]),
      S('Tactile', [['Touch', 'touch boards, touch tablets, fabrics']]),
      S('Baric (weight)', [['Weight', 'baric tablets']]),
      S('Thermic (temperature)', [['Temperature', 'thermic bottles and tablets']]),
      S('Auditory', [['Sound', 'sound cylinders, bells']]),
      S('Olfactory and gustatory', [['Smell and taste', 'smelling bottles, tasting bottles']]),
      S('Stereognostic', [['Recognising objects by touch', 'mystery bag, sorting trays']]),
    ] },
  { level: 'childrens_house', name: 'Language', confidence: 'high',
    note: 'Writing usually comes before reading. In Ghana, add the home language alongside English.',
    strands: [
      S('Spoken language', [['Vocabulary enrichment', 'classified cards, object-to-picture matching'], ['Conversation and storytelling', 'news time, stories, poems, songs']]),
      S('Phonological awareness', [['Sound games', 'I spy, first/last/middle sounds']]),
      S('Preparation for writing', [['Hand control', 'metal insets'], ['Letter shapes and sounds', 'sandpaper letters']]),
      S('Writing', [['Composing words', 'movable alphabet'], ['Handwriting', 'chalkboard, paper']]),
      S('Reading', [['Phonetic reading', 'phonetic object box, word cards'], ['Phonograms and sight words', 'phonogram cards, puzzle words'], ['Reading for meaning', 'action cards, books']]),
      S('Function of words (early grammar)', [['Parts of speech', 'grammar symbols, noun/article/adjective games']]),
    ] },
  { level: 'childrens_house', name: 'Mathematics', confidence: 'high',
    note: 'Moves from concrete materials to abstraction.',
    strands: [
      S('Numbers 1 to 10', [['Quantity and symbol', 'number rods, sandpaper numerals, spindle boxes, cards and counters'], ['Zero', 'spindle boxes, zero game']]),
      S('The decimal system', [['Units, tens, hundreds, thousands', 'golden beads, large number cards'], ['Operations', 'golden bead addition, subtraction, multiplication, division']]),
      S('Linear counting', [['Teens and tens', 'Séguin boards, bead stair'], ['Skip counting', 'short and long bead chains, hundred board']]),
      S('Memorisation of number facts', [['Facts', 'addition and subtraction strip boards, multiplication and division boards, finger charts']]),
      S('Passage to abstraction', [['Place value with symbols', 'stamp game, dot game, small bead frame']]),
      S('Fractions', [['Introduction', 'fraction circles (metal insets)']]),
      S('Measurement, time and money', []),
    ] },
  { level: 'childrens_house', name: 'Cultural', confidence: 'high',
    note: 'Called "cultural subjects" or "knowledge of the world". In Ghana, start with Ghana and Africa.',
    strands: [
      S('Geography', [['Land and water', 'sandpaper globe, coloured globe, land and water forms'], ['Maps', 'puzzle maps (world, continents, own country), flags'], ['Peoples of the world', 'pictures, cultural folders']]),
      S('History and time', [['Time', 'calendar, days, months, seasons'], ['Personal history', 'personal timeline, birthday walk']]),
      S('Botany', [['Plants', 'botany cabinet (leaf shapes), parts of a plant/flower/leaf/root, plant care']]),
      S('Zoology', [['Animals', 'living and non-living, vertebrate classes, parts of animals']]),
      S('Physical science', [['Simple experiments', 'sink and float, magnetic and non-magnetic, states of matter']]),
      S('Art', ['Drawing and painting', 'Clay and craft']),
      S('Music', [['Sound and rhythm', 'bells, songs, rhythm instruments, movement']]),
    ] },
  // ---------------------------------------------------------- 6-12
  { level: 'lower_elementary', name: 'Cosmic education and the Great Stories', confidence: 'high',
    note: 'The frame for every Elementary subject: each story opens a field of study.',
    strands: [
      S('The Five Great Stories', [
        ['The coming of the universe', 'opens astronomy, physics, chemistry, geology'],
        ['The coming of life', 'opens biology and the timeline of life'],
        ['The coming of human beings', 'opens history and the fundamental needs of humans'],
        ['The story of communication in signs (writing)', 'opens language'],
        ['The story of numbers', 'opens mathematics and geometry'],
      ]),
    ] },
  { level: 'lower_elementary', name: 'Language', confidence: 'medium',
    strands: [
      S('History of language and writing', []),
      S('Word study', ['Compound words', 'Prefixes and suffixes', 'Word families', 'Synonyms, antonyms, homonyms']),
      S('Function of words (grammar)', [['Parts of speech', 'grammar boxes, grammar symbols']]),
      S('Sentence analysis', [['Simple sentences', 'sentence analysis charts and arrows']]),
      S('Reading and literature', []),
      S('Writing', ['Spelling', 'Handwriting', 'Composition and research reports']),
    ] },
  { level: 'lower_elementary', name: 'Mathematics', confidence: 'medium',
    strands: [
      S('Numeration and the decimal system', [['Large numbers', 'golden beads, large bead frame, hierarchical material']]),
      S('Operations', [['Long multiplication and division', 'checkerboard, bead frames, racks and tubes']]),
      S('Number facts', []),
      S('Fractions', ['Equivalence', 'Operations with fractions']),
      S('Measurement, money and time', []),
      S('Data and graphs', []),
    ] },
  { level: 'lower_elementary', name: 'Geometry', confidence: 'medium',
    strands: [S('Lines, angles and polygons', [['Nomenclature', 'geometry sticks, geometric cabinet']]), S('Congruence, similarity and equivalence', [['Shapes', 'constructive triangles, metal insets']]), S('Area and perimeter', [])] },
  { level: 'lower_elementary', name: 'Geography', confidence: 'medium',
    strands: [S('Physical geography', ['Composition of the Earth', 'The sun and the Earth', 'Work of air and water']), S('Economic geography', ['Interdependence of peoples', 'Production and trade'])] },
  { level: 'lower_elementary', name: 'History', confidence: 'medium',
    strands: [S('Time', ['Clocks and calendars', 'Timelines']), S('The timeline of life', []), S('Early humans', []), S('Fundamental needs of humans', [])] },
  { level: 'lower_elementary', name: 'Biology', confidence: 'medium',
    strands: [S('Botany', ['Parts and functions of plants', 'Needs of plants', 'Classification of plants']), S('Zoology', ['Vertebrates and invertebrates', 'Body functions of animals', 'Classification of animals'])] },
  { level: 'upper_elementary', name: 'Language', confidence: 'medium',
    strands: [S('Advanced grammar', ['Verb tenses and moods', 'Clauses']), S('Sentence analysis', ['Complex and compound sentences']), S('Literature', []), S('Writing', ['Research writing', 'Creative writing', 'Persuasive writing']), S('Public speaking and drama', [])] },
  { level: 'upper_elementary', name: 'Mathematics', confidence: 'medium',
    strands: [
      S('Operations', ['Long division and multiplication (abstract)', 'Divisibility']),
      S('Multiples, factors and primes', []),
      S('Fractions and decimals', [['Operations', 'decimal board, fraction insets']]),
      S('Squaring and cubing', [['Powers', 'bead squares and cubes, cubing material']]),
      S('Square and cube roots', []),
      S('Negative numbers', [['Integers', 'snake game with negative beads']]),
      S('Non-decimal bases', []),
      S('Ratio, proportion and percentage', []),
      S('Introduction to algebra', []),
    ] },
  { level: 'upper_elementary', name: 'Geometry', confidence: 'medium',
    strands: [S('Angles and constructions', []), S('Theorem of Pythagoras', [['Proofs', 'Pythagoras plates']]), S('Area', [['Formulae', 'yellow area material']]), S('Volume', [['Formulae', 'volume cubes and solids']]), S('Circles', [])] },
  { level: 'upper_elementary', name: 'Geography', confidence: 'medium',
    strands: [S('Physical geography', ['Climate and biomes', 'Rivers and oceans']), S('Economic geography', ['Resources, production and trade', 'Ghana and Africa in the world economy'])] },
  { level: 'upper_elementary', name: 'History', confidence: 'medium',
    strands: [S('Early civilisations', ['Comparing civilisations through fundamental needs']), S('History of own country and region', ['Ghana: peoples, kingdoms, colonial period, independence']), S('Research projects', [])] },
  { level: 'upper_elementary', name: 'Biology and physical sciences', confidence: 'medium',
    strands: [S('Human body systems', []), S('Classification (kingdoms)', []), S('Ecology', []), S('Chemistry', ['States of matter', 'Elements and compounds']), S('Physics', ['Forces and simple machines', 'Light, sound, electricity'])] },
  // ---------------------------------------------------------- 12-15
  { level: 'adolescent', name: 'Adolescent programme (Erdkinder)', confidence: 'low',
    note: 'Few schools run it. Academic subjects usually follow the national or IGCSE syllabus inside Montessori occupations.',
    strands: [
      S('Occupations', ['Land-based work (farm, garden)', 'Micro-economy (running a small business)']),
      S('Self-expression', ['Music, art, drama, writing']),
      S('Psychic development', ['Moral education', 'Mathematics', 'Languages']),
      S('Preparation for adult life', ['Study of the Earth and living things', 'Study of human progress and civilisation', 'Humanities']),
    ] },
];

function run() {
  const written = []; const seen = new Set();
  for (const a of AREAS) {
    const lv = LEVELS[a.level];
    const slug = slugify(a.name);
    const key = `${a.level}/${slug}`;
    if (seen.has(key)) throw new Error(`duplicate file ${key}`);
    seen.add(key);
    written.push(writeJson(`montessori/${key}.json`, {
      schema_version: 1,
      curriculum: 'montessori',
      programme: a.level,
      subject_slug: slug,
      subject_name: a.name,
      level: lv.label,
      years: lv.years,
      ages: lv.ages,
      source: {
        title: 'Montessori curriculum (AMI and AMS training albums)',
        publisher: 'Association Montessori Internationale (AMI); American Montessori Society (AMS)',
        page_url: 'https://montessori-ami.org/',
        document_url: null,
        licence: 'no public syllabus; training albums are not published',
      },
      authored_on: today(),
      extraction_status: 'authored_from_knowledge_unverified',
      confidence: a.confidence,
      note: [
        'Authored from knowledge of the standard AMI/AMS albums; Montessori has no single public syllabus and schools vary. Check against a partner school\'s scope and sequence before writing content.',
        a.note,
      ].filter(Boolean).join(' '),
      kept: 'Areas, sub-areas and the names of typical materials. Lessons should be written as activities a child can do, since Montessori learning is hands-on.',
      strands: a.strands,
    }));
  }
  console.log(`montessori: ${written.length} files`);
}

run();
