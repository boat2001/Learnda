#!/usr/bin/env node
// Decides which lesson pages get a figure, and which one.
//
//   node scripts/build_figure_map.mjs          writes src/components/figures/figureMap.json
//   node scripts/build_figure_map.mjs --report also prints every match, for checking
//
// It reads the K12 drafts (backend/content-drafts/k12) and matches each page
// (chunk) against the rules below. Rules target concepts learners find tricky,
// so most pages get no figure. A lesson gets at most MAX_PER_LESSON figures,
// never the same one twice, and a page gets at most one.
//
// The map is keyed by topic id (lesson.metadata.k12_topic_id) and the page
// heading, so it works for lessons already on the site without re-importing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONCEPTS } from '../src/components/figures/concepts.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DRAFTS = path.resolve(here, '../../backend/content-drafts/k12');
const OUT = path.resolve(here, '../src/components/figures/figureMap.json');
const MAX_PER_LESSON = 2;

const SCI = ['science', 'all_around_us', 'owop'];
const MATH = ['mathematics'];
const COMP = ['computing'];
const ENG = ['english'];
const SOC = ['social_studies', 'history', 'owop', 'rme', 'my_nation_ghana', 'my_family', 'my_local_community'];

// h: page heading; t: lesson topic; x: page text. A rule fits a page when its
// heading matches h, or the topic matches t and the page text matches x.
// s: subjects it applies to; lv: [first, last] class; n: topics to leave alone.
const RULES = [
  // ----- science -----
  { c: 'life-cycle-housefly', s: SCI, h: /housefl|life cycle of (the )?fly|complete metamorphosis/i, t: /housefly/i, x: /egg|larva|maggot|pupa/i, n: /grasshopper|mosquito/i },
  { c: 'life-cycle-mosquito', s: SCI, h: /mosquito/i, t: /mosquito/i, x: /egg|larva|pupa/i },
  { c: 'life-cycle-grasshopper', s: SCI, h: /grasshopper|incomplete metamorphosis/i, t: /grasshopper/i, x: /nymph|egg/i },
  { c: 'life-cycle-frog', s: SCI, h: /\bfrog|tadpole/i, x: /tadpole/i, t: /life cycle/i },
  { c: 'life-cycle-butterfly', s: SCI, h: /butterfl|caterpillar/i, x: /caterpillar|butterfl/i, t: /life cycle/i, n: /housefly|grasshopper|mosquito/i },
  { c: 'life-cycle-plant', s: SCI, h: /life cycle of (a )?(flowering )?plant|seed to (seed|plant)|germinat/i, x: /germinat|seedling/i, t: /life cycle/i },
  { c: 'water-cycle', s: [...SCI, 'social_studies'], h: /water cycle|evapotranspiration/i, t: /water cycle|natural cycles|evapotranspiration/i, x: /evaporat|condens/i },
  { c: 'rain-forms', s: SCI, h: /how rain forms|rain,? (snow|forms)|clouds form|condensation and cloud/i, t: /how rain forms|evaporation, condensation|rain, snow/i, x: /condens|droplet/i },
  { c: 'carbon-cycle', s: SCI, h: /carbon cycle/i, t: /carbon cycle|carbon and nitrogen/i, x: /carbon dioxide|carbon cycle/i },
  { c: 'nitrogen-cycle', s: SCI, h: /nitrogen cycle|nitrogen fixation/i, t: /nitrogen/i, x: /nitrogen|nitrate/i },
  { c: 'rock-cycle', s: SCI, h: /rock cycle|types of rock|igneous|sedimentary/i, t: /rocks and soil formation|rocks and their uses/i, x: /igneous|sedimentary|metamorphic/i },
  { c: 'soil-layers', s: SCI, h: /soil (layers|profile|horizon)|layers of (the )?soil/i, t: /soil/i, x: /topsoil|subsoil/i },
  { c: 'states-of-matter', s: SCI, h: /solids?,? liquids? and gases|states of matter/i, t: /solids, liquids and gases|properties of solids|materials as resources/i, x: /particle|solid/i },
  { c: 'changes-of-state', s: SCI, h: /melt|freez|chang(e|ing) (of )?states?/i, t: /changing states|hot and cold/i, x: /melt|freez|evaporat/i },
  { c: 'filtration', s: SCI, h: /filtr|separat(e|ing|ion)/i, t: /mixture|separat/i, x: /filter|filtrat/i },
  { c: 'evaporation-salt', s: SCI, h: /evaporat(e|ing|ion) to (separate|get)|getting salt/i, t: /separat/i, x: /salt.*evaporat|evaporat.*salt/i },
  { c: 'mixture-kinds', s: SCI, h: /kinds of mixture|what is a mixture|solid.(solid|liquid) mixture/i, t: /mixture/i, x: /mixture/i },
  { c: 'reversible-irreversible', s: SCI, h: /reversible|irreversible/i, t: /reversible/i, x: /reversible/i },
  { c: 'periodic-groups', s: SCI, h: /periodic table|metals?,? non-metals|noble gas/i, t: /periodic table/i, x: /metal/i },
  { c: 'atom', s: SCI, h: /atom|electron (shell|arrangement|configuration)|proton/i, t: /atom/i, x: /electron|proton/i },
  { c: 'bond-ionic', s: SCI, h: /ionic/i, t: /bonding/i, x: /ionic|transfer/i },
  { c: 'bond-covalent', s: SCI, h: /covalent/i, t: /bonding/i, x: /covalent|shar/i },
  { c: 'ph-scale', s: SCI, h: /\bph\b|\bacids?\b|\bbases?\b|indicators?/i, t: /acids, bases/i, x: /\bph\b/i },
  { c: 'day-night', s: [...SCI, 'social_studies'], h: /day and night|why (do )?we have day|earth'?s? (spins|rotat)|^rotation$/i, t: /day and night|earth and the sun|rotation and revolution|cyclic/i, x: /rotat|spin/i },
  { c: 'seasons', s: [...SCI, 'social_studies'], h: /revolution|orbit(s|ing)? the sun/i, t: /rotation and revolution|earth and the sun/i, x: /revolution|orbit/i },
  { c: 'inner-planets', s: SCI, h: /inner planets/i, t: /inner planets/i, x: /mercury|venus|mars/i },
  { c: 'outer-planets', s: SCI, h: /outer planets|gas giants/i, t: /outer planets/i, x: /jupiter|saturn/i },
  { c: 'solar-system', s: SCI, h: /solar system|planets|order of the planets/i, t: /solar system|day and night sky/i, x: /planet/i },
  { c: 'greenhouse', s: [...SCI, 'social_studies'], h: /greenhouse/i, t: /greenhouse|climate change/i, x: /greenhouse/i },
  { c: 'climate-causes', s: [...SCI, 'social_studies'], h: /causes? of climate change|what causes climate/i, t: /climate/i, x: /burning|deforest|fossil/i },
  { c: 'energy-forms', s: SCI, h: /forms of energy|types of energy(?! sources)|kinds of energy(?! sources)/i, t: /forms of energy|what is energy|sources and forms/i, x: /energy/i },
  { c: 'energy-conversion', s: SCI, h: /energy (conversion|changes?)|conver(t|sion) of energy|changes? from one form/i, t: /energy conversion|conservation and conversion|energy changes/i, x: /convert|change/i },
  { c: 'renewable-vs-non', s: [...SCI, 'social_studies'], h: /renewable/i, t: /renewable|sustainable energy/i, x: /renewable/i },
  { c: 'electricity-transmission', s: SCI, h: /transmission|transformer|national grid|power station/i, t: /electricity transmission|generation of electricity/i, x: /transformer|power station/i },
  { c: 'heat-transfer', s: SCI, h: /conduction|convection|radiation|heat (transfer|moves|travels)/i, t: /heat transfer|how things get hot/i, x: /conduct|convect|radiat/i },
  { c: 'diode-forward', s: SCI, h: /forward bias/i, t: /bias/i, x: /forward/i },
  { c: 'diode-reverse', s: SCI, h: /reverse bias/i, t: /bias/i, x: /reverse/i },
  { c: 'circuit-parallel', s: SCI, h: /parallel circuit|series and parallel/i, t: /circuit/i, x: /parallel/i },
  { c: 'circuit-open', s: SCI, h: /open (and closed )?circuit|switch(es)?\b/i },
  { c: 'circuit-closed', s: SCI, h: /circuit|complete (loop|path)|conductors/i, t: /circuit/i, x: /bulb|circuit/i },
  { c: 'lever-1', s: [...SCI, 'career_technology'], h: /lever|fulcrum/i, t: /simple machines|levers|machines/i, x: /lever|fulcrum/i },
  { c: 'pulley', s: [...SCI, 'career_technology'], h: /pulley/i, t: /machines|pulleys/i, x: /pulley/i },
  { c: 'incline', s: SCI, h: /inclined plane|ramp/i, t: /machines|inclined/i, x: /inclined plane|ramp/i },
  { c: 'forces-unbalanced', s: ['science'], h: /second law|unbalanced forces?|f\s*=\s*ma/i, t: /newton'?s (second|laws)|magnets and newton/i, x: /accelerat|unbalanced/i },
  { c: 'forces-balanced', s: SCI, h: /first law|balanced forces|inertia/i, t: /newton|forces? (and|cause)|effects of forces/i, x: /balanced|inertia/i },
  { c: 'pressure', s: ['science'], h: /(?<!peer )pressure/i, t: /^pressure$/i, x: /area/i },
  { c: 'magnets', s: SCI, h: /magnet|poles/i, t: /magnet/i, x: /pole/i },
  { c: 'light-reflection', s: SCI, h: /reflection of light|mirrors?\b|angle of (incidence|reflection)/i, t: /properties of light|mirrors|applications of light/i, x: /mirror/i, lv: ['B5', 'JHS3'] },
  { c: 'light-refraction', s: SCI, h: /refraction|bends? light/i, t: /light/i, x: /refract/i },
  { c: 'shadow', s: SCI, h: /shadow|opaque|translucent/i, t: /light/i, x: /shadow|opaque/i },
  { c: 'mrs-gren', s: SCI, h: /characteristics of living|features of living|life processes|signs of life/i, t: /features of living|life processes|living and non-living/i, x: /grow|reproduc|breath/i },
  { c: 'living-nonliving', s: SCI, h: /living and non-?living|never alive/i, t: /living and non-?living|never alive/i, x: /non-?living/i },
  { c: 'classify-animals', s: SCI, h: /classif(y|ying|ication) (of )?animals|vertebrates?|invertebrates?/i, t: /classifying animals|mammals, reptiles/i, x: /vertebrate|backbone/i },
  { c: 'vertebrate-groups', s: SCI, h: /mammals|birds and fish|reptiles/i, t: /mammals, reptiles|parts of an animal/i, x: /mammal|feather|scales/i },
  { c: 'cell-plant', s: SCI, h: /plant cell/i, t: /cell/i, x: /cell wall|chloroplast/i },
  { c: 'cell-animal', s: SCI, h: /animal cell|parts of a cell|cell structure|organelles/i, t: /cell structure|cells/i, x: /nucleus|membrane/i },
  { c: 'pro-eu', s: SCI, h: /prokaryot|eukaryot/i, t: /prokaryotic/i, x: /prokaryot/i },
  { c: 'photosynthesis', s: SCI, h: /photosynthesis|how plants make (their )?food/i, t: /plant|leaves|green plants/i, x: /photosynthesis|chlorophyll/i },
  { c: 'plant-parts', s: SCI, h: /parts of (a|the) plant|roots?,? stems?|^plant parts$/i, t: /parts of a plant|uses of plant parts/i, x: /root|stem|leaf/i },
  { c: 'digestion', s: SCI, h: /digesti(on|ve)|alimentary|journey of food|mouth to stomach/i, t: /digestion|human body systems/i, x: /stomach|intestine/i, lv: ['B3', 'JHS3'] },
  { c: 'circulation', s: SCI, h: /circulat|blood (vessels|flow)|the heart\b|heart and blood|breathing in and out/i, t: /circulation/i, x: /heart|blood/i },
  { c: 'teeth', s: SCI, h: /teeth|incisor|molar/i, t: /teeth/i, x: /incisor|molar/i },
  { c: 'food-chain', s: SCI, h: /food (chain|web)|feeding relationship|producers? and consumers?/i, t: /feeding relationships|ecosystem|balance in an ecosystem/i, x: /food chain|producer|consumer/i },
  { c: 'ecosystem', s: SCI, h: /components of an ecosystem|biotic|abiotic|what is an ecosystem/i, t: /ecosystem/i, x: /biotic|non-living/i },
  { c: 'malaria-spread', s: SCI, h: /malaria/i, t: /communicable|viral|mosquito|malaria/i, x: /malaria/i },
  { c: 'communicable', s: SCI, h: /communicable|non-communicable|infectious/i, t: /communicable|diseases/i, x: /spread/i, lv: ['B3', 'JHS3'] },
  { c: 'germs', s: SCI, h: /germs|viruses?,? bacteria|pathogens?|microorganisms/i, t: /diseases/i, x: /virus|bacteri|fung/i },
  { c: 'three-rs', s: [...SCI, 'social_studies'], h: /reduce,? reuse|recycl/i, t: /waste|clean/i, x: /recycl|reuse/i },
  { c: 'food-groups', s: [...SCI, 'career_technology', 'physical_health_education'], h: /food groups|balanced diet|classes of food|nutrients and their|food contains/i, t: /food|nutri|deficiency/i, x: /carbohydrate|protein|vitamin/i, n: /plant nutrients|fertili/i },
  { c: 'hygiene-handwash', s: SCI, h: /hand ?washing|wash(ing)? (your |our )?hands/i, t: /hygiene|bathing|sanitation/i, x: /wash.*hands|soap/i },

  // ----- maths -----
  { c: 'number-line-integers', s: MATH, h: /integers?|negative numbers|negatives?\b|adding and subtracting (positive|negative)/i, t: /integers|negative numbers|positive and negative/i, x: /negative|number line/i },
  { c: 'number-line-negatives', s: MATH, h: /below zero|opposite directions/i, t: /opposite directions|negative numbers to/i, x: /negative|below zero/i },
  { c: 'number-line-subtract', s: MATH, h: /taking away|subtract(ion|ing)? on a number line|counting back/i, t: /joining and taking away|subtract/i, x: /take away|count back/i },
  { c: 'number-line-add', s: MATH, h: /number line|adding on|counting on|joining/i, t: /addition|adding/i, x: /number line|count on/i, n: /fraction|negative|integer|decimal|inequalit/i },
  { c: 'fractions-equivalent', s: MATH, h: /equivalent fractions/i, t: /equivalent fractions|fractions/i, x: /equivalent/i },
  { c: 'fractions-compare', s: MATH, h: /compar(e|ing) fractions|ordering fractions/i, t: /comparing and ordering fractions|^fractions$/i, x: /greater|compare/i },
  { c: 'fractions-add', s: MATH, h: /adding (and subtracting )?fractions/i, t: /adding and subtracting fractions/i, x: /denominator/i },
  { c: 'fractions-basic', s: MATH, h: /halves|quarters|what is a fraction|parts of a whole|numerator|unit fraction/i, t: /^fractions$/i, x: /half|quarter|numerator/i, lv: ['B1', 'B4'] },
  { c: 'tenths-hundredths', s: MATH, h: /tenths|hundredths|decimal fractions/i, t: /tenths and hundredths|decimal fractions/i, x: /tenth|hundredth/i, lv: ['B3', 'B6'] },
  { c: 'percent', s: MATH, h: /percent|percentage/i, t: /percent/i, x: /per ?cent|%/i },
  { c: 'place-value-large', s: MATH, h: /place value.*(million|billion)|millions/i, t: /place value to (1,000,000|one billion)|place value, comparing/i, x: /million/i },
  { c: 'place-value-small', s: MATH, h: /place value|digits? (and|in) (its|their) place/i, t: /place value|counting to 10,000/i, x: /place value|hundreds|thousands/i },
  { c: 'array-multiply', s: MATH, h: /arrays?|equal groups|repeated addition|multiplication as|what multiplication means/i, t: /multiplication|multiplying/i, x: /array|equal groups|rows/i, lv: ['B2', 'B4'] },
  { c: 'division-sharing', s: MATH, h: /sharing|division as|equal shares|grouping/i, t: /division|dividing/i, x: /share|equal groups/i },
  { c: 'ratio', s: MATH, h: /\bratios?\b/i, t: /\bratios?\b/i, x: /\bratio/i },
  { c: 'powers', s: MATH, h: /powers?|indices|index form|exponent/i, t: /powers|indices/i, x: /power|index/i },
  { c: 'prime-composite', s: MATH, h: /prime|composite/i, t: /prime|factors/i, x: /prime/i },
  { c: 'simultaneous', s: MATH, h: /simultaneous|solving by intersection|two relations/i, t: /simultaneous/i, x: /simultaneous|intersect/i },
  { c: 'sets-venn', s: MATH, h: /venn|\bunion\b|number sets|\bsets and\b/i, t: /\bsets\b/i, x: /venn|\bset\b/i, n: /simultaneous|inequalit/i },
  { c: 'roman-numerals', s: MATH, h: /roman/i, t: /roman/i, x: /roman/i },
  { c: 'balance-equation', s: MATH, h: /solving (one-step )?equations|balance|unknowns?/i, t: /equations|variables and equations/i, x: /both sides|unknown/i },
  { c: 'linear-graph', s: MATH, h: /gradient|y\s*=\s*mx|straight.line graph|linear (relation|graph)/i, t: /linear relations|patterns, relations and their graphs/i, x: /gradient|graph/i },
  { c: 'angles-alternate', s: MATH, h: /alternate angles/i, t: /parallel lines/i, x: /alternate/i },
  { c: 'angles-parallel', s: MATH, h: /parallel lines|corresponding angles|transversal/i, t: /parallel lines|angle relationships/i, x: /corresponding|parallel/i },
  { c: 'angles-types', s: MATH, h: /types of angles|kinds of angles|acute|obtuse|measuring angles|classif(y|ying) angles/i },
  { c: 'pythagoras', s: MATH, h: /pythagoras/i, t: /pythagoras/i, x: /hypotenuse/i },
  { c: 'trig-ratios', s: MATH, h: /trigonometr|sine|cosine|tangent|soh/i, t: /trigonometric/i, x: /sine|cosine/i },
  { c: 'circle-parts', s: MATH, h: /circumference|parts of a circle|radius|diameter|area of a circle/i, t: /circle/i, x: /radius|diameter/i },
  { c: 'reflection', s: MATH, h: /reflection|mirror line|line of symmetry/i, t: /reflection/i, x: /mirror|reflect/i },
  { c: 'translation', s: MATH, h: /translation/i, t: /translation/i, x: /translat/i },
  { c: 'rotation', s: MATH, h: /rotation/i, t: /rotation/i, x: /rotat/i },
  { c: 'enlargement', s: MATH, h: /enlargement|scale factor/i, t: /enlargement/i, x: /scale factor/i },
  { c: 'bearing', s: MATH, h: /bearings?/i, t: /bearings/i, x: /bearing/i },
  { c: 'compass-points', s: [...MATH, 'social_studies', 'owop'], h: /cardinal points|compass|north,? (south|east)/i, t: /cardinal points|maps|position|map making/i, x: /north|compass/i },
  { c: 'probability-tree', s: MATH, h: /tree diagram|two (independent|dependent) events|combined events/i, t: /two (independent|dependent) events/i, x: /tree|both/i },
  { c: 'probability-spinner', s: MATH, h: /probability|chance|likely|outcomes?/i, t: /probability|chance/i, x: /probability|likely/i },
  { c: 'averages', s: MATH, h: /mean,? median|averages?|mode\b/i, t: /mean, median|averages/i, x: /mean|median/i },
  { c: 'bar-chart', s: MATH, h: /bar (graph|chart)|pictograph|histogram|reading (a )?graph/i, t: /graphs|pictographs|data|histograms/i, x: /bar|graph/i },
  { c: 'area-perimeter', s: MATH, h: /\barea\b|perimeter/i, t: /\barea\b|perimeter/i, x: /area|perimeter/i, n: /multipl|circle|surface/i },
  { c: 'clock', s: MATH, h: /telling the time|o.clock|half past|hours and minutes|clock/i, t: /time/i, x: /clock|half past|minute/i },

  // ----- computing -----
  { c: 'ipo', s: COMP, h: /input,? (process|output)|input and output|parts of a computer|how a computer works|input devices|output devices/i, t: /parts of a computer|input, output|computer generations/i, x: /input|output/i },
  { c: 'computer-generations', s: COMP, h: /generations? of computers?|computer generations/i, t: /generations/i, x: /vacuum|transistor/i },
  { c: 'networks', s: COMP, h: /topolog|types of (computer )?networks?|\bstar\b|\bbus\b|\blan\b|\bwan\b/i, t: /network/i, x: /topolog|\bstar\b|\blan\b/i },
  { c: 'internet-path', s: COMP, h: /how the internet works|data communication|world wide web/i, t: /web browsers|surfing|data communication/i, x: /server|router/i },
  { c: 'flowchart', s: COMP, h: /flowcharts?|selection|decision|algorithm/i, t: /flowcharts|algorithms|programming|variables, sequence/i, x: /flowchart|decision|algorithm/i },
  { c: 'binary', s: COMP, h: /binary|number systems?|\bbits?\b/i, t: /number systems/i, x: /binary/i },
  { c: 'neural-net', s: COMP, h: /neural network|machine learning/i, t: /neural|artificial intelligence/i, x: /neural|learn/i },
  { c: 'robot-parts', s: COMP, h: /robots?\b|sensors? and actuators/i, t: /robot/i, x: /sensor/i },
  { c: 'spreadsheet', s: COMP, h: /formula|spreadsheet/i, t: /spreadsheet|excel/i, x: /cell|formula/i },
  { c: 'file-tree', s: COMP, h: /folders?|file management|drives?\b/i, t: /file management|drive management/i, x: /folder/i },
  { c: 'online-safety', s: COMP, h: /staying safe|online safety|cyberbullying|personal information|passwords?/i, t: /private and personal|safely|cyberbullying|information security|data threats/i, x: /password|personal/i },
  { c: 'iot', s: COMP, h: /internet of things|iot|smart devices/i, t: /internet of things/i, x: /smart/i },

  // ----- English -----
  { c: 'subject-predicate', s: ENG, h: /subject and predicate|subject.*predicate/i, t: /subject and predicate/i, x: /predicate/i },
  { c: 'clauses', s: ENG, h: /clauses?|dependent|independent/i, t: /clauses|phrases and clauses|relative clauses/i, x: /clause/i },
  { c: 'sentence-types', s: ENG, h: /simple,? compound|compound and complex|kinds of sentences|types of sentences/i, t: /simple, compound|compound and complex|simple and compound/i, x: /compound/i },
  { c: 'active-passive', s: ENG, h: /active and passive|passive voice|\bpassive\b/i, t: /passive voice|active and passive/i, x: /passive/i },
  { c: 'reported-speech', s: ENG, h: /reported speech|direct speech|indirect speech/i, t: /reported speech|direct and reported/i, x: /reported|direct speech/i },
  { c: 'conditionals', s: ENG, h: /conditional/i, t: /conditional/i, x: /\bif\b/i },
  { c: 'word-parts', s: ENG, h: /prefix|suffix|affix|root words?/i, t: /prefixes|suffixes|affixes/i, x: /prefix|suffix/i },
  { c: 'word-classes', s: ENG, h: /word class|parts of speech/i, t: /word classes|nouns, pronouns and other/i, x: /noun|verb/i },
  { c: 'paragraph', s: ENG, h: /topic sentence|paragraph (structure|development|unity)|building a paragraph|supporting (details|sentences)/i, t: /paragraph/i, x: /topic sentence/i },
  { c: 'letter-informal', s: ENG, h: /informal letter|friendly letter|letter to a friend/i, t: /letter writing/i, x: /informal|friend/i },
  { c: 'letter-formal', s: ENG, h: /(?<!in)formal letters?|business letter|official letter/i, t: /formal writing|business letters|formal letters/i, x: /yours faithfully|formal/i },
  { c: 'phonics-digraph', s: ENG, h: /digraph/i, t: /digraph/i, x: /digraph/i },
  { c: 'phonics-blend', s: ENG, h: /blend(ing)?\b|segment(ing)?/i, t: /blending|phonics|blends/i, x: /blend|sound/i },
  { c: 'story-structure', s: ENG, h: /story (structure|map|elements|plot)|beginning,? middle|plot/i, t: /narrative writing|retelling stories in order|characters and events|plot/i, x: /beginning|plot|climax/i },
  { c: 'writing-process', s: ENG, h: /writing process|planning,? drafting|revis(e|ing) and (edit|proofread)/i, t: /revising|drafting|planning a topic|choosing (a|and planning a) topic/i, x: /draft|revis/i },
  { c: 'persuasive', s: ENG, h: /persuasi|argument|\bclaims?,? reasons|opinion (and|plus) (reasons|explanation)|supporting (an )?opinion/i, t: /persuasive|supporting claims|writing to support an opinion/i, x: /reason|evidence/i, lv: ['B3', 'JHS3'] },
  { c: 'twi-syllables', s: ['ghanaian_language'], h: /syllable/i, lv: ['B1', 'B3'] },

  // ----- social studies, history, civics, RME -----
  { c: 'arms-of-government', s: SOC, h: /arms of government|executive|legislature|judiciary|separation of powers/i, t: /political institutions|democracy|governance|republic/i, x: /executive|legislature|judiciary/i },
  { c: 'republics', s: SOC, h: /four republics|first (and second )?republic|fourth republic/i, t: /republics/i, x: /republic/i },
  { c: 'coups', s: SOC, h: /coups?|military (rule|takeover|government)/i, t: /coups|military rule/i, x: /coup/i },
  { c: 'independence-road', s: SOC, h: /road to independence|independence|1957/i, t: /independence|nationalism|1948 riots|political parties/i, x: /1957|independence/i },
  { c: 'triangular-trade', s: SOC, h: /triangular trade|trans-atlantic|slave trade/i, t: /slave trade|international trade/i, x: /slave|atlantic/i },
  { c: 'history-sources', s: SOC, h: /primary (and secondary )?sources?|sources of (history|information|evidence)|what is a source/i, t: /sources of history|study history|sources of information|evidence about/i, x: /primary|source/i },
  { c: 'population-pyramid', s: SOC, h: /population (structure|pyramid)|age structure/i, t: /population structure|population growth/i, x: /age/i },
  { c: 'map-key', s: SOC, h: /map (key|reading|making)|parts of a map|scale|symbols on (a )?map/i, t: /maps|map making|sketching a map/i, x: /key|symbol|scale/i },
  { c: 'weather-elements', s: [...SOC, 'all_around_us', 'science'], h: /elements of weather|weather instruments|kinds of weather/i, t: /weather/i, x: /temperature|rainfall|wind/i },
  { c: 'weather-climate', s: [...SOC, 'science'], h: /weather and climate|climate is/i, t: /weather and climate/i, x: /climate/i },
  { c: 'rights-responsibilities', s: SOC, h: /rights and responsibilit|human rights|children'?s rights/i, t: /human rights|basic human rights|consumer rights/i, x: /right/i },
  { c: 'socialisation', s: SOC, h: /agents of socialisation|socialisation/i, t: /socialisation/i, x: /family|peer/i },
  { c: 'family-types', s: SOC, h: /nuclear|extended family|types of famil|family systems/i, t: /family/i, x: /nuclear|extended/i },
  { c: 'rites-of-passage', s: SOC, h: /rites of passage|naming ceremony|puberty rites/i, t: /rites of passage/i, x: /naming|puberty/i },
  { c: 'road-safety', s: SOC, h: /crossing the road|road safety|zebra/i, t: /road safety/i, x: /cross/i },
  { c: 'needs-wants', s: SOC, h: /needs and wants/i, t: /money|resources/i, x: /needs and wants/i },
  { c: 'resources', s: SOC, h: /renewable|natural resources|kinds of resources/i, t: /resources/i, x: /renewable/i },

  // ----- career technology, arts, PHE -----
  { c: 'design-process', s: ['career_technology', 'creative_arts_design', 'creative_arts'], h: /design process|design brief|stages of design/i, t: /design process|design brief|creativity, innovation/i, x: /brief|evaluat/i },
  { c: 'orthographic', s: ['career_technology'], h: /orthographic|front view|plan view|elevation/i, t: /orthographic/i, x: /view/i },
  { c: 'materials-kinds', s: ['career_technology'], h: /compliant|resistant materials|smart materials|kinds of materials/i, t: /materials/i, x: /compliant|resistant/i },
  { c: 'business-cycle', s: ['career_technology'], h: /starting a (small )?business|entrepreneur|profit/i, t: /business|entrepreneurship/i, x: /profit/i },
  { c: 'first-aid-rice', s: ['physical_health_education', 'career_technology'], h: /sprain|rice\b|sports injur/i, t: /first aid|injuries/i, x: /sprain|ice/i },
  { c: 'fitness-components', s: ['physical_health_education'], h: /components of fitness|parts of fitness|fitness test/i, t: /fitness/i, x: /flexib|endurance/i },
  { c: 'colour-wheel', s: ['creative_arts', 'creative_arts_design'], h: /colour wheel|primary colours|complementary|colour mixing/i, t: /colour|elements and principles/i, x: /primary colour|complementary/i },
  { c: 'note-values', s: ['creative_arts', 'creative_arts_design'], h: /note values|crotchet|minim|semibreve|time signature/i, t: /note values|scales, note values/i, x: /crotchet|minim/i },
  { c: 'design-elements', s: ['creative_arts', 'creative_arts_design'], h: /elements of (art|design)|principles of design/i, t: /elements and principles/i, x: /line|texture/i },
];

const LEVELS = ['KG1', 'KG2', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'JHS1', 'JHS2', 'JHS3', 'SHS1', 'SHS2', 'SHS3'];
const inLevel = (rule, code) => !rule.lv || (LEVELS.indexOf(code) >= LEVELS.indexOf(rule.lv[0]) && LEVELS.indexOf(code) <= LEVELS.indexOf(rule.lv[1]));
// Pages that only send the learner off to practise are no place for a figure.
const SKIP_PAGE = /^try it in your day$/i;
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name.startsWith('_') ? [] : walk(p);
    return e.name.endsWith('.json') ? [p] : [];
  });
}

const missing = RULES.filter((r) => !CONCEPTS[r.c]).map((r) => r.c);
if (missing.length) { console.error(`Rules name concepts that do not exist: ${missing.join(', ')}`); process.exit(1); }

const map = {};
const report = [];
const uses = {};
for (const file of walk(DRAFTS)) {
  let draft;
  try { draft = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
  const lesson = draft?.generated?.lesson;
  const subject = draft?.context?.subject_slug;
  const topic = String(draft?.context?.topic_title || lesson?.title || '');
  if (!lesson?.chunks?.length || !draft.topic_id) continue;
  const pages = lesson.chunks.map((c) => ({ heading: String(c.heading || ''), text: plain((c.paragraphs || []).join(' ')) }));
  const chosen = {};
  const taken = new Set();
  const level = String(draft?.context?.class_level_code || '').toUpperCase();
  const fits = RULES.filter((r) => (!r.s || r.s.includes(subject)) && inLevel(r, level) && !(r.n && r.n.test(topic)));
  // Headings first: a page titled for the concept is the best place for it.
  for (const pass of ['heading', 'topic']) {
    for (const rule of fits) {
      if (Object.keys(chosen).length >= MAX_PER_LESSON) break;
      if (taken.has(rule.c)) continue;
      const page = pages.find((p) => !SKIP_PAGE.test(p.heading) && !chosen[norm(p.heading)] && (pass === 'heading'
        ? rule.h && rule.h.test(p.heading)
        : rule.t && rule.t.test(topic) && (!rule.x || rule.x.test(p.text))));
      if (!page) continue;
      chosen[norm(page.heading)] = rule.c;
      taken.add(rule.c);
      uses[rule.c] = (uses[rule.c] || 0) + 1;
      report.push(`${draft.context.class_level_code}\t${subject}\t${topic}\t${page.heading}\t${rule.c}\t${pass}`);
    }
  }
  if (Object.keys(chosen).length) map[draft.topic_id] = chosen;
}

const sorted = Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]]));
fs.writeFileSync(OUT, `${JSON.stringify(sorted)}\n`);
const pages = Object.values(map).reduce((n, m) => n + Object.keys(m).length, 0);
console.log(`${Object.keys(map).length} lessons, ${pages} pages with figures, ${Object.keys(uses).length} of ${Object.keys(CONCEPTS).length} concepts used.`);
const unused = Object.keys(CONCEPTS).filter((c) => !uses[c]);
if (unused.length) console.log(`Not used yet: ${unused.join(', ')}`);
if (process.argv.includes('--report')) console.log(report.sort().join('\n'));
