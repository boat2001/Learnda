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
  if (id === 'b6_english_1_6_2') {
    lesson.chunks[0] = page('Accessible attentive listening', 'Use a suitable position and supports to follow the message. Notes, captions, a movement break or another agreed aid may help. Eye contact, sitting still or a fixed expression is not required proof of understanding.', 'Show understanding through a relevant summary, question or explanation. Respect classmates who listen differently and ask for a repeat when needed.');
    for (const i of [0, 1, 9]) mc(practice[i], 'Which is useful evidence that a learner understood a presentation?', 'A relevant summary or question about its main points', ['One fixed posture', 'Keeping eyes on the speaker without understanding', 'Never using an access aid'], 'Understanding matters more than one outward gesture.');
    lesson.summary_points = ['I can prepare a purpose and listen for key ideas.', 'I can use suitable supports and structured notes.', 'I will ask for clarification when needed.', 'I can show understanding with a summary or relevant question.'];
    questionReview = true;
  }
  if (id === 'b6_english_2_8_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace("Esinam took a deep breath, opened the back of the radio and found a loose wire hanging from the speaker. She carefully reconnected it with her uncle's soldering iron.", 'Esinam took a deep breath and told the farmer they should wait for her uncle. When he returned, he safely disconnected and opened the radio. Esinam noticed a loose speaker wire in the adult demonstration and described it. Her uncle made the repair with his soldering iron while she observed from a safe position.').replace('When her uncle returned and heard the story, he was', 'Her uncle was').replace('after hearing his niece fixed it alone', 'after hearing his niece explain the fault'));
    lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p.replace('Read with your eyes only; keep a steady pace.', 'Read quietly for meaning at a suitable pace, using a reading guide or other helpful support.').replace('after hearing his niece fixed it alone', 'after hearing his niece explain the fault'));
    lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('She was nervous because she had never fixed a radio alone.', 'The pause may suggest concern or thought; the text does not prove one exact feeling.'));
    Object.assign(arena[3], { prompt: 'Who handled the soldering iron in the revised story?', answer: 'Her uncle', explanation: 'The adult carried out the repair while Esinam observed safely.' });
    questionReview = true;
  }
  if (id === 'b6_english_3_11_1') {
    lesson.chunks[0] = page('Adjective phrases and descriptive function', 'An adjective phrase has an adjective as its head, such as <em>very beautiful</em>, <em>extremely colourful</em> or <em>proud of her work</em>. It can describe a noun or follow a linking verb.', 'A prepositional phrase can also describe a noun: <em>the boy in the red shirt</em>. Here <em>in the red shirt</em> has an adjectival function but a different structure. School texts sometimes group these by function; distinguish the job from the head word.');
    lesson.chunks[2] = page('Connecting the phrase to its target', 'Compare <em>a very old tree</em> and <em>The tree is very old</em>. Both use an adjective phrase. In <em>the girl with the guitar</em>, the prepositional phrase identifies which girl.', 'Ask what the expression describes, then inspect its structure. A phrase describing a noun and a phrase telling where an action happens may have similar words but different functions.');
    for (const q of [...lesson.exercises, ...practice, ...arena]) if (/in the red shirt|with the guitar|on the hill|at the gate|near the river/i.test(q.prompt + ' ' + q.answer)) {
      q.prompt = q.prompt.replace(/adjective phrase/gi, 'phrase describing the noun');
      q.explanation = q.explanation.replace(/adjective phrase/gi, 'phrase with an adjectival function');
    }
    lesson.summary_points = ['I can identify an adjective phrase through its adjective head.', 'I can explain how a phrase describes a noun or subject.', 'I know that a prepositional phrase can have an adjectival function.', 'I will distinguish grammatical structure from function.'];
    questionReview = true;
  }
  if (id === 'b6_english_3_12_1') {
    lesson.chunks[0] = page('Adverb phrases and adverbial expressions', 'An adverb phrase has an adverb head, such as <em>very slowly</em> or <em>quite carefully</em>. Other expressions can perform an adverbial job: <em>under the tree</em> gives place and <em>every day</em> gives frequency.', 'Use adverbial to describe the function. Expressions with different structures can add manner, time, place, frequency or reason to a sentence.');
    lesson.chunks[2] = page('Function depends on the connection', '<em>The woman near the river sells fish</em>: the phrase identifies the woman. <em>The woman sells fish near the river</em>: it tells where the selling happens. The same prepositional structure has different functions.', 'An adverbial expression can sometimes move, as in <em>After school, we read</em> and <em>We read after school</em>. Check punctuation and meaning rather than move every expression freely.');
    for (const q of [...lesson.exercises, ...practice, ...arena]) {
      q.prompt = q.prompt.replace(/adverb phrases/gi, 'adverbial expressions').replace(/adverb phrase/gi, 'adverbial expression');
      q.explanation = q.explanation.replace(/adverb phrase/gi, 'adverbial expression').replace(/adjective phrase/gi, 'expression describing a noun');
    }
    lesson.summary_points = ['I can identify an adverb phrase with an adverb head.', 'I can explain an expression’s adverbial function.', 'I can distinguish manner, time, place and frequency in context.', 'I will check what a phrase relates to before moving it.'];
    questionReview = true;
  }
  if (id === 'b6_english_3_3_1') lesson.chunks[3]?.paragraphs.forEach((p, i, paragraphs) => { paragraphs[i] = p.replace('often for two:', 'usable for two or more:').replace('often for more than two:', 'also usable for two or more:'); });
  if (id === 'b6_ghanaian_language_1_9_1') lesson.chunks[1] = page('Tone and intonation need a complete model', 'Listen to the teacher’s fluent Twi question and practise the whole sentence. The question word helps identify the information requested, while lexical tone and sentence intonation work together. Do not impose one English stress pattern or one fixed rise or fall on every question.');
  if (id === 'b6_ghanaian_language_5_7_1') {
    lesson.chunks[0] = page('Count letters separately from syllables', 'Checked written forms include <em>anwummerɛ</em> (9 letters), <em>asubɔnten</em> (9), <em>adesuafoɔ</em> (9), <em>nkyerɛkyerɛ</em> (11) and <em>ayaresabea</em> (10). Each ɛ or ɔ is one letter.', 'Use a fluent spoken model for syllables. A written-letter count does not determine how many syllables or phonemes the word has.');
  }
  if (id === 'b6_ghanaian_language_6_3_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace('Tete no, ahemfo nko ara na wɔfura.', '').replace('once only chiefs wore it;', 'the selected account discusses royal use;'));
    if (!lesson.chunks[0].paragraphs.some((p) => p.includes('Context for the selected passage'))) lesson.chunks[0].paragraphs.push('<p>Context for the selected passage: Bonwire is an important Asante weaving example. Kente also has important Ewe traditions. Historical use and colour meanings vary by community, cloth and setting; the colour examples here belong to this teaching account, not a universal code.</p>');
    lesson.chunks[2] = page('Evidence, inference and summary', 'A factual example from the passage is the place name Bonwire. An inference should explain its clues, while a summary keeps the central account without adding personal preference.', 'A suitable summary is: the selected passage describes strip-woven kente, a Bonwire example, some meanings given in the account and use on special occasions. It is not a complete account of every kente tradition.');
    mc(practice[1], 'Which statement gives appropriate context for the passage?', 'Bonwire is an Asante example, while Ewe communities also have kente traditions', ['Only one town has ever woven kente', 'Every colour has one meaning everywhere', 'Only chiefs wear kente today'], 'A local example does not represent every tradition.');
    mc(practice[7], 'What does a supported inference need?', 'Clues from the text and a reasoned connection', ['An invented historical rule', 'A guess presented as fact', 'Every detail copied'], 'Explain how the evidence supports the idea.');
    mc(practice[8], 'Which is a suitable summary of this passage?', 'It describes a Bonwire kente example, strip weaving, meanings in the account and special-occasion use', ['It proves one colour code applies everywhere', 'It tells every kente community’s history', 'It is mainly the reader’s shopping opinion'], 'Keep the passage’s focus and limits.');
    for (const q of [...practice, ...arena]) if (/colour meaning|Colour meaning|Green in kente|Kɔla kɔkɔɔ|kente kɔkɔɔ/i.test(q.prompt + ' ' + q.explanation)) {
      if (!q.prompt.startsWith('According to the selected passage, ')) q.prompt = 'According to the selected passage, ' + q.prompt;
      q.explanation = 'This is the meaning given in this teaching passage, not a universal rule for every community and cloth.';
    }
    sources.push('https://ghanaculture.gov.gh/woven-identity-kente-fugu-adinkra-and-the-knowledge-held-in-cloth/');
    questionReview = true;
  }
  if (id === 'b6_ghanaian_language_5_6_1') lesson.title = lesson.title.replace('Compound Sentences with', 'Conditional Sentences with');
  return { sources, questionReview };
}
module.exports = { fix };
