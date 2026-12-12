'use strict';

const page = (heading, ...paragraphs) => ({ heading, paragraphs: paragraphs.map((p) => `<p>${p}</p>`) });
const mc = (q, prompt, answer, wrong, explanation) => Object.assign(q, { prompt, options: [answer, ...wrong], answer, explanation });
function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  const practice = draft.generated.practice.questions;
  const arena = draft.generated.arena;
  const sources = [];
  let questionReview = false;
  if (id === 'b5_history_2_5_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace('He developed a medicine against poisoning called <em>Abochi</em> and was nominated for the Nobel Prize in Medicine in 1948.', 'He worked as a physician and researcher and wrote prose and poetry. Parliamentarians signed letters nominating him for the Nobel Peace Prize in 1949; a nomination is not an award.'));
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/Armattoe|Abochi/i.test(q.prompt + ' ' + q.answer + ' ' + q.explanation)) {
      if (q.type === 'true_false') Object.assign(q, { prompt: 'Raphael Armattoe worked as a physician and writer.', answer: 'True', explanation: 'His work included medical practice, research and writing.' });
      else if (/1948|Medicine|poison|Abochi/i.test(q.prompt + ' ' + q.answer + ' ' + q.explanation)) {
        if (q.type === 'multiple_choice') mc(q, 'Which work is associated with Raphael Armattoe?', 'Medicine, research and writing', ['Building the Akosombo Dam', 'Inventing the railway', 'Winning the Nobel Prize in Medicine'], 'Armattoe was a physician, researcher and writer; he was not a Nobel laureate.');
        else Object.assign(q, { prompt: 'Name the physician and writer discussed in this lesson.', answer: 'Raphael Armattoe', explanation: 'He worked as a physician and researcher and wrote prose and poetry.' });
      }
    }
    sources.push('https://www.newulsterbiography.co.uk/index.php/home/viewperson/1865');
    questionReview = true;
  }
  if (id === 'b5_history_4_3_2') sources.push('https://grcl.gov.gh/about.php');
  if (id === 'b5_history_5_3_1') sources.push('https://gna.org.gh/2026/02/the-bloodshed-that-sealed-ghanas-agitation-for-self-rule/');
  if (id === 'b5_owop_1_1_1') {
    lesson.chunks[1] = page('Human abilities and varied lives', 'People use language, reasoning, creativity and cooperation in complex ways. They create art, keep histories, develop technologies and think about right and wrong. Other animals also communicate, learn and solve some problems, so these abilities should not be described as wholly absent outside humans.', 'Many religious traditions connect human dignity with creation beliefs and duties of care. Not every person worships, speaks, reads or moves in the same way. Disability, belief or a different way of communicating does not reduce someone’s humanity or value.');
    lesson.summary_points = ['I can describe human abilities and responsible uses of them.', 'I know that people have different abilities and ways of communicating.', 'I can describe religious beliefs about dignity respectfully.', 'I will respect people and care for other living things.'];
  }
  if (id === 'b5_owop_2_2_1') {
    lesson.chunks[1] = page('Housing must fit the animal', 'A suitable animal home needs species-appropriate space for normal movement and behaviour, weather protection, ventilation, security and safe access for adult care. Different animals have different needs. Being able only to stand, turn and lie down is not enough to demonstrate good welfare.', 'Terms in the lesson include hutch for a rabbit shelter, kennel for a dog shelter, loft for pigeons, coop or pen for fowl and aquarium or pond for suitable fish. A name alone does not make the housing adequate.');
    lesson.chunks[2] = page('A paper design, not a real animal house', 'Draw a model and label the needs each feature addresses. Do not use a small model’s dimensions as a real housing plan. A responsible adult must check current species-specific welfare guidance and arrange suitable space, companionship, exercise and veterinary care.', 'Learners can use paper or safe craft materials. Adults handle saws, wire, nails and actual construction. Wild animals should not be captured for a class pet.');
    lesson.summary_points = ['I can identify animal needs and explain housing features.', 'I know that different species need different care and space.', 'I will use a safe paper model rather than build real housing from a tiny example.', 'I will leave animal-care and construction decisions to responsible adults.'];
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/90 cm|60 cm|50 cm|hutch.*build|saw|mesh.*fix/i.test(q.prompt + ' ' + q.answer)) {
      if (q.type === 'multiple_choice') mc(q, 'What should guide a real animal-housing plan?', 'Species-specific welfare guidance checked by a responsible adult', ['A tiny classroom model alone', 'Only the cheapest material', 'Just room to turn around'], 'Real housing must meet the animal’s full needs.');
    }
    questionReview = true;
  }
  if (id === 'b5_owop_1_3_2') {
    lesson.chunks[0] = page('Road users and signs', 'Road users include pedestrians, cyclists, drivers and passengers. Learn the relevant signs and pedestrian signals with a responsible adult. Red means stop for the traffic it controls; green does not remove the need to check that the way is clear. A footbridge or designated crossing can provide a suitable route.');
    lesson.chunks[1] = page('Choosing and using a crossing', 'Use a suitable pedestrian route and crossing with adult guidance. Stop back from traffic, look and listen in all directions and keep checking while crossing. Turning vehicles, parked vehicles and other obstacles can hide hazards. Do not assume every driver has stopped because a crossing is marked.', 'Avoid distractions, running into the road or stepping out between parked vehicles. If you cannot see clearly, seek a safer place with adult help. Practise with pictures or paper maps, not unsupervised real-road crossing.');
    lesson.chunks[2] = page('Passengers and cyclists', 'Use the appropriate seat belt or child restraint and remain safely seated. Leave a vehicle only when it has stopped and an adult confirms a safe exit. Keep hands and head inside.', 'Cycling needs appropriate skills, a suitable helmet, safe equipment and adult guidance. Follow Ghana’s traffic rules; do not follow the incorrect instruction to ride on the left. Report a dangerous journey to a trusted adult without distracting or confronting a driver.');
    mc(practice[0], 'What should a learner do before crossing a road?', 'Use a suitable crossing with adult guidance, looking and listening in all directions', ['Look in only one direction', 'Run from behind a parked car', 'Keep watching a phone'], 'Keep checking for traffic and hidden hazards; a memorised sequence alone does not make a crossing safe.');
    mc(practice[9], 'Which is a safer crossing choice?', 'Use an appropriate crossing with adult guidance and keep checking traffic', ['Run between moving cars', 'Step out behind a parked lorry', 'Look only at a phone'], 'A marked crossing does not guarantee every vehicle has stopped.');
    lesson.summary_points = ['I can identify different road users and a suitable pedestrian route.', 'I will use adult guidance and look and listen in all directions before and during crossing.', 'I will use an appropriate seat belt or restraint.', 'I will report a dangerous journey to a trusted adult.'];
    sources.push('https://nacca.gov.gh/wp-content/uploads/2019/04/ENGLISH-PRMARY-4-6.pdf', 'https://ghanalegal.com/laws_subdomain/acts/id/391/right-hand-traffic-act/');
    questionReview = true;
  }
  if (id === 'b5_owop_1_3_1') {
    lesson.chunks[0] = page('Commitment and care', 'Commitment means being dependable and showing care through reasonable agreements. Family members and carers can support one another in many different household arrangements. Adults remain responsible for children’s care.');
    lesson.chunks[2] = page('Understanding difficulties without blame', 'Illness, poverty, unemployment, separation and other difficulties have different causes. They do not prove that a child or family lacks commitment. Support, fair communication and appropriate adult help can matter during difficult times.');
    lesson.chunks[3] = page('Suitable contributions and safe help', 'A learner can do safe, age-appropriate tasks, care for shared materials and communicate honestly. Duties must leave room for school, rest and wellbeing. Adults handle unsafe or overwhelming tasks.', 'Privacy deserves respect, but a child must not keep abuse, danger or a harmful demand secret. Tell a trusted adult and seek another adult if the first does not help.');
    Object.assign(lesson.exercises[1], { prompt: 'A family’s difficulties do not prove that a child lacks commitment.', answer: 'True', explanation: 'Difficulties have different causes; children should not be blamed for adult circumstances.' });
    mc(practice[2], 'What is a constructive response when a family faces difficulties?', 'Seek appropriate support and communicate fairly', ['Blame a child for poverty', 'Assume every separation means failure', 'Hide every problem'], 'Families may need support for many reasons.');
    Object.assign(practice[3], { prompt: 'A child’s family task should be safe and leave time for school and rest.', answer: 'True', explanation: 'Adults remain responsible for care and suitable responsibilities.' });
    Object.assign(practice[4], { prompt: 'A learner should tell a trusted adult about danger even if asked to keep it a family secret.', answer: 'True', explanation: 'Privacy must not hide harm.' });
    mc(practice[5], 'A task is unsafe or too much for a learner. What should they do?', 'Ask a trusted adult for help or an appropriate alternative', ['Hide the difficulty', 'Miss school to do it', 'Continue without support'], 'A child should not take on adult care responsibilities.');
    lesson.summary_points = ['I can show commitment through safe, reasonable agreements.', 'I will communicate when I need help.', 'I know that family difficulties have different causes.', 'I will not keep danger or abuse secret.'];
    questionReview = true;
  }
  if (id === 'b5_owop_3_3_1') {
    lesson.chunks[0] = page('Dignity and children’s rights', 'Children need care, protection, education, health support and a chance to be heard. They should be protected from violence, neglect, humiliation and exploitation. Rights do not depend on earning them through chores or obedience.', 'Families differ. A trusted adult can help a learner understand a concern and find appropriate support. Questions about particular legal entitlements need suitable professional guidance; this lesson explains general principles, not individual legal outcomes.');
    lesson.chunks[2] = page('Responsibilities do not cancel rights', 'A learner can respect others, attend learning and do suitable tasks while still receiving care and protection. A mistake calls for safe guidance, not the loss of food, education, dignity or safety. Speak to a trusted adult about a harmful demand, including another adult when necessary.');
    lesson.summary_points = ['I know that children deserve care, protection, education and dignity.', 'I will respect others’ rights and do suitable tasks.', 'I know that rights are not rewards for obedience.', 'I can seek trusted adult help about harm.'];
    sources.push('https://www.unicef.org/child-rights-convention/convention-text-childrens-version');
  }
  if (id === 'b5_owop_4_2_1' || id === 'b5_rme_5_1_1') {
    lesson.chunks[0] = page('Guidance, discipline and character', 'Parents and carers can teach responsible habits through clear explanations, example, listening and nonviolent guidance. Character describes qualities shown in behaviour; a person is not simply good or bad because of one mistake.', 'Religious teachings about honouring or respecting parents can be studied within their traditions. They do not require a learner to accept violence, abuse, humiliation or unsafe instructions.');
    lesson.chunks[2] = page('Responding and seeking help', 'Listen to a reasonable correction, ask for clarification and help repair a mistake safely. Adults should explain expectations and listen to children too. Respectful disagreement is possible.', 'A child can tell another trusted adult about unsafe or harmful treatment. Asking for help is responsible. Adults must not withhold basic care or use violence as discipline.');
    if (id === 'b5_owop_4_2_1') {
      lesson.chunks[1] = page('Building responsible habits', 'Set clear, suitable routines and explain their purpose. Adults can model honesty and kindness, notice effort and help a learner practise a better choice. Any consequence should be reasonable, nonviolent and suited to the situation. Reminders and adjustments may be needed; needing support is not a character fault.');
      mc(practice[0], 'What is helpful discipline?', 'Learning responsible habits through clear, nonviolent guidance', ['Accepting every demand without question', 'Humiliating a learner', 'Withholding basic care'], 'Guidance should teach and protect.');
      mc(practice[2], 'Which correction can help a learner understand a mistake?', 'Explain the concern, listen and practise a safer choice', ['Use violence', 'Shame them publicly', 'Refuse food'], 'Positive guidance preserves dignity and safety.');
      Object.assign(practice[4], { prompt: 'A learner may ask for help about an unsafe instruction from an adult.', answer: 'True', explanation: 'Authority does not remove a child’s right to protection.' });
      mc(practice[5], 'When a reasonable correction is unclear, what can a learner do?', 'Listen and ask for clarification', ['Pretend to understand', 'Assume they deserve harm', 'Hide every concern'], 'Understanding the reason helps learning.');
      mc(practice[7], 'A learner disagrees with a home rule. What can help?', 'Ask respectfully for an explanation and seek help if it is unsafe', ['Never raise a concern', 'Assume every rule is harmful', 'Keep danger secret'], 'Respectful communication and safety can go together.');
      Object.assign(arena[4], { prompt: 'A clear reason for a rule helps us u________ it.', answer: 'understand', explanation: 'Understanding supports responsible choices.' });
      mc(arena[7], 'A learner makes a mistake. Which adult response teaches safely?', 'Discuss it calmly and agree on a reasonable repair', ['Use violence', 'Publicly humiliate them', 'Withhold food'], 'Correction should be nonviolent, proportionate and respectful.');
    } else {
      Object.assign(arena[2], { prompt: 'Qualities shown in a person’s behaviour are called:', answer: 'character', explanation: 'A person is not defined as wholly good or bad by one mistake.' });
      mc(arena[6], 'A learner is unexpectedly left with a younger child and feels unsafe. What should happen?', 'Contact a trusted adult for safe care and help', ['Take on all adult duties alone', 'Lock everyone in without guidance', 'Keep the situation secret'], 'Adults are responsible for arranging safe care.');
      mc(arena[7], 'After a difficult school report, what is a helpful next step?', 'Discuss what support and practice would help', ['Assume effort alone explains every difficulty', 'Hide the report forever', 'Accept humiliation'], 'Learning can need suitable support as well as practice.');
    }
    lesson.summary_points = ['I can describe clear, nonviolent guidance.', 'I can listen, ask questions and help repair a mistake safely.', 'I know that I deserve care and protection.', 'I will seek help about harmful or unsafe treatment.'];
    sources.push('https://www.unicef.org/child-rights-convention/convention-text-childrens-version');
    questionReview = true;
  }
  if (id === 'b5_rme_4_1_1' || id === 'b5_rme_5_2_1') {
    lesson.chunks[1] = page('Fair responsibilities and adult care', 'Dependable communication and suitable tasks can support family life. Children’s duties must fit their age, ability, schooling and wellbeing. Adults provide care and arrange help when illness or other difficulties affect the household.', 'A learner may need a reminder, support or an adjusted task. This does not make them uncaring. Do not blame poverty, separation or school difficulties on a child. Seek adult help about danger or harmful secrecy.');
    if (id === 'b5_rme_4_1_1') {
      Object.assign(lesson.exercises[1], { prompt: 'Families can show commitment in different safe and respectful ways.', answer: 'True', explanation: 'Religious participation is not a test of whether a learner cares about family.' });
      mc(practice[2], 'What helps a family facing a difficulty?', 'Appropriate support and fair communication', ['Blaming a child for every problem', 'Keeping danger secret', 'Removing basic care'], 'Difficulties have different causes.');
      mc(practice[5], 'A water container is too heavy for a learner. What shows responsibility?', 'Ask an adult for help rather than lift it unsafely', ['Lift it alone regardless', 'Hide an injury', 'Miss school to keep carrying'], 'Safe contributions fit the learner.');
      mc(practice[7], 'Younger siblings are quarrelling and a learner feels unsafe. What should they do?', 'Get a trusted adult’s help', ['Physically force them apart', 'Accept harm as a duty', 'Keep it secret'], 'Adults remain responsible for safe care.');
    } else {
      lesson.chunks[2] = page('Why responsibility matters', 'Honesty, appropriate care of resources and reasonable agreements can help people rely on one another. A mistake can be repaired and a skill can be learned. Responsibility does not guarantee wealth or prevent every difficulty, and children are not responsible for solving adult problems.');
      Object.assign(practice[3], { prompt: 'A child should not be blamed for a family’s poverty or adult problems.', answer: 'True', explanation: 'Families can need support for many reasons.' });
      mc(practice[7], 'What is a useful response to a missed responsibility?', 'Explain the problem and agree on a suitable repair or support', ['Label the person bad forever', 'Assume poverty proves irresponsibility', 'Ignore safety'], 'Focus on actions, fair support and repair.');
      mc(practice[8], 'Which learner shows responsibility?', 'A learner who studies and asks for help with an unsafe task', ['A learner who hides danger', 'A learner forced to miss school for work', 'A learner denied rest for chores'], 'Suitable duties preserve school, rest and safety.');
    }
    lesson.summary_points = ['I can keep reasonable agreements and communicate honestly.', 'I will do safe tasks suited to my age and ability.', 'I know that adults remain responsible for children’s care.', 'I will ask for help when a task is unsafe or overwhelming.'];
    questionReview = true;
  }
  if (id === 'b5_rme_1_1_1') {
    lesson.chunks[0] = page('Creation beliefs and human dignity', 'Many religious traditions teach that people are created with dignity. Christian and Islamic writings and particular African traditional accounts express this in different ways. Describe a belief within its tradition rather than assume every learner shares it.', 'People have varied appearances, abilities, interests and ways of communicating. No single feature determines someone’s worth. Respect includes suitable support and protection from discrimination.', 'Examples studied here include Psalm 139, which expresses praise for being made, and Qur’an 49:13, which describes nations and tribes knowing one another. The Akan concept <em>nkrabea</em> means destiny. Fingerprints differ even between identical twins; talents and experiences can differ too.');
    lesson.chunks[2] = page('Respectful care of the body', 'Use appropriate care with trusted adult guidance. Avoid unknown cosmetic products or harmful pressure to change appearance. Seek suitable health advice about a concern rather than share products or medicines.', 'Medical care, disability support and assistive devices do not reduce dignity. Skin colour, a scar or a health condition is never a reason for shame. A lesson about creation must not blame someone for their body or treatment.');
    mc(practice[7], 'What should guide a decision about an unfamiliar skin product?', 'Trusted adult and suitable professional advice', ['Pressure from friends', 'A promise from an unknown seller', 'Shame about natural skin colour'], 'Avoid harmful products and seek appropriate advice without blaming appearance.');
    mc(practice[9], 'Which statement respects a person’s dignity?', 'People deserve respect and suitable care regardless of appearance', ['Medical treatment lowers dignity', 'A skin condition deserves teasing', 'Everyone must look alike'], 'Dignity is not conditional on body shape, colour or health.');
    lesson.summary_points = ['I can describe creation beliefs respectfully within their traditions.', 'I will respect people with different appearances and abilities.', 'I will seek suitable guidance about health or unfamiliar products.', 'I know that care and assistive devices do not reduce dignity.'];
    questionReview = true;
  }
  return { sources, questionReview };
}
module.exports = { fix };
