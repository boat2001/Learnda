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
  if (id === 'b6_science_2_1_5') {
    lesson.chunks = [page('Understanding a covered-candle demonstration', 'Study a teacher-selected recording or a properly managed adult demonstration. A candle enclosed by a jar burns for a time, then goes out as conditions become unsuitable for its flame. Oxygen remains; the observation does not show that all oxygen has been consumed.', 'With comparable candles and controlled conditions, a larger jar can allow longer burning. A water rise in a jar version also involves temperature and pressure changes, so it is not a simple measure of oxygen consumed.'),
    page('The fire triangle', 'Ordinary fires in this lesson need fuel, sufficient heat and oxygen from air. Removing a needed condition can stop burning. This is an explanation model, not an instruction for learners to fan flames, handle fuels or experiment with fire.'),
    page('A learner’s response to fire', 'Move away from danger, alert others and get responsible adult or emergency help from a safe place. Do not approach a burning pan, move it, cover it with a cloth, operate a gas cylinder or try an extinguisher yourself. Never throw water on an oil or electrical fire.', 'If clothing catches fire, the taught response is stop, drop and roll to help smother flames, while help is sought. Adults arrange appropriate fire-safety training and safe escape plans.')];
    mc(lesson.exercises[0], 'What can we conclude when a covered candle goes out?', 'Conditions no longer sustain its flame; not all oxygen is necessarily gone', ['Every gas has disappeared', 'All oxygen is definitely gone', 'The jar has become a vacuum'], 'The observation needs a careful explanation.');
    mc(practice[4], 'A pan catches fire. What should a learner do?', 'Move away, alert others and get adult or emergency help from safety', ['Cover it with a wet cloth', 'Move the burning pan', 'Pour water into it'], 'Do not attempt firefighting or approach the pan.');
    mc(practice[7], 'Why is a water rise in a candle-and-jar demonstration not a simple oxygen measurement?', 'Temperature and pressure changes also affect it', ['Water always replaces every oxygen molecule', 'All gases disappear', 'The glass creates water'], 'The setup has several changing conditions.');
    mc(arena[7], 'What makes a comparison of jar sizes more useful?', 'Comparable candles and controlled conditions', ['Changing every factor at once', 'Assuming burn time always triples exactly', 'Learners making fires alone'], 'A larger jar does not justify an exact time prediction without a suitable model and evidence.');
    lesson.summary_points = ['I can explain the fire triangle for ordinary fires.', 'I know that a covered candle can go out while oxygen remains.', 'I will not carry out fire experiments or approach a burning pan.', 'I will move to safety, alert others and get adult or emergency help.'];
    sources.push('https://abel.math.harvard.edu/~knill/pedagogy/waterexperiment/index.html', 'https://www.london-fire.gov.uk/safety/the-home/cooking/pan-fires/');
    questionReview = true;
  }
  if (id === 'b6_science_4_1_2') {
    lesson.chunks = [page('Thermometers and their purpose', 'A clinical thermometer is designed for body-temperature measurement. Digital models show a reading numerically; some signal when a measurement is ready. Infrared models need correct positioning and instructions. A laboratory thermometer is not a substitute for an appropriate clinical device.', 'Older liquid-in-glass clinical thermometers may have a constriction, or kink, to retain a reading. Study a picture only; do not shake or put glass devices in your mouth. Leave broken devices untouched and tell an adult.'),
    page('Safe classroom measurement learning', 'Practise reading a model display or scale. A responsible adult uses a suitable clinical thermometer according to its specific instructions for cleaning, placement and timing. Do not measure classmates as a game or share devices without suitable hygiene.', 'Record the value, unit, time and measurement context. Different methods and circumstances can affect readings. Do not use one fixed waiting time for every device.'),
    page('Readings and suitable care', 'About 37°C is a familiar reference value, not a rule that every healthy person always reads exactly 37°C. A reading alone cannot identify an illness or decide which medicine to use.', 'Tell a trusted carer if you feel unwell. Adults seek appropriate health advice based on the person, symptoms and measurement, not a classroom table alone. Someone seriously unwell may need prompt care even without a high reading.')];
    Object.assign(lesson.exercises[2], { prompt: 'A temperature reading alone tells us which illness a person has.', answer: 'False', explanation: 'Suitable assessment considers more than one number.' });
    Object.assign(lesson.exercises[3], { prompt: 'Name one piece of information to record with a model temperature reading besides the number.', answer: 'The unit (°C), time or measurement context', explanation: 'A clear record includes the unit and relevant context.' });
    mc(practice[1], 'Who should organise actual body-temperature measurement for a learner?', 'A responsible adult following the device instructions', ['A classmate running a game', 'A learner shaking a glass device', 'Someone guessing the placement'], 'Use an appropriate device and suitable adult guidance.');
    Object.assign(practice[2], { prompt: 'A model thermometer scale should be read carefully with its unit.', answer: 'True', explanation: 'Read the scale or display accurately without testing classmates.' });
    mc(practice[3], 'What determines the correct measurement time for a device?', 'Its instructions and the appropriate measurement method', ['One time for every thermometer', 'How quickly a learner wants to finish', 'A guess from its colour'], 'Devices and methods differ.');
    mc(practice[5], 'What can a reading such as 36.8°C tell us by itself?', 'A recorded temperature value, without diagnosing an illness', ['The exact illness', 'Which medicine to share', 'That serious illness is impossible'], 'Readings must be considered with context and symptoms.');
    mc(practice[9], 'A learner has a high temperature reading and feels unwell. What should they do?', 'Tell a trusted carer for suitable health advice', ['Choose medicine from a lesson', 'Hide it', 'Diagnose a classmate'], 'An adult helps arrange appropriate care.');
    lesson.summary_points = ['I can read a model thermometer and record °C and context.', 'I will leave actual measurement to responsible adult guidance.', 'I know that readings vary with method and circumstances.', 'I will seek help about illness rather than diagnose from one number.'];
    sources.push('https://www.nhs.uk/symptoms/fever-in-children/');
    questionReview = true;
  }
  if (id === 'b6_science_5_2_1') {
    lesson.chunks = [page('Atopic eczema and kindness', 'Atopic eczema can cause itchy, dry, inflamed skin. Its appearance varies, including across skin tones. It is not contagious. A carer and suitable health professional can help choose appropriate care.', 'Triggers and suitable products vary. Do not share medicines, apply unknown products or exclude foods without suitable advice. Do not blame a person’s eczema on dirt or tease them.'),
    page('Recognising a serious concern', 'Meningitis is inflammation of the membranes around the brain and spinal cord and has different causes. Possible warning signs include fever, severe headache, neck stiffness, unusual drowsiness or confusion. Symptoms can vary; a rash or every listed sign may be absent.', 'Suspected meningitis needs urgent medical attention. Tell a trusted adult promptly about someone seriously unwell; do not wait for every sign or perform a rash test before seeking help.'),
    page('Appropriate prevention and care', 'Vaccines protect against particular causes of meningitis, not every cause. Carers follow suitable health guidance about vaccination, contacts and illness. Do not choose preventive medicine yourself.', 'Suitable hygiene and ventilation may be helpful measures, but no single routine guarantees prevention. Do not sleep outside because of a lesson instruction; adults decide on safe care and conditions.')];
    Object.assign(lesson.exercises[3], { prompt: 'What can protect against particular vaccine-preventable causes of meningitis?', answer: 'Suitable vaccination', explanation: 'Vaccines do not cover every cause. Follow appropriate health guidance.' });
    mc(practice[4], 'What should guide eczema care and product choices?', 'Suitable advice from a carer and health professional', ['A classmate’s shared medicine', 'Excluding foods without advice', 'An unknown product'], 'Care needs vary.');
    mc(practice[6], 'Which statement about meningitis is accurate?', 'Suspected meningitis needs urgent care, even without every listed sign', ['A rash is always required', 'Sleeping outside guarantees prevention', 'Vaccines cover every cause'], 'Do not delay help while waiting for all symptoms.');
    mc(practice[9], 'What is a responsible response to a child’s eczema concern?', 'Ask a carer about suitable care and avoid sharing medicines', ['Apply any product advertised online', 'Exclude foods without advice', 'Blame the child for dirt'], 'Eczema is not contagious and needs suitable individual care.');
    mc(arena[2], 'What should a learner seek before using an unfamiliar skin-care product?', 'Suitable adult or professional advice', ['An unknown seller’s promise', 'A classmate’s medicine', 'Pressure about appearance'], 'A familiar or natural label does not guarantee a product suits someone’s skin.');
    lesson.summary_points = ['I know that atopic eczema is not contagious.', 'I will seek suitable help about a skin concern and treat people kindly.', 'I know that suspected meningitis needs urgent medical care.', 'I will not wait for every sign or a rash before seeking help.', 'I know that vaccines cover particular causes, not every cause.'];
    sources.push('https://www.nhs.uk/conditions/atopic-eczema/', 'https://www.who.int/news-room/fact-sheets/detail/meningitis');
    questionReview = true;
  }
  if (id === 'b6_science_2_1_1') sources.push('https://science.nasa.gov/sun/facts/');
  const reviewed = require('./b6_core_review').fix(draft);
  sources.push(...reviewed.sources);
  questionReview = questionReview || reviewed.questionReview;
  const language = require('./b6_language_review').fix(draft);
  sources.push(...language.sources);
  questionReview = questionReview || language.questionReview;
  return { sources, questionReview };
}
module.exports = { fix };
