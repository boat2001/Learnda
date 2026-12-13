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
  if (['b6_owop_4_2_1', 'b6_rme_5_1_1'].includes(id)) {
    lesson.chunks[1] = page('Children’s safe contributions and adult responsibility', 'Learners can communicate honestly, care for shared resources and do reasonable tasks suited to their age, ability and needs. Reminders and adjustments may help. Adults remain responsible for care, medicines and adult duties.', 'Respect does not require accepting violence, unsafe instructions or harmful secrecy. A child should not mediate abuse or be blamed for poverty, separation or adults’ emotions. Seek a trusted adult, and another if the first does not help. Apologies can support repair, but forgiveness cannot be demanded as a condition of safety.');
    lesson.chunks[2] = page('Harmony includes safety and dignity', 'Harmony means living together with care, fair communication and protection. It is more than silence or agreement. Ordinary differences can be discussed respectfully, while threats and violence require suitable adult and safeguarding help.', 'Families have different circumstances. Illness, learning difficulty or needing support does not show laziness or a lack of care. Religious teachings about family values can be studied within their traditions without requiring every learner to participate in worship.');
    if (id === 'b6_owop_4_2_1') {
      Object.assign(lesson.exercises[3], { prompt: 'Name one action that can harm relationships at home.', answer: 'For example, bullying, lying to harm someone or damaging shared property', explanation: 'A respectful disagreement or request for help is not wrongdoing.' });
      mc(practice[7], 'A learner feels unsafe during a family conflict. What should they do?', 'Seek a trusted adult’s help, even if someone asks for secrecy', ['Keep danger secret', 'Mediate violence alone', 'Assume it is their fault'], 'Safety and support matter more than hiding harm.');
      mc(arena[7], 'An older relative is ill and a learner is unsure about care. What is helpful?', 'Contact a responsible adult for suitable help', ['Choose and give medicines alone', 'Keep the illness secret', 'Take on every adult duty'], 'Adults organise care and medicines.');
    } else {
      mc(practice[3], 'Which action can support a respectful family relationship?', 'Communicate honestly and help repair a mistake safely', ['Demand immediate forgiveness', 'Hide danger', 'Blame a child for adult problems'], 'Repair and safety do not require forced forgiveness.');
      Object.assign(arena[3], { prompt: 'Families can show care through different safe activities without compulsory religious participation.', answer: 'True', explanation: 'Religious belief and participation must not be used as a test of a child’s care.' });
      mc(arena[6], 'A cousin damages a pencil accidentally. What is a constructive response?', 'Discuss what happened and a reasonable repair without retaliation', ['Damage their belongings', 'Demand that feelings disappear immediately', 'Invent an accusation'], 'Acknowledge harm and seek suitable repair.');
    }
    lesson.summary_points = ['I can communicate respectfully and keep reasonable agreements.', 'I will do safe tasks suited to my age and needs.', 'I know that adults remain responsible for care.', 'I will seek help about harm and will not keep danger secret.'];
    sources.push('https://www.unicef.org/child-rights-convention/convention-text-childrens-version');
    questionReview = true;
  }
  if (id === 'b6_rme_5_2_1') {
    lesson.chunks[2] = page('Responsible actions and suitable support', 'Examples include honesty, appropriate care of shared property, communicating plans and safe age-appropriate tasks. A learner can ask for a reminder, adjustment or help without being labelled lazy.', 'Privacy deserves respect but must not conceal danger or abuse. Participation in prayer is not a test of whether a child cares. Adults provide care and should not assign unsafe duties or withhold basic needs.');
    mc(lesson.exercises[3], 'Which action harms trust?', 'Inventing a lie to harm another person', ['Asking for help about danger', 'Requesting an adjusted task', 'Declining unsafe work'], 'Speaking up about harm is responsible.');
    mc(arena[6], 'A requested task feels unsafe or too difficult. What is responsible?', 'Explain the concern and ask an adult for suitable support', ['Obey regardless of danger', 'Hide an injury', 'Assume needing help is a fault'], 'Suitable responsibilities consider age, ability and safety.');
    lesson.summary_points = ['I can distinguish attitudes from actions.', 'I can show honesty and appropriate care through safe actions.', 'I will ask for help or an adjustment when needed.', 'I know that privacy must not hide harm.'];
    questionReview = true;
  }
  if (id === 'b6_owop_3_3_1') {
    lesson.chunks[0] = page('Understanding harm without blame', 'Child abuse can include physical violence, emotional harm, sexual abuse, neglect and exploitation. Protection is not limited to injuries described as severe. A child cannot make adult sexual activity with them acceptable by appearing to agree.', 'A learner does not have to identify a legal category or prove a case before seeking support. Abuse is never the child’s fault, including when the child froze, complied or could not say no.');
    lesson.chunks[2] = page('Sources of safeguarding support', 'A trusted adult can help arrange protection through appropriate services such as DOVVSU, the Department of Social Welfare, CHRAJ or a health facility. Different services have different roles; the response depends on the concern.', 'Abuse should not be treated as an ordinary disagreement for a child or community mediator to settle privately. Do not confront a suspected abuser, investigate or promise absolute secrecy. Seek appropriate safeguarding help.');
    sources.push('https://www.unicef.org/child-rights-convention/convention-text-childrens-version');
  }
  if (id === 'b6_owop_1_4_1') {
    lesson.chunks[1] = page('Unsafe food is not always visibly spoiled', 'Unsafe hands, water, utensils, storage, undercooking or chemical contamination can make food unsafe. Visible mould, damaged containers or unusual appearance may be warning signs, but harmful contamination may also have no visible warning.', 'Do not taste, deliberately sniff closely or touch questionable food to test it. A normal appearance or smell does not prove safety. Tell a carer and leave decisions about safe handling or disposal to a responsible adult.');
    lesson.chunks[2] = page('Appropriate prevention and adult decisions', 'Suitable handwashing, safe water, separating raw and ready-to-eat food, adequate cooking and appropriate temperatures help reduce risk. Adults follow relevant storage and preparation instructions. Covering food alone does not make it safe indefinitely.', 'Reheating does not reliably make spoiled or badly stored food safe. A registration number, neat stall or expiry label alone is not a complete safety test. Classroom practice uses safe pictures and models, not suspicious food.');
    lesson.summary_points = ['I can explain contamination and suitable prevention.', 'I know that normal-looking food may still be unsafe.', 'I will not taste or closely sniff food to test safety.', 'I will ask a responsible adult about doubtful food.'];
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/sour taste|taste.*spoil|reheat.*safe|very hot.*safe/i.test(q.prompt + ' ' + q.answer + ' ' + q.explanation)) {
      if (q.type === 'true_false') Object.assign(q, { prompt: 'Tasting questionable food is a safe test.', answer: 'False', explanation: 'Do not taste it; ask a responsible adult.' });
      else if (q.type === 'multiple_choice') mc(q, 'What should a learner do with questionable food?', 'Leave it alone and tell a responsible adult', ['Taste it', 'Sniff it closely', 'Assume reheating fixes every problem'], 'Unsafe contamination can be invisible.');
    }
    sources.push('https://www.fda.gov/consumers/consumer-updates/are-you-storing-food-safely');
    questionReview = true;
  }
  if (id === 'b6_owop_2_2_1') {
    lesson.chunks[2] = page('Adult-managed preparation and application', 'Suitable treated manure can add nutrients and organic matter, but raw animal waste may contain pathogens. A dark or low-smell appearance does not prove safe treatment. Adults follow appropriate agricultural and hygiene guidance for the material, crop and conditions.', 'Learners should use safe prepared classroom models or records instead of collecting, turning or applying animal waste. A fixed number of weeks is not a universal guarantee of safety.');
    lesson.chunks[3] = page('Safe investigation', 'Adults manage waste, treatment, application and protection of food and water sources. Learners keep clear of manure heaps and wash after approved garden tasks. For a plant comparison, use safe teacher-approved materials, record conditions and keep other factors comparable.');
    lesson.summary_points = ['I can explain suitable manure’s role in soil.', 'I know that raw animal waste can carry hazards.', 'I will leave treatment and application to responsible adults.', 'I can use safe records or models for an investigation.'];
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/1.?3 months|2.?3 weeks|collect.*dropping|wear.*glove/i.test(q.prompt + ' ' + q.answer)) {
      if (q.type === 'multiple_choice') mc(q, 'Who should handle animal-waste treatment and application?', 'Responsible adults following suitable guidance', ['Learners collecting fresh droppings', 'Anyone relying only on smell', 'Children turning manure alone'], 'Learners use safe models and records.');
    }
    questionReview = true;
  }
  if (id === 'b6_history_6_2_1') {
    lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('Kotoka International Airport is named after him.', 'The Accra airport was formerly named after him; the government announced the restoration of the name Accra International Airport on 23 February 2026.'));
    sources.push('https://mot.gov.gh/10/16/1/328/government-reverts-kotoka-international-airport-to-accra-international-airport');
  }
  if (id === 'b6_history_6_1_1') sources.push('https://library.parliament.gh/about.php', 'https://presidency.gov.gh/mahama-signs-accra-reset-memoranda-sets-60-day-implementation-deadline/');
  return { sources, questionReview };
}
module.exports = { fix };
