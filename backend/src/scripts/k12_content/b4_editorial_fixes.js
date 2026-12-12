'use strict';

function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  const sources = [];
  let questionReview = false;
  if (id === 'b4_english_3_2_1') {
    lesson.summary_points = lesson.summary_points.map((point) => /^my, your, his/i.test(point)
      ? 'I know that the words my, your, his, her, its, our and their show ownership.' : point);
  }
  if (/^b4_computing_(2|3)_1_1$/.test(id)) {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p
      .replace('has five groups:', 'includes these useful groups (the layout can differ between versions):'));
    sources.push('https://support.microsoft.com/en-gb/powerpoint/where-are-the-menus-and-toolbars',
      'https://support.microsoft.com/en-us/word/format-your-word-document');
    if (id === 'b4_computing_2_1_1') {
      const q = draft.generated.arena[4];
      Object.assign(q, { prompt: 'Which Home tab group helps you add a new slide?',
        options: ['Slides', 'Font', 'Paragraph', 'Clipboard'], answer: 'Slides',
        explanation: 'Use New Slide in the Slides group. Ribbon layouts can differ between versions.' });
      questionReview = true;
    }
  }
  if (id === 'b4_science_2_1_5') {
    lesson.chunks[2] = { heading: 'Adult treatment and safe storage', paragraphs: [
      '<p>Boiling kills disease-causing germs. A responsible adult handles boiling water and lets it cool safely. Chlorination uses a suitable water-treatment product with exact instructions. Solar disinfection also needs suitable water, containers and conditions. Children should not handle bleach, heat water or drink water from a classroom filter experiment.</p>',
      '<p>Settling and simple filtering remove some dirt; clearer water may still contain germs. Boiling and disinfecting do not remove harmful chemicals such as mining pollution. A trusted adult follows local water-safety advice and chooses a suitable safe source.</p>',
      '<p>Keep safe drinking water in clean, covered containers. Use a clean tap or suitable clean utensil rather than dipping hands into the water. Ask a carer if you are unsure whether water is safe.</p>',
    ] };
    lesson.summary_points = ['I can explain settling and filtering without calling clear water safe.', 'I know that boiling kills germs but does not remove harmful chemicals.', 'I will leave water treatment to a responsible adult.', 'I will use safe drinking water and keep it protected from contamination.'];
    sources.push('https://www.cdc.gov/global-water-sanitation-hygiene/about/about-household-water-treatment.html');
  }
  if (id === 'b4_science_5_2_1') {
    lesson.chunks[0].paragraphs = ['<p>Measles is caused by a virus and spreads very easily through the air. It can cause fever, cough, red eyes and a rash, and can lead to serious illness. A rash alone does not tell us what illness someone has.</p>',
      '<p>Vaccination is the main way to prevent measles. Carers arrange recommended vaccinations and follow health advice. Food and hygiene do not replace vaccination. Tell a trusted adult when you feel unwell; a health professional decides on care.</p>'];
    lesson.chunks[2].paragraphs = ['<p>Wash hands with soap before handling food and after using the toilet. Adults prepare and cook food safely, use safe water and keep suitable foods at safe temperatures. Covering food helps keep flies away.</p>',
      '<p>Food can look and smell normal and still be unsafe. Reheating does not reliably make badly stored food safe. Do not taste suspicious food to test it; ask a carer about safe storage and disposal.</p>',
      '<p>Diarrhoea and vomiting need adult attention. Tell a carer promptly so they can seek suitable health advice. A carer may use oral rehydration solution (ORS) following proper instructions; it replaces lost water and salts and does not cure every cause of illness.</p>'];
    sources.push('https://www.who.int/en/news-room/fact-sheets/detail/measles', 'https://www.fda.gov/consumers/consumer-updates/are-you-storing-food-safely');
  }
  if (id === 'b4_ghanaian_language_5_7_1') {
    lesson.chunks[0].paragraphs = ['<p>Practise these words with your teacher: <em>ayaresa, atenaeɛ, nnɔbaeɛ, mfɛnsere, asɛmmisa, adwumayɛ</em>. Listen to each word, repeat it, then look carefully at its spelling. Let your teacher model how the spoken word breaks into syllables.</p>', '<p>A spoken syllable is not the same as a written letter. When counting letters, count each written letter; <em>ɛ</em> and <em>ɔ</em> are each one letter. Check the whole word after writing it.</p>'];
  }
  if (id === 'b4_ghanaian_language_2_7_1') {
    lesson.chunks[0].paragraphs = ['<p><strong>Kenkan komm</strong> means silent reading: read quietly to understand the message. You may use a finger or another reading guide if it helps you follow the line. A little lip movement while learning is not a reason to feel ashamed.</p>', '<p>If a word is difficult, look carefully at its letters and use the sounds you have learned. Re-read the sentence to check the meaning. Ask your teacher for help when needed. Understanding comes before speed.</p>'];
    Object.assign(lesson.exercises[0], { prompt: 'Silent reading means reading quietly to understand.', answer: 'True', explanation: 'Understanding is the aim; reading guides can help.' });
    const practice = draft.generated.practice.questions;
    Object.assign(practice[0], { prompt: 'What is the main aim of silent reading?', options: ['Understand the text quietly', 'Shout every word', 'Race without understanding', 'Skip the whole text'], answer: 'Understand the text quietly', explanation: 'Read for meaning at a helpful pace.' });
    Object.assign(practice[1], { prompt: 'A finger or reading guide can help some learners follow a line.', answer: 'True', explanation: 'Use helpful support while building reading confidence.' });
    Object.assign(practice[3], { prompt: 'What can help with a difficult word?', options: ['Look at letters and sounds, then re-read for meaning', 'Guess without looking', 'Always skip it', 'Stop learning'], answer: 'Look at letters and sounds, then re-read for meaning', explanation: 'Check the written word and ask your teacher if you need help.' });
    Object.assign(draft.generated.arena[1], { prompt: 'Silent reading means reading ...', options: ['quietly for understanding', 'loudly to everyone', 'without thinking', 'as fast as possible'], answer: 'quietly for understanding', explanation: 'The aim is meaning.' });
    Object.assign(draft.generated.arena[6], { prompt: 'A learner loses their place while reading. What may help?', options: ['A finger or reading guide', 'Closing the book forever', 'Racing faster', 'Ignoring every word'], answer: 'A finger or reading guide', explanation: 'A guide can help a learner follow the line.' });
    lesson.summary_points = ['I can read quietly to understand a story.', 'I can use a reading guide when it helps.', 'I will check letters and sounds and re-read for meaning.', 'I will ask my teacher when I need help.'];
    questionReview = true;
  }
  if (id === 'b4_ghanaian_language_2_8_1') {
    lesson.chunks[0].paragraphs = ['<p>Notice the punctuation while reading: <strong>, . ? !</strong>. It helps you group ideas, recognise questions and show feeling. Listen to your teacher model <em>Ama, bra ha! Wohunuu Kofi anaa? Ɔkɔɔ dwam.</em></p>', '<p>Pause where the meaning needs it. Questions do not all use the same voice pattern; follow a fluent Twi speaker rather than raising your voice at every question mark.</p>'];
  }
  if (id === 'b4_ghanaian_language_5_6_1') {
    lesson.chunks[0].paragraphs = ['<p><strong>Kasamu ankasa</strong>: <em>Kofi kɔɔ sukuu.</em> <em>Ama kɔɔ dwam.</em> Each example can stand on its own as a complete sentence.</p>', '<p>A simple sentence has one main clause. Learn how the words work together; counting verbs alone does not always tell you the sentence type. Now compare the complete ideas with the joined examples below.</p>'];
  }
  return { sources, questionReview };
}

module.exports = { fix };
