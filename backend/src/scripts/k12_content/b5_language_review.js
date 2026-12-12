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
  if (id === 'b5_english_2_7_3') {
    lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('This time, the water was clear and safe.', 'This time, the water was clearer. The teacher explained that clear water was not automatically safe to drink; the model was not a drinking-water treatment.'));
  }
  if (id === 'b5_english_4_14_1') {
    lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p
      .replace('dirty water, a cup', 'teacher-prepared water with clean soil for demonstration only, a labelled collection container')
      .replace('place the bottle over a cup', 'place the bottle over the labelled collection container')
      .replace('pour in the dirty water', 'pour in the teacher-prepared demonstration water')
      .replace('This filter removes dirt but not all germs – always boil water before drinking.', 'This is a teacher-supervised model, not a drinking-water treatment. Do not drink its output. Filtering for clarity does not remove every germ or harmful chemical, and boiling does not remove harmful chemicals. Adults choose an appropriate safe drinking-water source.'));
    Object.assign(lesson.exercises[2], { prompt: 'Clearer water from a classroom filter is automatically safe to drink.', answer: 'False', explanation: 'Do not drink classroom filter output. Clarity does not prove safety.' });
    mc(practice[6], 'Which instruction clearly explains a safe paper task?', 'First, fold the paper in half and press the crease', ['Do the paper thing', 'Finish before starting', 'Use an unknown chemical'], 'A precise action and order help the reader.');
    questionReview = true;
    sources.push('https://www.cdc.gov/global-water-sanitation-hygiene/about/about-household-water-treatment.html');
  }
  if (id === 'b5_english_2_6_4') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace('An <strong>acronym</strong> is made from the first letters of words:', 'An initial-letter abbreviation uses the first letters of words. An <strong>acronym</strong> is usually spoken as a word, while an <strong>initialism</strong> is spoken letter by letter. The following are initial-letter abbreviations:'));
    lesson.exercises[0].explanation = 'WHO is an initial-letter abbreviation for World Health Organization.';
    for (const q of [...practice, ...arena]) {
      q.prompt = q.prompt.replace('the acronym PTA', 'the abbreviation PTA');
      q.explanation = q.explanation.replace('An acronym is made from the first letters of words: P-T-A for Parent–Teacher Association.', 'PTA is an initialism: the letters stand for Parent–Teacher Association.').replace(/^Acronym\.$/, 'An initial-letter abbreviation.');
    }
    mc(arena[0], 'An initial-letter abbreviation spoken as a word is usually called an:', 'acronym', ['ordinary plural', 'adverb', 'apostrophe'], 'An initialism is usually spoken letter by letter.');
    lesson.summary_points = ['I can distinguish an acronym spoken as a word from an initialism spoken letter by letter.', 'I can explain clipping with a taught example.', 'I can explain a simple pun through its meanings.', 'I will choose wording suitable for my audience.'];
    questionReview = true;
  }
  if (id === 'b5_english_1_6_2') {
    lesson.chunks[0] = page('Listening in an accessible way', 'Choose a suitable position and supports so you can follow the speaker or screen. Notes, a reading guide, captions, movement or another agreed support may help. Eye contact, a particular facial expression and remaining still are not required evidence of understanding.', 'Show understanding by summarising, asking a relevant question or identifying a main point. Respect classmates who listen differently.');
    lesson.summary_points = ['I can prepare for a talk and listen for its main points.', 'I can use notes or another helpful support.', 'I will ask for a repeat or clarification when needed.', 'I can show understanding through a summary and relevant questions.'];
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/eye contact|sit up|lean.*forward|facial|hands still/i.test(q.prompt + ' ' + q.answer)) {
      if (q.type === 'true_false') Object.assign(q, { prompt: 'Learners can listen effectively using different suitable supports.', answer: 'True', explanation: 'Understanding can be shown through a summary or relevant question.' });
      else if (q.type === 'multiple_choice') mc(q, 'Which provides useful evidence that a learner understood a talk?', 'A relevant summary of the main points', ['A fixed facial expression', 'Keeping completely still', 'Looking at the speaker without understanding'], 'Use evidence of meaning rather than one required posture.');
    }
    questionReview = true;
  }
  if (id === 'b5_english_1_10_2') {
    lesson.chunks[0] = page('Speaking audibly and comfortably', 'Audible means loud enough for the intended listener to hear. Use a comfortable voice, clear words and suitable pace. Rehearse with feedback and use an agreed microphone or communication aid when helpful. Do not strain, shout or force a particular posture.', 'A learner can speak seated or with suitable support. Ask whether listeners heard and understood; a person’s voice, posture or eye contact does not determine confidence or worth.');
  }
  if (id === 'b5_english_2_9_1') {
    lesson.chunks[0] = page('Accuracy, rate, expression and meaning', 'Fluency combines accurate reading, suitable rate, expression and understanding. A teacher may record words read correctly per minute as one practice measure: for example, 118 words read minus 6 reading errors gives 112 correct words.', 'Text difficulty, familiarity, language and supports affect the record. There is no single rate that proves every B5 learner is fluent. The teacher chooses suitable goals and checks comprehension too.');
  }
  if (id === 'b5_ghanaian_language_1_7_1') {
    lesson.chunks[1] = page('Courtesy and personal boundaries', 'Greeting customs vary. Many contexts favour the right hand, suitable titles or other gestures, but disability, health, comfort and choice matter. Polite words can show respect without contact, bowing, standing or a particular hand.', 'Do not judge a person’s character or family from one gesture. A learner may ask for help or speak about danger even when an adult is talking.');
    lesson.chunks[2] = page('Why courteous communication helps', 'Mepa wo kyɛw, Meda wo ase and Kafra help express requests, gratitude and apologies. Connect words with considerate actions, such as listening, explaining a mistake and respecting boundaries. Courtesy does not guarantee approval or prove a family’s worth.');
    mc(lesson.exercises[1], 'Which Twi expression can show gratitude?', 'Meda wo ase', ['Agoo', 'Mema wo akye', 'Daabi'], 'Meda wo ase means thank you.');
    Object.assign(practice[3], { prompt: 'A respectful form of address should suit the person and context.', answer: 'True', explanation: 'Ask or follow contextual guidance rather than demand one title from everyone.' });
    mc(practice[4], 'What can show courtesy without physical contact?', 'Suitable polite words and consideration', ['Forcing a handshake', 'Mocking disability', 'Judging a family from a gesture'], 'Respect includes personal boundaries.');
    mc(practice[5], 'A learner cannot use the expected greeting gesture. What is respectful?', 'Accept a suitable verbal greeting', ['Call them badly brought up', 'Demand painful movement', 'Exclude them'], 'Access needs and personal boundaries matter.');
    Object.assign(practice[6], { prompt: 'One particular greeting gesture is required from every person in every situation.', answer: 'False', explanation: 'Customs and people’s circumstances vary.' });
    mc(practice[7], 'Seats are limited and someone needs a seat. What helps?', 'Consider access needs and ask an adult to organise seating fairly', ['Assume no child ever needs a seat', 'Push someone out', 'Ignore disability'], 'Fair seating considers actual needs.');
    Object.assign(arena[2], { prompt: 'A person’s greeting should accommodate disability and personal boundaries.', answer: 'True', explanation: 'Courtesy is not a test of one physical gesture.' });
    mc(arena[6], 'A learner uses a different hand because of an injury. What is helpful?', 'Accept the greeting respectfully', ['Demand the injured hand', 'Shame the learner', 'Judge their family'], 'A suitable greeting respects the person’s circumstances.');
    lesson.summary_points = ['I can use Mepa wo kyɛw, Meda wo ase and Kafra appropriately.', 'I will choose a suitable greeting and form of address.', 'I will respect access needs and personal boundaries.', 'I can be courteous while asking for help.'];
    questionReview = true;
  }
  if (id === 'b5_ghanaian_language_2_7_1') {
    lesson.summary_points = ['I can read quietly for understanding with helpful support.', 'I can explain a taught proverb or figurative phrase in context.', 'I can use the story’s evidence to explain its message.', 'I will re-read a relevant section before answering.'];
    Object.assign(arena[2], { prompt: 'A reading guide can help some learners follow a line during silent reading.', answer: 'True', explanation: 'Understanding matters; a little lip movement or using a guide is not a reason for shame.' });
    questionReview = true;
  }
  if (id === 'b5_ghanaian_language_5_7_1') {
    lesson.chunks[0] = page('Written letters and spoken syllables', 'Practise the checked spellings <em>adwumayɛ</em> (8 letters), <em>asɛmmisa</em> (8), <em>nkurofoɔ</em> (8), <em>asubɔnten</em> (9) and <em>anwummerɛ</em> (9). Count written letters for a letter-count task; ɛ and ɔ each count as one.', 'A syllable is a spoken unit, not a written letter. Listen to the teacher’s pronunciation to divide words into syllables rather than assume the written-letter count gives the syllable count.');
  }
  if (id === 'b5_ghanaian_language_1_1_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.filter((p) => !p.includes('Wosow abɔfra'));
    // Keep the song intact while replacing the handling directions contained in its paragraph.
    if (!lesson.chunks[0].paragraphs.length) lesson.chunks[0] = page('Lullaby for language practice', '<em>Abɔfra e, da, da, da,<br>Wo maame kɔ asuo, ɔbɛba ntɛm,<br>Wo papa kɔ afuom, ɔbɛba anwummerɛ,<br>Abɔfra e, da, da, da.</em>', 'Listen and sing gently if comfortable. Use a picture or doll for discussion, never a real baby. Infant handling and safe sleep belong with a responsible adult; do not shake a baby.');
  }
  if (id === 'b5_ghanaian_language_2_5_1') {
    lesson.chunks[1] = page('Expression follows the whole sentence', 'Listen to a fluent Twi model and use phrasing, comfortable emphasis and suitable pauses to support meaning. Not every question has the same rising pattern, and feelings do not require one fixed voice. Use the text and context rather than a rigid tone rule.');
  }
  if (id === 'b5_ghanaian_language_5_6_1') {
    lesson.title = lesson.title.replace('Compound Sentences with', 'Linking Clauses with');
  }
  return { sources, questionReview };
}
module.exports = { fix };
