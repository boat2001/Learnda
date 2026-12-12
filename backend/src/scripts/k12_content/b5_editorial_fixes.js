'use strict';

const page = (heading, ...paragraphs) => ({ heading, paragraphs: paragraphs.map((p) => `<p>${p}</p>`) });
function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  const sources = [];
  let questionReview = false;
  if (id === 'b5_french_1_1') {
    lesson.chunks[2] = page('Respecting people and different customs',
      'Use a suitable greeting and title, and learn what is customary in the particular setting. Many Ghanaian contexts favour right-hand greetings; some familiar French contexts include la bise, a cheek greeting. Practices differ between people, places and situations.',
      'Respect does not require physical contact. Greet politely and accommodate disability, comfort, health and personal choice rather than demand a handshake, kiss, bow or particular hand from everyone.');
    lesson.summary_points = ['I can choose a suitable greeting and polite form of address.', 'I can ask about wellbeing with Comment allez-vous ? or Ça va ? in the appropriate role.', 'I can close politely with Au revoir and Bonne journée.', 'I will respect different customs and personal boundaries.'];
    Object.assign(draft.generated.practice.questions[3], { prompt: 'A respectful greeting must always involve touching the other person.', answer: 'False', explanation: 'Polite words can show respect without physical contact.' });
    questionReview = true;
  }
  if (id === 'b5_french_4_6') {
    lesson.chunks = lesson.chunks.map((chunk) => ({ ...chunk, paragraphs: chunk.paragraphs.map((p) => p.replace('un baptême (naming ceremony)', 'un baptême (baptism or christening)').replace('RSVP : 024 000 0000', 'RSVP : auprès de votre enseignant (exemple fictif)')) }));
    Object.assign(lesson.exercises[3], { options: ['a baptism or christening', 'a football match', 'a market', 'a birthday cake'], answer: 'a baptism or christening', explanation: 'Baptême means baptism or christening here; it is not a general word for every naming ceremony.' });
    const practice = draft.generated.practice.questions;
    Object.assign(practice[4], { options: ['she is going to her cousin’s baptism or christening', 'she is ill', 'she has an exam', 'she is travelling to Tamale'], answer: 'she is going to her cousin’s baptism or christening', explanation: 'Le baptême de ma cousine.' });
    Object.assign(practice[6], { options: ['a baptism or christening', 'a wedding', 'a funeral', 'a birthday party'], answer: 'a baptism or christening', explanation: 'The card names a baptême.' });
    questionReview = true;
    sources.push('https://www.larousse.fr/dictionnaires/francais-anglais/bapt%C3%AAme/7845');
  }
  if (id === 'b5_french_4_9') {
    const recipe = lesson.chunks.find((chunk) => chunk.heading === 'A recipe: kelewele');
    if (recipe && !recipe.paragraphs.some((p) => p.includes('Language practice only'))) recipe.paragraphs.push('<p>Language practice only: read the commands in this recipe. Adults handle knives, hot oil and cooking equipment. Learners should not carry out these steps on their own.</p>');
  }
  if (id === 'b5_science_3_2_1') {
    lesson.chunks[0] = page('Sun, Earth and Moon',
      'The Sun is our star and supplies light and heat. Earth is the third planet from the Sun. Earth rotates about once a day and travels around the Sun in about a year.',
      'The Moon is Earth’s natural satellite and mainly reflects sunlight. It orbits Earth in about 27 days relative to the distant stars. The cycle from one new moon to the next takes about 29½ days because Earth is also moving around the Sun. The Moon has an extremely thin exosphere, not breathable air, and water ice exists in some very cold places.');
    const q = draft.generated.practice.questions[2];
    Object.assign(q, { prompt: 'The Moon has breathable air like Earth.', answer: 'False', explanation: 'Its extremely thin exosphere does not provide breathable air.' });
    questionReview = true;
    sources.push('https://science.nasa.gov/moon/facts/', 'https://science.nasa.gov/solar-system/planets/');
  }
  if (id === 'b5_science_5_2_1') {
    lesson.chunks = [page('Chickenpox and appropriate care',
      'Chickenpox is caused by the varicella-zoster virus. It can spread through airborne particles and contact with blister fluid. It may cause an itchy blister-like rash and fever. It can be serious; a rash alone does not confirm the cause.',
      'A carer seeks health advice about symptoms, suitable care, vaccination and when to return to school. Avoid scratching blisters and do not share towels. Do not choose or share medicines yourself.'),
    page('Cholera and dehydration',
      'Cholera is caused by bacteria in contaminated food or water. It can cause severe watery diarrhoea and dangerous loss of water and salts, called dehydration. Severe illness needs urgent medical care.',
      'Tell a trusted adult promptly about diarrhoea or vomiting. A responsible adult can give oral rehydration solution (ORS), made according to its instructions, while seeking prompt care. ORS replaces lost water and salts; severe cases need further treatment from health professionals.'),
    page('Reducing risk',
      'Safe drinking water, sanitation, handwashing with soap and safe food handling help reduce cholera risk. Vaccines are used according to health guidance. Carers and trained workers handle water treatment; boiling does not remove harmful chemical pollution.',
      'Use safe toilets, report missing soap or water and treat people who are ill kindly. Do not taste unknown water or diagnose a classmate.')];
    lesson.summary_points = ['I know that chickenpox is caused by a virus and cholera by bacteria.', 'I will tell a trusted adult promptly when I feel unwell.', 'I know that severe diarrhoea can cause dangerous dehydration and needs prompt care.', 'I can explain that ORS replaces lost water and salts while appropriate care is sought.', 'I will practise handwashing and use safe drinking water.'];
    Object.assign(lesson.exercises[3], { prompt: 'What solution replaces lost water and salts during diarrhoea, with adult guidance?', answer: 'ORS', explanation: 'Oral rehydration solution replaces losses. Severe diarrhoea needs prompt medical care too.' });
    const practice = draft.generated.practice.questions;
    Object.assign(practice[0], { options: ['airborne particles and contact with blister fluid', 'mosquito bites only', 'eating sugar', 'sunlight'], answer: 'airborne particles and contact with blister fluid', explanation: 'Chickenpox can spread through the air and contact with blister fluid.' });
    Object.assign(practice[2], { prompt: 'A carer should follow health advice about when a child with chickenpox can return to school.', answer: 'True', explanation: 'Follow suitable advice; some cases do not form scabs in the usual way.' });
    Object.assign(practice[3], { prompt: 'Who should help decide suitable care for a suspected chickenpox rash?', options: ['A carer and health professional', 'A classmate sharing medicine', 'An unknown online seller', 'A learner guessing from a picture'], answer: 'A carer and health professional', explanation: 'A rash can have different causes, and care should be suitable for the person.' });
    Object.assign(practice[8], { prompt: 'Someone has severe watery diarrhoea. What should a learner do?', options: ['Tell a trusted adult promptly so urgent care and appropriate ORS can be arranged', 'Wait several days', 'Share unknown medicine', 'Taste their water to test it'], answer: 'Tell a trusted adult promptly so urgent care and appropriate ORS can be arranged', explanation: 'Severe dehydration can develop quickly. ORS supports rehydration but does not replace necessary medical care.' });
    Object.assign(draft.generated.arena[7], { prompt: 'A classmate has a new blister-like rash and fever. What is the helpful response?', options: ['Tell a trusted adult and seek appropriate care', 'Diagnose them from a lesson picture', 'Share medicine secretly', 'Tease them'], answer: 'Tell a trusted adult and seek appropriate care', explanation: 'Symptoms need suitable assessment; learners should not diagnose classmates.' });
    questionReview = true;
    sources.push('https://www.cdc.gov/chickenpox/about/index.html', 'https://www.who.int/news-room/fact-sheets/detail/cholera');
  }
  if (id === 'b5_science_5_1_2') {
    lesson.chunks[1] = page('Safe washroom routines',
      'Adults or trained cleaners use suitable equipment and follow product directions for cleaning and disinfection. Cleaning removes dirt; a suitable disinfectant can kill remaining germs when used correctly. Never mix cleaning products, and keep them away from children.',
      'Use a flush toilet correctly, or follow the suitable routine for another toilet type. Put sanitary waste in the designated bin, not into the toilet. Wash hands with soap after use and report missing supplies, damage or unsafe floors.');
    lesson.chunks[2] = page('Safe care of the surroundings',
      'Learners can do approved tasks such as tidying books or sweeping a safe, clear classroom area under supervision. Adults handle bodily waste, sharp litter, blocked drains, heavy bins, dangerous tools and pest hazards.',
      'Covered bins and proper waste collection help keep pests away. Blocked gutters and objects holding stagnant water should be reported for safe adult action. A duty rota shares suitable tasks fairly; it must not assign hazards to children.');
    lesson.summary_points = ['I will wash my hands with soap after using the toilet.', 'I will report unsafe facilities or missing supplies to an adult.', 'I will not mix or handle cleaning chemicals.', 'I can share safe, approved classroom tasks fairly.', 'I will leave blocked drains, bodily waste and sharp litter to trained adults.'];
    Object.assign(draft.generated.practice.questions[1], { prompt: 'Who should handle toilet disinfectants and bodily-waste cleaning?', options: ['A trained adult using suitable protection', 'Any child alone', 'A learner without equipment', 'Someone mixing unknown products'], answer: 'A trained adult using suitable protection', explanation: 'Learners should report hazards and do only suitable approved tasks.' });
    Object.assign(draft.generated.practice.questions[8], { prompt: 'A learner sees sharp litter on the classroom floor. What should happen first?', options: ['Keep clear and tell a responsible adult', 'Pick it up with bare hands', 'Kick it under a desk', 'Put it in a pocket'], answer: 'Keep clear and tell a responsible adult', explanation: 'Sharp litter must be handled safely by an adult.' });
    questionReview = true;
    sources.push('https://www.cdc.gov/hygiene/about/when-and-how-to-clean-and-disinfect-your-home.html');
  }
  if (id === 'b5_science_5_1_1') {
    lesson.chunks[0] = page('Why clothing care matters',
      'Clothes collect sweat, dirt and germs during use. Appropriate washing, drying and changing clothes help keep them comfortable and suitable to wear. Damp clothing stored in a pile may develop mould or unpleasant smells.',
      'Skin conditions have different causes. Dirty clothing is not an explanation for every rash, and cleanliness does not prevent every infection. Tell a carer about a skin concern and do not blame or tease someone about clothing.');
    lesson.chunks[2] = page('Drying, ironing and storing',
      'Follow the fabric’s care label with adult help. Dry clothes thoroughly in a suitable place and store them clean and dry. Sunlight can help drying, but ordinary sun drying does not guarantee disinfection.',
      'Some fabrics can be ironed at a suitable setting to remove creases. A responsible adult handles the hot iron. Not every fabric needs ironing, and learners should not use heat as an experiment to kill germs.');
    lesson.summary_points = ['I can explain why clothes need appropriate washing and drying.', 'I will follow care labels with adult help.', 'I will store clothes thoroughly dry.', 'I will leave hot irons and strong products to adults.', 'I will not blame a person’s skin condition on their clothing.'];
    Object.assign(lesson.exercises[0], { prompt: 'Why should washed clothes dry thoroughly before storage?', options: ['Damp storage can encourage mould and unpleasant smells', 'To keep them wet', 'To add dirt', 'To remove the need for washing'], answer: 'Damp storage can encourage mould and unpleasant smells', explanation: 'Suitable drying is part of clothing care; it does not guarantee disinfection.' });
    Object.assign(lesson.exercises[3], { prompt: 'Name one problem that damp storage can cause.', answer: 'Mould or unpleasant smells', explanation: 'Store clothes thoroughly dry in a suitable place.' });
    const practice = draft.generated.practice.questions;
    Object.assign(practice[2], { prompt: 'A rash can have different causes and should not automatically be blamed on dirty clothes.', answer: 'True', explanation: 'A carer or health professional can help assess a skin concern.' });
    Object.assign(practice[3], { prompt: 'What should guide whether and how a fabric is ironed?', options: ['Its care label and adult guidance', 'The hottest setting for every fabric', 'A learner’s heat experiment', 'Ignoring the label'], answer: 'Its care label and adult guidance', explanation: 'Different fabrics need different care. A responsible adult handles the iron.' });
    Object.assign(practice[5], { prompt: 'Who can help with a new itchy skin concern?', options: ['A trusted carer and suitable health professional', 'A classmate sharing unknown medicine', 'Someone blaming dirty clothes', 'An unknown seller'], answer: 'A trusted carer and suitable health professional', explanation: 'Skin concerns can have different causes and need suitable advice.' });
    practice[6].explanation = 'Use suitable clean water to remove detergent, following care instructions.';
    practice[8].prompt = 'Which is a suitable sequence for hand-washing clothes when soaking and wringing suit the fabric?';
    Object.assign(practice[9], { prompt: 'Which is a sound rule for storing washed clothes?', options: ['Pack them while still wet', 'Assume sunlight sterilises every fabric', 'Ignore the care label', 'Dry them thoroughly before suitable storage'], answer: 'Dry them thoroughly before suitable storage', explanation: 'Ordinary drying does not guarantee disinfection, but damp storage can encourage mould.' });
    Object.assign(draft.generated.arena[2], { prompt: 'What should guide washing a school uniform?', options: ['Its condition, care label and adult guidance', 'Never washing it', 'Only its colour', 'A fixed rule for every fabric'], answer: 'Its condition, care label and adult guidance', explanation: 'Clothing care depends on use and suitable fabric instructions.' });
    Object.assign(draft.generated.arena[5], { prompt: 'A learner should handle a hot iron without adult help.', answer: 'False', explanation: 'Hot irons can burn; leave them to a responsible adult.' });
    questionReview = true;
  }
  if (id === 'b5_computing_6_4_9') {
    lesson.chunks[1] = page('Sharing depends on the context',
      'Passwords, PINs, home addresses, identity numbers and exact locations need strong protection. Even a nickname, hobby or photograph can reveal more when combined with other information. No personal detail is automatically safe to share with every audience.',
      'Ask a trusted adult before entering personal information, using a new service or posting about someone else. Check who can see it, why it is needed and whether it needs to be shared at all. If something has gone wrong, ask for help without shame.');
    Object.assign(draft.generated.arena[1], { prompt: 'Even a hobby can reveal more when combined with other personal details.', answer: 'True', explanation: 'Think about the full context and audience before sharing.' });
    questionReview = true;
  }
  if (id === 'b5_science_2_1_4') sources.push('https://www.cdc.gov/carbon-monoxide/about/index.html', 'https://science.nasa.gov/kids/earth/what-is-the-greenhouse-effect/');
  if (id === 'b5_computing_2_1_1') sources.push('https://support.microsoft.com/en-us/powerpoint/the-difference-between-animations-and-transitions');
  const reviewed = require('./b5_core_review').fix(draft);
  sources.push(...reviewed.sources);
  questionReview = questionReview || reviewed.questionReview;
  const language = require('./b5_language_review').fix(draft);
  sources.push(...language.sources);
  questionReview = questionReview || language.questionReview;
  const technical = require('./b5_technical_review').fix(draft);
  sources.push(...technical.sources);
  questionReview = questionReview || technical.questionReview;
  return { sources, questionReview };
}

module.exports = { fix };
