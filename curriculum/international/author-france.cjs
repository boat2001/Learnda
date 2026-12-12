#!/usr/bin/env node
// Writes the French national curriculum (programmes de l'Éducation nationale),
// as followed by AEFE schools abroad such as the Lycée français d'Accra.
//
// education.gouv.fr, eduscol.education.fr and legifrance.gouv.fr refuse
// automated requests, so nothing here is extracted. The structure is authored
// from knowledge of the published programmes (Bulletin officiel) and marked
// unverified. Headings are kept in French, as they appear in the programmes,
// with an English gloss. Usage: node author-france.cjs
const { slugify, writeJson, today } = require('./lib/sources.cjs');

const CYCLES = {
  cycle_1: { label: 'Cycle 1 - cycle des apprentissages premiers (école maternelle)', classes: ['PS (petite section)', 'MS (moyenne section)', 'GS (grande section)'], ages: '3-6' },
  cycle_2: { label: 'Cycle 2 - cycle des apprentissages fondamentaux', classes: ['CP', 'CE1', 'CE2'], ages: '6-9' },
  cycle_3: { label: 'Cycle 3 - cycle de consolidation', classes: ['CM1', 'CM2', '6e'], ages: '9-12' },
  cycle_4: { label: 'Cycle 4 - cycle des approfondissements', classes: ['5e', '4e', '3e'], ages: '12-15' },
  lycee: { label: 'Lycée général', classes: ['2de (seconde)', '1re (première)', 'Tle (terminale)'], ages: '15-18' },
};

// [French heading, English gloss]
const S = (fr, en, sub = []) => ({ name: fr, name_en: en, sub_strands: sub.map(([f, e]) => ({ name: f, name_en: e })) });

const SUBJECTS = [
  // ---------------------------------------------------------- cycle 1
  { cycle: 'cycle_1', name: 'Domaines d\'apprentissage', en: 'Learning areas (nursery)', confidence: 'high',
    note: 'Nursery has five learning areas rather than subjects. Programme revised in 2021 and again from September 2025 (mathematics and language).',
    strands: [
      S('Mobiliser le langage dans toutes ses dimensions', 'Using language in all its forms', [['L\'oral', 'Speaking and listening'], ['L\'écrit', 'Early reading and writing']]),
      S('Agir, s\'exprimer, comprendre à travers l\'activité physique', 'Physical activity'),
      S('Agir, s\'exprimer, comprendre à travers les activités artistiques', 'Artistic activities', [['Les productions plastiques et visuelles', 'Visual art'], ['Univers sonores', 'Music and sound'], ['Le spectacle vivant', 'Performance']]),
      S('Acquérir les premiers outils mathématiques', 'Early mathematics', [['Découvrir les nombres et leurs utilisations', 'Numbers and their uses'], ['Explorer des formes, des grandeurs, des suites organisées', 'Shapes, sizes and patterns']]),
      S('Explorer le monde', 'Exploring the world', [['Se repérer dans le temps et l\'espace', 'Time and space'], ['Explorer le monde du vivant, des objets et de la matière', 'Living things, objects and materials']]),
    ] },
  // ---------------------------------------------------------- cycle 2
  { cycle: 'cycle_2', name: 'Français', en: 'French', confidence: 'high', note: 'New programme from September 2025, phased in by year.',
    strands: [S('Langage oral', 'Speaking and listening'), S('Lecture et compréhension de l\'écrit', 'Reading and comprehension'), S('Écriture', 'Writing'), S('Étude de la langue', 'Grammar, spelling and vocabulary', [['Grammaire', 'Grammar'], ['Orthographe', 'Spelling'], ['Lexique', 'Vocabulary']])] },
  { cycle: 'cycle_2', name: 'Mathématiques', en: 'Mathematics', confidence: 'high', note: 'New programme from September 2025, phased in by year.',
    strands: [S('Nombres, calcul et résolution de problèmes', 'Number, calculation and problem solving'), S('Grandeurs et mesures', 'Measures'), S('Espace et géométrie', 'Space and geometry'), S('Organisation et gestion de données', 'Data handling')] },
  { cycle: 'cycle_2', name: 'Questionner le monde', en: 'Exploring the world (science, history, geography)', confidence: 'high',
    strands: [S('Questionner le monde du vivant, de la matière et des objets', 'Living things, matter and objects'), S('Questionner l\'espace et le temps', 'Space and time'), S('Explorer les organisations du monde', 'How the world is organised')] },
  { cycle: 'cycle_2', name: 'Langues vivantes', en: 'Modern languages', confidence: 'high', strands: [S('Comprendre l\'oral', 'Listening'), S('S\'exprimer oralement en continu', 'Speaking'), S('Prendre part à une conversation', 'Conversation'), S('Découvrir quelques aspects culturels', 'Culture')] },
  { cycle: 'cycle_2', name: 'Enseignements artistiques', en: 'Arts', confidence: 'medium', strands: [S('Arts plastiques', 'Visual arts'), S('Éducation musicale', 'Music')] },
  { cycle: 'cycle_2', name: 'Éducation physique et sportive', en: 'Physical education', confidence: 'medium', strands: [] },
  { cycle: 'cycle_2', name: 'Enseignement moral et civique', en: 'Moral and civic education', confidence: 'medium', strands: [] },
  // ---------------------------------------------------------- cycle 3
  { cycle: 'cycle_3', name: 'Français', en: 'French', confidence: 'high', note: 'New programme for CM1-CM2 and 6e from September 2025, phased in by year.',
    strands: [S('Langage oral', 'Speaking and listening'), S('Lecture et compréhension de l\'écrit et de l\'image', 'Reading and comprehension of text and image'), S('Écriture', 'Writing'), S('Étude de la langue', 'Grammar, spelling and vocabulary'), S('Culture littéraire et artistique', 'Literary and artistic culture')] },
  { cycle: 'cycle_3', name: 'Mathématiques', en: 'Mathematics', confidence: 'high', note: 'New programme from September 2025, phased in by year.',
    strands: [S('Nombres, calcul et résolution de problèmes', 'Number, calculation and problem solving'), S('Grandeurs et mesures', 'Measures'), S('Espace et géométrie', 'Space and geometry'), S('Organisation et gestion de données', 'Data handling')] },
  { cycle: 'cycle_3', name: 'Sciences et technologie', en: 'Science and technology', confidence: 'high',
    strands: [S('Matière, mouvement, énergie, information', 'Matter, motion, energy, information'), S('Le vivant, sa diversité et les fonctions qui le caractérisent', 'Living things and their functions'), S('Matériaux et objets techniques', 'Materials and technical objects'), S('La planète Terre. Les êtres vivants dans leur environnement', 'Planet Earth and living things in their environment')] },
  { cycle: 'cycle_3', name: 'Histoire et géographie', en: 'History and geography', confidence: 'medium', note: 'Themes are set per year (CM1, CM2, 6e).',
    strands: [
      S('Histoire', 'History', [['CM1 - Et avant la France ?', 'Before France'], ['CM1 - Le temps des rois', 'The age of kings'], ['CM1 - Le temps de la Révolution et de l\'Empire', 'Revolution and Empire'], ['CM2 - Le temps de la République', 'The Republic'], ['CM2 - L\'âge industriel en France', 'The industrial age in France'], ['CM2 - La France, des guerres mondiales à l\'Union européenne', 'France from the world wars to the EU'], ['6e - La longue histoire de l\'humanité et des migrations', 'The long history of humanity and migration'], ['6e - Récits fondateurs, croyances et citoyenneté dans la Méditerranée antique au Ier millénaire avant J.-C.', 'Founding stories, beliefs and citizenship in the ancient Mediterranean'], ['6e - L\'empire romain dans le monde antique', 'The Roman Empire in the ancient world']]),
      S('Géographie', 'Geography', [['CM1 - Découvrir le(s) lieu(x) où j\'habite', 'Where I live'], ['CM1 - Se loger, travailler, se cultiver, avoir des loisirs en France', 'Living, working and leisure in France'], ['CM1 - Consommer en France', 'Consumption in France'], ['CM2 - Se déplacer', 'Getting around'], ['CM2 - Communiquer d\'un bout à l\'autre du monde grâce à l\'Internet', 'Communicating across the world'], ['CM2 - Mieux habiter', 'Living better'], ['6e - Habiter une métropole', 'Living in a metropolis'], ['6e - Habiter un espace de faible densité', 'Living in a sparsely populated area'], ['6e - Habiter les littoraux', 'Living on coasts'], ['6e - Le monde habité', 'The inhabited world']]),
    ] },
  { cycle: 'cycle_3', name: 'Langues vivantes', en: 'Modern languages', confidence: 'high', strands: [S('Écouter et comprendre', 'Listening'), S('Lire et comprendre', 'Reading'), S('Parler en continu', 'Speaking'), S('Écrire', 'Writing'), S('Réagir et dialoguer', 'Conversation'), S('Découvrir les aspects culturels d\'une langue vivante étrangère', 'Culture')] },
  { cycle: 'cycle_3', name: 'Enseignements artistiques', en: 'Arts', confidence: 'medium', strands: [S('Arts plastiques', 'Visual arts'), S('Éducation musicale', 'Music'), S('Histoire des arts', 'Art history')] },
  { cycle: 'cycle_3', name: 'Éducation physique et sportive', en: 'Physical education', confidence: 'medium', strands: [] },
  { cycle: 'cycle_3', name: 'Enseignement moral et civique', en: 'Moral and civic education', confidence: 'medium', strands: [] },
  // ---------------------------------------------------------- cycle 4
  { cycle: 'cycle_4', name: 'Français', en: 'French', confidence: 'high',
    strands: [S('Langage oral', 'Speaking and listening'), S('Lecture et compréhension de l\'écrit et de l\'image', 'Reading and comprehension'), S('Écriture', 'Writing'), S('Étude de la langue', 'Grammar, spelling and vocabulary'), S('Culture littéraire et artistique', 'Literary and artistic culture', [['Se chercher, se construire', 'Finding oneself'], ['Vivre en société, participer à la société', 'Living in society'], ['Regarder le monde, inventer des mondes', 'Seeing the world, inventing worlds'], ['Agir sur le monde', 'Acting on the world']])] },
  { cycle: 'cycle_4', name: 'Mathématiques', en: 'Mathematics', confidence: 'high',
    strands: [S('Nombres et calculs', 'Number and calculation'), S('Organisation et gestion de données, fonctions', 'Data and functions'), S('Grandeurs et mesures', 'Measures'), S('Espace et géométrie', 'Space and geometry'), S('Algorithmique et programmation', 'Algorithms and programming')] },
  { cycle: 'cycle_4', name: 'Physique-chimie', en: 'Physics and chemistry', confidence: 'high',
    strands: [S('Organisation et transformations de la matière', 'Matter and its transformations'), S('Mouvement et interactions', 'Motion and interactions'), S('L\'énergie et ses conversions', 'Energy and its conversions'), S('Des signaux pour observer et communiquer', 'Signals for observing and communicating')] },
  { cycle: 'cycle_4', name: 'Sciences de la vie et de la Terre', en: 'Life and Earth sciences', confidence: 'high',
    strands: [S('La planète Terre, l\'environnement et l\'action humaine', 'Planet Earth, environment and human activity'), S('Le vivant et son évolution', 'Living things and evolution'), S('Le corps humain et la santé', 'The human body and health')] },
  { cycle: 'cycle_4', name: 'Technologie', en: 'Technology', confidence: 'medium', note: 'Technology was removed from 6e in 2023 and is taught in cycle 4 only.',
    strands: [S('Design, innovation et créativité', 'Design, innovation and creativity'), S('Les objets techniques, les services et les changements induits dans la société', 'Technical objects and their effect on society'), S('La modélisation et la simulation des objets et systèmes techniques', 'Modelling and simulation'), S('L\'informatique et la programmation', 'Computing and programming')] },
  { cycle: 'cycle_4', name: 'Histoire et géographie', en: 'History and geography', confidence: 'medium', note: 'Themes are set per year (5e, 4e, 3e).',
    strands: [
      S('Histoire', 'History', [['5e - Chrétientés et islam (VIe-XIIIe siècles), des mondes en contact', 'Christendom and Islam, worlds in contact'], ['5e - Société, Église et pouvoir politique dans l\'Occident féodal (XIe-XVe siècles)', 'Society, Church and power in the feudal West'], ['5e - Transformations de l\'Europe et ouverture sur le monde aux XVIe et XVIIe siècles', 'Europe and the wider world, 16th-17th centuries'], ['4e - Le XVIIIe siècle. Expansions, Lumières et révolutions', 'The 18th century: expansion, Enlightenment, revolutions'], ['4e - L\'Europe et le monde au XIXe siècle', 'Europe and the world in the 19th century'], ['4e - Société, culture et politique dans la France du XIXe siècle', '19th-century France'], ['3e - L\'Europe, un théâtre majeur des guerres totales (1914-1945)', 'Europe and the total wars, 1914-1945'], ['3e - Le monde depuis 1945', 'The world since 1945'], ['3e - Françaises et Français dans une République repensée', 'The French in a reshaped Republic']]),
      S('Géographie', 'Geography', [['5e - La question démographique et l\'inégal développement', 'Population and unequal development'], ['5e - Des ressources limitées, à gérer et à renouveler', 'Limited resources'], ['5e - Prévenir les risques, s\'adapter au changement global', 'Risks and global change'], ['4e - L\'urbanisation du monde', 'Urbanisation'], ['4e - Les mobilités humaines transnationales', 'International migration'], ['4e - Des espaces transformés par la mondialisation', 'Spaces changed by globalisation'], ['3e - Dynamiques territoriales de la France contemporaine', 'France\'s regions today'], ['3e - Pourquoi et comment aménager le territoire ?', 'Planning the territory'], ['3e - La France et l\'Union européenne', 'France and the European Union']]),
    ] },
  { cycle: 'cycle_4', name: 'Langues vivantes', en: 'Modern languages', confidence: 'high', strands: [S('Écouter et comprendre', 'Listening'), S('Lire et comprendre', 'Reading'), S('Parler en continu', 'Speaking'), S('Écrire', 'Writing'), S('Réagir et dialoguer', 'Conversation'), S('Découvrir les aspects culturels', 'Culture')] },
  { cycle: 'cycle_4', name: 'Enseignements artistiques', en: 'Arts', confidence: 'medium', strands: [S('Arts plastiques', 'Visual arts'), S('Éducation musicale', 'Music'), S('Histoire des arts', 'Art history')] },
  { cycle: 'cycle_4', name: 'Éducation physique et sportive', en: 'Physical education', confidence: 'medium', strands: [] },
  { cycle: 'cycle_4', name: 'Enseignement moral et civique', en: 'Moral and civic education', confidence: 'medium', strands: [] },
  // ---------------------------------------------------------- lycée
  { cycle: 'lycee', name: 'Mathématiques (seconde)', en: 'Mathematics (2de)', confidence: 'high', classes: ['2de'],
    strands: [S('Nombres et calculs', 'Number and calculation'), S('Géométrie', 'Geometry'), S('Fonctions', 'Functions'), S('Statistiques et probabilités', 'Statistics and probability'), S('Algorithmique et programmation', 'Algorithms and programming')] },
  { cycle: 'lycee', name: 'Spécialité mathématiques', en: 'Mathematics (specialism, 1re-Tle)', slug: 'mathematics_specialism', confidence: 'high', classes: ['1re', 'Tle'],
    strands: [S('Algèbre', 'Algebra'), S('Analyse', 'Analysis'), S('Géométrie', 'Geometry'), S('Probabilités et statistiques', 'Probability and statistics'), S('Algorithmique et programmation', 'Algorithms and programming')] },
  { cycle: 'lycee', name: 'Physique-chimie', en: 'Physics and chemistry (2de and specialism)', confidence: 'high', classes: ['2de', '1re', 'Tle'],
    strands: [S('Constitution et transformations de la matière', 'Matter and its transformations'), S('Mouvement et interactions', 'Motion and interactions'), S('L\'énergie : conversions et transferts', 'Energy: conversions and transfers'), S('Ondes et signaux', 'Waves and signals')] },
  { cycle: 'lycee', name: 'Sciences de la vie et de la Terre', en: 'Life and Earth sciences (2de and specialism)', confidence: 'high', classes: ['2de', '1re', 'Tle'],
    strands: [S('La Terre, la vie et l\'organisation du vivant', 'Earth, life and the organisation of living things'), S('Enjeux contemporains de la planète', 'Contemporary planetary issues'), S('Corps humain et santé', 'The human body and health')] },
  { cycle: 'lycee', name: 'Enseignement scientifique', en: 'Science (common core, 1re-Tle)', confidence: 'medium', classes: ['1re', 'Tle'],
    strands: [S('Une longue histoire de la matière', 'The long history of matter'), S('Le Soleil, notre source d\'énergie', 'The Sun, our energy source'), S('La Terre, un astre singulier', 'Earth, a singular planet'), S('Son et musique, porteurs d\'information', 'Sound and music'), S('Science, climat et société', 'Science, climate and society'), S('Le futur des énergies', 'The future of energy'), S('Une histoire du vivant', 'A history of life')] },
  { cycle: 'lycee', name: 'Sciences économiques et sociales', en: 'Economic and social sciences', confidence: 'medium', classes: ['2de', '1re', 'Tle'],
    strands: [S('Science économique', 'Economics'), S('Sociologie et science politique', 'Sociology and political science'), S('Regards croisés', 'Cross-disciplinary questions')] },
  { cycle: 'lycee', name: 'Numérique et sciences informatiques', en: 'Computer science (specialism)', confidence: 'medium', classes: ['1re', 'Tle'],
    strands: [S('Histoire de l\'informatique', 'History of computing'), S('Représentation des données', 'Data representation'), S('Traitement de données en tables', 'Tabular data'), S('Interactions entre l\'homme et la machine sur le Web', 'The web'), S('Architectures matérielles et systèmes d\'exploitation', 'Hardware and operating systems'), S('Langages et programmation', 'Languages and programming'), S('Algorithmique', 'Algorithms')] },
  { cycle: 'lycee', name: 'Sciences numériques et technologie', en: 'Digital science and technology (2de)', confidence: 'medium', classes: ['2de'],
    strands: [S('Internet', 'The Internet'), S('Le Web', 'The Web'), S('Les réseaux sociaux', 'Social networks'), S('Les données structurées et leur traitement', 'Structured data'), S('Localisation, cartographie et mobilité', 'Location and mapping'), S('Informatique embarquée et objets connectés', 'Embedded systems and IoT'), S('La photographie numérique', 'Digital photography')] },
  { cycle: 'lycee', name: 'Français', en: 'French (2de-1re; examined at the épreuve anticipée)', confidence: 'medium', classes: ['2de', '1re'],
    strands: [S('La poésie du XIXe siècle au XXIe siècle', 'Poetry, 19th-21st centuries'), S('La littérature d\'idées du XVIe siècle au XVIIIe siècle', 'Literature of ideas, 16th-18th centuries'), S('Le roman et le récit du Moyen Âge au XXIe siècle', 'The novel and narrative'), S('Le théâtre du XVIIe siècle au XXIe siècle', 'Theatre, 17th-21st centuries')] },
  { cycle: 'lycee', name: 'Philosophie', en: 'Philosophy (Tle)', confidence: 'medium', classes: ['Tle'], strands: [S('Notions', 'Concepts studied'), S('Repères', 'Key distinctions'), S('Auteurs', 'Set authors')] },
  { cycle: 'lycee', name: 'Histoire-géographie', en: 'History and geography (common core)', confidence: 'low', classes: ['2de', '1re', 'Tle'], strands: [S('Histoire', 'History'), S('Géographie', 'Geography')] },
];

const LYCEE_STRUCTURE = {
  seconde: 'Common core for all students, including SNT and SES; choice of specialisms at the end of 2de.',
  premiere: 'Common core plus three specialisms (4 hours each).',
  terminale: 'Common core plus two of the three specialisms kept (6 hours each), grand oral at the baccalauréat.',
  specialites: ['Arts', 'Biologie-écologie (agricultural lycées)', 'Histoire-géographie, géopolitique et sciences politiques', 'Humanités, littérature et philosophie', 'Langues, littératures et cultures étrangères et régionales', 'Littérature et langues et cultures de l\'Antiquité', 'Mathématiques', 'Numérique et sciences informatiques', 'Physique-chimie', 'Sciences de la vie et de la Terre', 'Sciences de l\'ingénieur', 'Sciences économiques et sociales', 'Éducation physique, pratiques et culture sportives'],
  options_terminale: ['Mathématiques expertes', 'Mathématiques complémentaires', 'Droit et grands enjeux du monde contemporain'],
};

function run() {
  const written = [];
  const seen = new Set();
  for (const s of SUBJECTS) {
    const cycle = CYCLES[s.cycle];
    const key = `${s.cycle}/${s.slug || slugify(s.en.replace(/\(.*?\)/g, ''))}`;
    if (seen.has(key)) throw new Error(`duplicate file ${key}`);
    seen.add(key);
    const slug = s.slug || slugify(s.en.replace(/\(.*?\)/g, ''));
    written.push(writeJson(`france/${s.cycle}/${slug}.json`, {
      schema_version: 1,
      curriculum: 'france_education_nationale',
      programme: s.cycle,
      subject_slug: slug,
      subject_name: s.name,
      subject_name_en: s.en,
      cycle: cycle.label,
      classes: s.classes || cycle.classes,
      ages: cycle.ages,
      source: {
        title: `Programme ${s.cycle === 'lycee' ? 'du lycée général' : `du ${cycle.label.split(' - ')[0].toLowerCase()}`} : ${s.name}`,
        publisher: 'Ministère de l\'Éducation nationale (France), Bulletin officiel',
        page_url: s.cycle === 'lycee' ? 'https://eduscol.education.fr/1723/programmes-et-ressources-au-lycee-general-et-technologique' : 'https://eduscol.education.fr/83/j-enseigne-au-cycle-1',
        document_url: null,
        licence: 'official text (Bulletin officiel); headings only kept',
      },
      authored_on: today(),
      extraction_status: 'authored_from_knowledge_unverified',
      confidence: s.confidence,
      note: [
        'Authored from knowledge of the Bulletin officiel programmes, not extracted: the ministry sites refuse automated requests. Check against the current programme (or the Lycée français d\'Accra) before writing content.',
        s.note,
      ].filter(Boolean).join(' '),
      lycee_structure: s.cycle === 'lycee' ? LYCEE_STRUCTURE : undefined,
      strands: s.strands,
    }));
  }
  console.log(`france: ${written.length} files`);
}

run();
