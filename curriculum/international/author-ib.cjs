#!/usr/bin/env node
// Writes the International Baccalaureate (IB) programme structures.
//
// ibo.org refuses automated downloads and IB subject guides are only issued to
// IB World Schools (Programme Resource Centre), so nothing here is extracted.
// The structure below is authored from knowledge of the current guides and is
// marked unverified: check each file against a partner IB school's guide
// before content is written against it. Only headings are recorded; no guide
// text is reproduced. Usage: node author-ib.cjs
const { slugify, writeJson, today } = require('./lib/sources.cjs');

const IB = 'https://www.ibo.org/programmes';
const base = (programme, subject, extra = {}) => ({
  schema_version: 1,
  curriculum: 'ib',
  programme,
  subject_slug: slugify(subject.name),
  subject_name: subject.name,
  ...extra,
  source: {
    title: subject.guide || `IB ${programme.toUpperCase()} ${subject.name}`,
    publisher: 'International Baccalaureate Organization',
    page_url: subject.page || `${IB}/${{ pyp: 'primary-years-programme', myp: 'middle-years-programme', dp: 'diploma-programme', cp: 'career-related-programme' }[programme]}/`,
    document_url: null,
    licence: 'all_rights_reserved',
    access: 'subject guides restricted to IB World Schools (Programme Resource Centre)',
  },
  authored_on: today(),
  extraction_status: 'authored_from_knowledge_unverified',
  confidence: subject.confidence || 'medium',
  note: [
    'Authored from knowledge of the IB guide, not extracted: ibo.org refuses automated requests and guides are for IB schools only. Check against a partner school\'s current guide before writing content.',
    subject.note,
  ].filter(Boolean).join(' '),
});

// ------------------------------------------------------------------- PYP
const PYP_YEARS = ['PYP 1 (age 3-4)', 'PYP 2', 'PYP 3', 'PYP 4', 'PYP 5', 'PYP 6', 'PYP 7', 'PYP 8 (age 11-12)'];
const PYP_FRAMEWORK = {
  transdisciplinary_themes: ['Who we are', 'Where we are in place and time', 'How we express ourselves', 'How the world works', 'How we organize ourselves', 'Sharing the planet'],
  key_concepts: ['Form', 'Function', 'Causation', 'Change', 'Connection', 'Perspective', 'Responsibility'],
  approaches_to_learning: ['Thinking skills', 'Research skills', 'Communication skills', 'Social skills', 'Self-management skills'],
  learner_profile: ['Inquirers', 'Knowledgeable', 'Thinkers', 'Communicators', 'Principled', 'Open-minded', 'Caring', 'Risk-takers', 'Balanced', 'Reflective'],
  culminating: 'PYP exhibition (final year)',
};
const PYP_SUBJECTS = [
  { name: 'Language', confidence: 'high', strands: [
    { name: 'Oral language', sub_strands: ['Listening', 'Speaking'] },
    { name: 'Visual language', sub_strands: ['Viewing', 'Presenting'] },
    { name: 'Written language', sub_strands: ['Reading', 'Writing'] },
  ] },
  { name: 'Mathematics', confidence: 'high', strands: [
    { name: 'Number', sub_strands: [] },
    { name: 'Pattern and function', sub_strands: [] },
    { name: 'Measurement', sub_strands: [] },
    { name: 'Shape and space', sub_strands: [] },
    { name: 'Data handling', sub_strands: [] },
  ] },
  { name: 'Science', confidence: 'high', strands: [
    { name: 'Living things', sub_strands: [] },
    { name: 'Earth and space', sub_strands: [] },
    { name: 'Materials and matter', sub_strands: [] },
    { name: 'Forces and energy', sub_strands: [] },
  ] },
  { name: 'Social studies', confidence: 'high', strands: [
    { name: 'Human systems and economic activities', sub_strands: [] },
    { name: 'Social organization and culture', sub_strands: [] },
    { name: 'Continuity and change through time', sub_strands: [] },
    { name: 'Human and natural environments', sub_strands: [] },
    { name: 'Resources and the environment', sub_strands: [] },
  ] },
  { name: 'Arts', confidence: 'medium', note: 'Four arts forms, each taught through two strands.', strands: [
    { name: 'Responding', sub_strands: ['Dance', 'Drama', 'Music', 'Visual arts'] },
    { name: 'Creating', sub_strands: ['Dance', 'Drama', 'Music', 'Visual arts'] },
  ] },
  { name: 'Personal, social and physical education', confidence: 'high', strands: [
    { name: 'Identity', sub_strands: [] },
    { name: 'Active living', sub_strands: [] },
    { name: 'Interactions', sub_strands: [] },
  ] },
];

// ------------------------------------------------------------------- MYP
const MYP_YEARS = ['MYP 1 (age 11-12)', 'MYP 2', 'MYP 3', 'MYP 4', 'MYP 5 (age 15-16)'];
const MYP_FRAMEWORK = {
  key_concepts: ['Aesthetics', 'Change', 'Communication', 'Communities', 'Connections', 'Creativity', 'Culture', 'Development', 'Form', 'Global interactions', 'Identity', 'Logic', 'Perspective', 'Relationships', 'Systems', 'Time, place and space'],
  global_contexts: ['Identities and relationships', 'Orientation in space and time', 'Personal and cultural expression', 'Scientific and technical innovation', 'Globalization and sustainability', 'Fairness and development'],
  approaches_to_learning: ['Communication', 'Collaboration', 'Organization', 'Affective', 'Reflection', 'Information literacy', 'Media literacy', 'Critical thinking', 'Creative thinking', 'Transfer'],
  core: ['Personal project (MYP 5)', 'Community project (MYP 3 or 4, where the school runs it)', 'Service as action', 'Interdisciplinary learning'],
  assessment: 'Each subject group is assessed against four criteria (A-D), each scored 0-8.',
};
// MYP has no prescribed content: schools write units against the criteria,
// key concepts and the group's related concepts. Content strands, where the
// guide gives a framework (mathematics, sciences), are listed as strands.
const MYP_GROUPS = [
  { name: 'Language and literature', confidence: 'high', criteria: ['Analysing', 'Organizing', 'Producing text', 'Using language'] },
  { name: 'Language acquisition', confidence: 'high', criteria: ['Listening', 'Reading', 'Speaking', 'Writing'], note: 'Taught in phases (emergent, capable, proficient) rather than years.' },
  { name: 'Individuals and societies', confidence: 'high', criteria: ['Knowing and understanding', 'Investigating', 'Communicating', 'Thinking critically'],
    strands: [{ name: 'Integrated humanities', sub_strands: ['History', 'Geography', 'Economics', 'Civics and government', 'Philosophy'] }] },
  { name: 'Sciences', confidence: 'high', criteria: ['Knowing and understanding', 'Inquiring and designing', 'Processing and evaluating', 'Reflecting on the impacts of science'],
    strands: [{ name: 'Biology', sub_strands: [] }, { name: 'Chemistry', sub_strands: [] }, { name: 'Physics', sub_strands: [] }, { name: 'Integrated sciences (MYP 1-3 in many schools)', sub_strands: [] }] },
  { name: 'Mathematics', confidence: 'high', criteria: ['Knowing and understanding', 'Investigating patterns', 'Communicating', 'Applying mathematics in real-life contexts'],
    note: 'Standard and extended mathematics in MYP 4-5.',
    strands: [
      { name: 'Number', sub_strands: [] },
      { name: 'Algebra', sub_strands: [] },
      { name: 'Geometry and trigonometry', sub_strands: [] },
      { name: 'Statistics and probability', sub_strands: [] },
      { name: 'Discrete mathematics', sub_strands: [] },
    ] },
  { name: 'Arts', confidence: 'medium', criteria: ['Investigating', 'Developing', 'Creating or performing', 'Evaluating'],
    strands: [{ name: 'Visual arts', sub_strands: [] }, { name: 'Performing arts', sub_strands: ['Music', 'Drama', 'Dance'] }] },
  { name: 'Physical and health education', confidence: 'high', criteria: ['Knowing and understanding', 'Planning for performance', 'Applying and performing', 'Reflecting and improving performance'] },
  { name: 'Design', confidence: 'high', criteria: ['Inquiring and analysing', 'Developing ideas', 'Creating the solution', 'Evaluating'],
    strands: [{ name: 'Digital design', sub_strands: [] }, { name: 'Product design', sub_strands: [] }] },
];

// -------------------------------------------------------------------- DP
const DP_YEARS = ['DP 1 (age 16-17)', 'DP 2 (age 17-19)'];
const DP_GROUPS = {
  1: 'Studies in language and literature',
  2: 'Language acquisition',
  3: 'Individuals and societies',
  4: 'Sciences',
  5: 'Mathematics',
  6: 'The arts',
};
// Each topic: [code, name, 'HL' when higher level only].
const DP_SUBJECTS = [
  { group: 4, name: 'Biology', guide: 'Biology guide (first assessment 2025)', confidence: 'high',
    note: 'Organised by four themes across four levels of organisation (molecules, cells, organisms, ecosystems).',
    strands: [
      { name: 'Unity and diversity', code: 'A', topics: [['A1.1', 'Water'], ['A1.2', 'Nucleic acids'], ['A2.1', 'Origins of cells', 'HL'], ['A2.2', 'Cell structure'], ['A2.3', 'Viruses', 'HL'], ['A3.1', 'Diversity of organisms'], ['A3.2', 'Classification and cladistics', 'HL'], ['A4.1', 'Evolution and speciation'], ['A4.2', 'Conservation of biodiversity']] },
      { name: 'Form and function', code: 'B', topics: [['B1.1', 'Carbohydrates and lipids'], ['B1.2', 'Proteins'], ['B2.1', 'Membranes and membrane transport'], ['B2.2', 'Organelles and compartmentalization'], ['B2.3', 'Cell specialization'], ['B3.1', 'Gas exchange'], ['B3.2', 'Transport'], ['B3.3', 'Muscle and motility', 'HL'], ['B4.1', 'Adaptation to environment'], ['B4.2', 'Ecological niches']] },
      { name: 'Interaction and interdependence', code: 'C', topics: [['C1.1', 'Enzymes and metabolism'], ['C1.2', 'Cell respiration'], ['C1.3', 'Photosynthesis'], ['C2.1', 'Chemical signalling', 'HL'], ['C2.2', 'Neural signalling'], ['C3.1', 'Integration of body systems'], ['C3.2', 'Defence against disease'], ['C4.1', 'Populations and communities'], ['C4.2', 'Transfers of energy and matter']] },
      { name: 'Continuity and change', code: 'D', topics: [['D1.1', 'DNA replication'], ['D1.2', 'Protein synthesis'], ['D1.3', 'Mutations and gene editing'], ['D2.1', 'Cell and nuclear division'], ['D2.2', 'Gene expression', 'HL'], ['D2.3', 'Water potential'], ['D3.1', 'Reproduction'], ['D3.2', 'Inheritance'], ['D3.3', 'Homeostasis'], ['D4.1', 'Natural selection'], ['D4.2', 'Stability and change'], ['D4.3', 'Climate change']] },
    ] },
  { group: 4, name: 'Chemistry', guide: 'Chemistry guide (first assessment 2025)', confidence: 'high',
    strands: [
      { name: 'Structure 1. Models of the particulate nature of matter', code: 'S1', topics: [['S1.1', 'Introduction to the particulate nature of matter'], ['S1.2', 'The nuclear atom'], ['S1.3', 'Electron configurations'], ['S1.4', 'Counting particles by mass: the mole'], ['S1.5', 'Ideal gases']] },
      { name: 'Structure 2. Models of bonding and structure', code: 'S2', topics: [['S2.1', 'The ionic model'], ['S2.2', 'The covalent model'], ['S2.3', 'The metallic model'], ['S2.4', 'From models to materials']] },
      { name: 'Structure 3. Classification of matter', code: 'S3', topics: [['S3.1', 'The periodic table: classification of elements'], ['S3.2', 'Functional groups: classification of organic compounds']] },
      { name: 'Reactivity 1. What drives chemical reactions?', code: 'R1', topics: [['R1.1', 'Measuring enthalpy changes'], ['R1.2', 'Energy cycles in reactions'], ['R1.3', 'Energy from fuels'], ['R1.4', 'Entropy and spontaneity', 'HL']] },
      { name: 'Reactivity 2. How much, how fast and how far?', code: 'R2', topics: [['R2.1', 'How much? The amount of chemical change'], ['R2.2', 'How fast? The rate of chemical change'], ['R2.3', 'How far? The extent of chemical change']] },
      { name: 'Reactivity 3. What are the mechanisms of chemical change?', code: 'R3', topics: [['R3.1', 'Proton transfer reactions'], ['R3.2', 'Electron transfer reactions'], ['R3.3', 'Electron sharing reactions'], ['R3.4', 'Electron-pair sharing reactions']] },
    ] },
  { group: 4, name: 'Physics', guide: 'Physics guide (first assessment 2025)', confidence: 'high',
    strands: [
      { name: 'Space, time and motion', code: 'A', topics: [['A.1', 'Kinematics'], ['A.2', 'Forces and momentum'], ['A.3', 'Work, energy and power'], ['A.4', 'Rigid body mechanics', 'HL'], ['A.5', 'Galilean and special relativity', 'HL']] },
      { name: 'The particulate nature of matter', code: 'B', topics: [['B.1', 'Thermal energy transfers'], ['B.2', 'Greenhouse effect'], ['B.3', 'Gas laws'], ['B.4', 'Thermodynamics', 'HL'], ['B.5', 'Current and circuits']] },
      { name: 'Wave behaviour', code: 'C', topics: [['C.1', 'Simple harmonic motion'], ['C.2', 'Wave model'], ['C.3', 'Wave phenomena'], ['C.4', 'Standing waves and resonance'], ['C.5', 'Doppler effect']] },
      { name: 'Fields', code: 'D', topics: [['D.1', 'Gravitational fields'], ['D.2', 'Electric and magnetic fields'], ['D.3', 'Motion in electromagnetic fields'], ['D.4', 'Induction', 'HL']] },
      { name: 'Nuclear and quantum physics', code: 'E', topics: [['E.1', 'Structure of the atom'], ['E.2', 'Quantum physics', 'HL'], ['E.3', 'Radioactive decay'], ['E.4', 'Fission'], ['E.5', 'Fusion and stars']] },
    ] },
  { group: 4, name: 'Computer science', guide: 'Computer science guide (first assessment 2027)', confidence: 'medium',
    note: 'New guide; topic names should be confirmed against the published version.',
    strands: [
      { name: 'Concepts of computer science', code: 'A', topics: [['A1', 'Computer fundamentals'], ['A2', 'Networks'], ['A3', 'Databases'], ['A4', 'Machine learning']] },
      { name: 'Computational thinking and problem-solving', code: 'B', topics: [['B1', 'Computational thinking'], ['B2', 'Programming'], ['B3', 'Object-oriented programming'], ['B4', 'Abstract data types', 'HL']] },
    ] },
  { group: 4, name: 'Design technology', guide: 'Design technology guide', confidence: 'low',
    note: 'A new guide is being introduced; only the subject is recorded until a school copy is checked.', strands: [] },
  { group: 4, name: 'Sports, exercise and health science', guide: 'Sports, exercise and health science guide', confidence: 'low',
    note: 'A new guide is being introduced; only the subject is recorded until a school copy is checked.', strands: [] },
  { group: 3, name: 'Environmental systems and societies', guide: 'Environmental systems and societies guide (first assessment 2026)', confidence: 'medium',
    note: 'Interdisciplinary: counts for group 3 or group 4. Offered at SL and HL from 2026.',
    strands: [
      { name: 'Foundation', code: '1', topics: [['1.1', 'Perspectives'], ['1.2', 'Systems'], ['1.3', 'Sustainability']] },
      { name: 'Ecology', code: '2', topics: [] },
      { name: 'Biodiversity and conservation', code: '3', topics: [] },
      { name: 'Water', code: '4', topics: [] },
      { name: 'Land', code: '5', topics: [] },
      { name: 'Atmosphere and climate change', code: '6', topics: [] },
      { name: 'Natural resources', code: '7', topics: [] },
      { name: 'Human populations and urban systems', code: '8', topics: [] },
      { name: 'HL lenses', code: 'HL', topics: [['HL.a', 'Environmental law', 'HL'], ['HL.b', 'Environmental economics', 'HL'], ['HL.c', 'Environmental ethics', 'HL']] },
    ] },
  { group: 5, name: 'Mathematics: analysis and approaches', guide: 'Mathematics: analysis and approaches guide (first assessment 2021)', confidence: 'high',
    strands: [
      { name: 'Number and algebra', code: '1', topics: [] },
      { name: 'Functions', code: '2', topics: [] },
      { name: 'Geometry and trigonometry', code: '3', topics: [] },
      { name: 'Statistics and probability', code: '4', topics: [] },
      { name: 'Calculus', code: '5', topics: [] },
    ] },
  { group: 5, name: 'Mathematics: applications and interpretation', guide: 'Mathematics: applications and interpretation guide (first assessment 2021)', confidence: 'high',
    strands: [
      { name: 'Number and algebra', code: '1', topics: [] },
      { name: 'Functions', code: '2', topics: [] },
      { name: 'Geometry and trigonometry', code: '3', topics: [] },
      { name: 'Statistics and probability', code: '4', topics: [] },
      { name: 'Calculus', code: '5', topics: [] },
    ] },
  { group: 3, name: 'Economics', guide: 'Economics guide (first assessment 2022)', confidence: 'high',
    strands: [
      { name: 'Introduction to economics', code: '1', topics: [['1.1', 'What is economics?'], ['1.2', 'How do economists approach the world?']] },
      { name: 'Microeconomics', code: '2', topics: [['2.1', 'Demand'], ['2.2', 'Supply'], ['2.3', 'Competitive market equilibrium'], ['2.4', 'Critique of the maximizing behaviour of consumers and producers', 'HL'], ['2.5', 'Elasticity of demand'], ['2.6', 'Elasticity of supply'], ['2.7', 'Role of government in microeconomics'], ['2.8', 'Market failure: externalities and common pool or common access resources'], ['2.9', 'Market failure: public goods'], ['2.10', 'Market failure: asymmetric information', 'HL'], ['2.11', 'Market failure: market power', 'HL'], ['2.12', 'The market\'s inability to achieve equity', 'HL']] },
      { name: 'Macroeconomics', code: '3', topics: [['3.1', 'Measuring economic activity and illustrating its variations'], ['3.2', 'Variations in economic activity: aggregate demand and aggregate supply'], ['3.3', 'Macroeconomic objectives'], ['3.4', 'Economics of inequality and poverty'], ['3.5', 'Demand management (demand-side policies): monetary policy'], ['3.6', 'Demand management: fiscal policy'], ['3.7', 'Supply-side policies']] },
      { name: 'The global economy', code: '4', topics: [['4.1', 'Benefits of international trade'], ['4.2', 'Types of trade protection'], ['4.3', 'Arguments for and against trade control/protection'], ['4.4', 'Economic integration'], ['4.5', 'Exchange rates'], ['4.6', 'Balance of payments'], ['4.7', 'Sustainable development'], ['4.8', 'Measuring development'], ['4.9', 'Barriers to economic growth and/or economic development'], ['4.10', 'Economic growth and/or economic development strategies']] },
    ] },
  { group: 3, name: 'Business management', guide: 'Business management guide (first assessment 2024)', confidence: 'high',
    strands: [
      { name: 'Introduction to business management', code: '1', topics: [['1.1', 'Introduction to business management'], ['1.2', 'Types of business entities'], ['1.3', 'Business objectives'], ['1.4', 'Stakeholders'], ['1.5', 'Growth and evolution'], ['1.6', 'Multinational companies (MNCs)']] },
      { name: 'Human resource management', code: '2', topics: [['2.1', 'Introduction to human resource management'], ['2.2', 'Organizational structure'], ['2.3', 'Leadership and management'], ['2.4', 'Motivation and demotivation'], ['2.5', 'Organizational (corporate) culture', 'HL'], ['2.6', 'Communication'], ['2.7', 'Industrial/employee relations', 'HL']] },
      { name: 'Finance and accounts', code: '3', topics: [['3.1', 'Introduction to finance'], ['3.2', 'Sources of finance'], ['3.3', 'Costs and revenues'], ['3.4', 'Final accounts'], ['3.5', 'Profitability and liquidity ratio analysis'], ['3.6', 'Debt/efficiency ratio analysis', 'HL'], ['3.7', 'Cash flow'], ['3.8', 'Investment appraisal'], ['3.9', 'Budgets', 'HL']] },
      { name: 'Marketing', code: '4', topics: [['4.1', 'Introduction to marketing'], ['4.2', 'Marketing planning'], ['4.3', 'Sales forecasting', 'HL'], ['4.4', 'Market research'], ['4.5', 'The seven Ps of the marketing mix'], ['4.6', 'International marketing', 'HL']] },
      { name: 'Operations management', code: '5', topics: [['5.1', 'Introduction to operations management'], ['5.2', 'Operations methods'], ['5.3', 'Lean production and quality management', 'HL'], ['5.4', 'Location'], ['5.5', 'Break-even analysis'], ['5.6', 'Production planning', 'HL'], ['5.7', 'Crisis management and contingency planning', 'HL'], ['5.8', 'Research and development', 'HL'], ['5.9', 'Management information systems', 'HL']] },
    ] },
  { group: 3, name: 'History', guide: 'History guide (first assessment 2017, updated 2020)', confidence: 'medium',
    note: 'Schools choose one prescribed subject, two world history topics and (HL) one regional option. A revised guide may be in development.',
    strands: [
      { name: 'Prescribed subjects', code: 'PS', topics: [['PS1', 'Military leaders'], ['PS2', 'Conquest and its impact'], ['PS3', 'The move to global war'], ['PS4', 'Rights and protest'], ['PS5', 'Conflict and intervention']] },
      { name: 'World history topics', code: 'WH', topics: [['WH1', 'Society and economy (750-1400)'], ['WH2', 'Causes and effects of medieval wars (750-1500)'], ['WH3', 'Dynasties and rulers (750-1500)'], ['WH4', 'Societies in transition (1400-1700)'], ['WH5', 'Early modern states (1450-1789)'], ['WH6', 'Causes and effects of early modern wars (1500-1750)'], ['WH7', 'Origins, development and impact of industrialization (1750-2005)'], ['WH8', 'Independence movements (1800-2000)'], ['WH9', 'Evolution and development of democratic states (1848-2000)'], ['WH10', 'Authoritarian states (20th century)'], ['WH11', 'Causes and effects of 20th-century wars'], ['WH12', 'The Cold War: superpower tensions and rivalries (20th century)']] },
      { name: 'HL regional options', code: 'HL', topics: [['HL1', 'History of Africa and the Middle East', 'HL'], ['HL2', 'History of the Americas', 'HL'], ['HL3', 'History of Asia and Oceania', 'HL'], ['HL4', 'History of Europe', 'HL']] },
    ] },
  { group: 3, name: 'Geography', guide: 'Geography guide (first assessment 2019)', confidence: 'medium',
    strands: [
      { name: 'Core: Geographic perspectives - global change', code: 'CORE', topics: [['C1', 'Population distribution - changing population'], ['C2', 'Global climate - vulnerability and resilience'], ['C3', 'Global resource consumption and security']] },
      { name: 'Options: Geographic themes (SL two, HL three)', code: 'OPT', topics: [['A', 'Freshwater'], ['B', 'Oceans and coastal margins'], ['C', 'Extreme environments'], ['D', 'Geophysical hazards'], ['E', 'Leisure, tourism and sport'], ['F', 'Food and health'], ['G', 'Urban environments']] },
      { name: 'HL core extension: Geographic perspectives - global interactions', code: 'HL', topics: [['HL1', 'Power, places and networks', 'HL'], ['HL2', 'Human development and diversity', 'HL'], ['HL3', 'Global risks and resilience', 'HL']] },
    ] },
  { group: 3, name: 'Psychology', guide: 'Psychology guide (first assessment 2027)', confidence: 'low',
    note: 'Organised as concepts, content and contexts rather than topics; confirm the structure against the current guide.',
    strands: [
      { name: 'Concepts', code: 'CON', topics: [['CON1', 'Bias'], ['CON2', 'Causality'], ['CON3', 'Change'], ['CON4', 'Measurement'], ['CON5', 'Perspective'], ['CON6', 'Responsibility']] },
      { name: 'Content: approaches', code: 'APP', topics: [['APP1', 'Biological approach'], ['APP2', 'Cognitive approach'], ['APP3', 'Sociocultural approach']] },
      { name: 'Contexts', code: 'CTX', topics: [['CTX1', 'Health and well-being'], ['CTX2', 'Human development'], ['CTX3', 'Human relationships'], ['CTX4', 'Learning and cognition']] },
      { name: 'Research methods', code: 'RM', topics: [] },
    ] },
  { group: 3, name: 'Global politics', guide: 'Global politics guide', confidence: 'low', note: 'A revised guide is being introduced; only the subject is recorded until a school copy is checked.', strands: [] },
  { group: 3, name: 'Philosophy', guide: 'Philosophy guide', confidence: 'low', strands: [] },
  { group: 1, name: 'Language A: literature', guide: 'Language A: literature guide (first assessment 2021)', confidence: 'high',
    strands: [{ name: 'Areas of exploration', code: 'AoE', topics: [['AoE1', 'Readers, writers and texts'], ['AoE2', 'Time and space'], ['AoE3', 'Intertextuality: connecting texts']] }] },
  { group: 1, name: 'Language A: language and literature', guide: 'Language A: language and literature guide (first assessment 2021)', confidence: 'high',
    strands: [{ name: 'Areas of exploration', code: 'AoE', topics: [['AoE1', 'Readers, writers and texts'], ['AoE2', 'Time and space'], ['AoE3', 'Intertextuality: connecting texts']] }] },
  { group: 2, name: 'Language B', guide: 'Language B guide (first assessment 2020)', confidence: 'high', note: 'Offered in many languages; French is the most common in Ghanaian IB schools.',
    strands: [{ name: 'Prescribed themes', code: 'TH', topics: [['TH1', 'Identities'], ['TH2', 'Experiences'], ['TH3', 'Human ingenuity'], ['TH4', 'Social organization'], ['TH5', 'Sharing the planet']] }] },
  { group: 2, name: 'Language ab initio', guide: 'Language ab initio guide (first assessment 2020)', confidence: 'high', note: 'Beginners\' language course, SL only.',
    strands: [{ name: 'Prescribed themes', code: 'TH', topics: [['TH1', 'Identities'], ['TH2', 'Experiences'], ['TH3', 'Human ingenuity'], ['TH4', 'Social organization'], ['TH5', 'Sharing the planet']] }] },
  { group: 6, name: 'Visual arts', guide: 'Visual arts guide', confidence: 'low', note: 'A revised arts guide is being introduced; only the subject is recorded until a school copy is checked.', strands: [] },
  { group: 6, name: 'Music', guide: 'Music guide (first assessment 2022)', confidence: 'medium',
    strands: [{ name: 'Areas of inquiry', code: 'AoI', topics: [['AoI1', 'Music for sociocultural and political expression'], ['AoI2', 'Music for listening and performance'], ['AoI3', 'Music for dramatic impact, movement and entertainment'], ['AoI4', 'Music technology in the electronic and digital age']] }] },
  { group: 6, name: 'Theatre', guide: 'Theatre guide', confidence: 'low', strands: [] },
  { group: 6, name: 'Film', guide: 'Film guide', confidence: 'low', strands: [] },
];

const DP_CORE = [
  { name: 'Theory of knowledge', guide: 'Theory of knowledge guide (first assessment 2022)', confidence: 'high',
    strands: [
      { name: 'Core theme', code: 'CT', topics: [['CT', 'Knowledge and the knower']] },
      { name: 'Optional themes (two studied)', code: 'OT', topics: [['OT1', 'Knowledge and technology'], ['OT2', 'Knowledge and language'], ['OT3', 'Knowledge and politics'], ['OT4', 'Knowledge and religion'], ['OT5', 'Knowledge and indigenous societies']] },
      { name: 'Areas of knowledge', code: 'AOK', topics: [['AOK1', 'History'], ['AOK2', 'The human sciences'], ['AOK3', 'The natural sciences'], ['AOK4', 'The arts'], ['AOK5', 'Mathematics']] },
      { name: 'Assessment', code: 'ASM', topics: [['ASM1', 'TOK exhibition'], ['ASM2', 'TOK essay on a prescribed title']] },
    ] },
  { name: 'Extended essay', guide: 'Extended essay guide', confidence: 'high', note: 'An independent 4,000-word research essay in one DP subject or as an interdisciplinary study.',
    strands: [{ name: 'Process', code: 'EE', topics: [['EE1', 'Choosing a subject and research question'], ['EE2', 'Research and planning'], ['EE3', 'Writing and referencing'], ['EE4', 'Reflection (Reflections on planning and progress form)']] }] },
  { name: 'Creativity, activity, service', guide: 'Creativity, activity, service guide', confidence: 'high', note: 'Not examined; completed over 18 months with a CAS project.',
    strands: [{ name: 'Strands', code: 'CAS', topics: [['CAS1', 'Creativity'], ['CAS2', 'Activity'], ['CAS3', 'Service']] }] },
];

const dpTopicStrands = (strands) => strands.map((s) => ({
  name: s.name,
  code: s.code,
  sub_strands: s.topics.map(([code, name, level]) => (level ? { code, name, level } : { code, name })),
}));

// ------------------------------------------------------------------- write
function run() {
  const written = [];
  for (const s of PYP_SUBJECTS) {
    written.push(writeJson(`ib/pyp/${slugify(s.name)}.json`, {
      ...base('pyp', s, { years: PYP_YEARS, ages: '3-12' }),
      framework: PYP_FRAMEWORK,
      strands: s.strands.map((st) => ({ name: st.name, sub_strands: st.sub_strands, applies_to: 'all years' })),
    }));
  }
  for (const s of MYP_GROUPS) {
    written.push(writeJson(`ib/myp/${slugify(s.name)}.json`, {
      ...base('myp', s, { years: MYP_YEARS, ages: '11-16' }),
      framework: MYP_FRAMEWORK,
      assessment_criteria: s.criteria.map((name, i) => ({ criterion: 'ABCD'[i], name, max: 8 })),
      kept: 'Subject group, its four assessment criteria and, where the guide has one, its content framework. MYP prescribes no content: schools write units.',
      strands: (s.strands || []).map((st) => ({ name: st.name, sub_strands: st.sub_strands })),
    }));
  }
  for (const s of DP_SUBJECTS) {
    written.push(writeJson(`ib/dp/${slugify(s.name)}.json`, {
      ...base('dp', s, { years: DP_YEARS, ages: '16-19' }),
      group: { number: s.group, name: DP_GROUPS[s.group] },
      levels: s.name === 'Language ab initio' ? ['SL'] : ['SL', 'HL'],
      kept: 'Theme and topic headings with their guide codes; HL-only topics are marked. No guide text is reproduced.',
      strands: dpTopicStrands(s.strands),
    }));
  }
  for (const s of DP_CORE) {
    written.push(writeJson(`ib/dp/core_${slugify(s.name)}.json`, {
      ...base('dp', s, { years: DP_YEARS, ages: '16-19' }),
      group: { number: null, name: 'DP core' },
      strands: dpTopicStrands(s.strands),
    }));
  }
  written.push(writeJson('ib/cp/career_related_programme.json', {
    ...base('cp', { name: 'Career-related Programme', confidence: 'high', note: 'Rarely offered in Ghana; recorded for completeness.' }, { years: DP_YEARS, ages: '16-19' }),
    structure: {
      dp_courses: 'At least two DP courses',
      career_related_study: 'Chosen by the school (often a BTEC or similar vocational qualification)',
      core: ['Personal and professional skills', 'Service learning', 'Language development', 'Reflective project'],
    },
    strands: [],
  }));
  console.log(`ib: ${written.length} files`);
}

run();
