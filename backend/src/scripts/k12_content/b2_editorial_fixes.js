'use strict';

function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  let questionReview = false;
  const sources = [];
  if (id === 'b2_history_2_1_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((html) => html.replace('more than 16 regions', '16 administrative regions'));
    sources.push('https://census2020.statsghana.gov.gh/gssmain/fileUpload/reportthemelist/PRINT_COPY_VERSION_FOUR%2022ND_SEPT_AT_8_30AM.pdf');
  }
  if (id === 'b2_science_5_2_1') {
    lesson.description = 'Learn what causes ringworm, how some infections spread through food or water, and when to ask a trusted adult for help.';
    lesson.chunks[0].paragraphs = ['<p><strong>Ringworm</strong> is caused by a fungus, not a worm. It can cause an itchy, scaly patch on the skin or scalp. Not every patch is ringworm; a health professional can check the cause.</p>', '<p>Ringworm can spread through contact with an affected person or animal, or some shared items. Use your own comb and towel. Treat anyone with a skin problem kindly.</p>'];
    lesson.chunks[1].paragraphs = ['<p>Keep skin clean and dry, and use your own personal items. If a patch appears, tell a trusted adult and seek appropriate health advice. Washing alone does not treat every skin condition. Do not share medicines or try unknown substances.</p>'];
    lesson.chunks[2].paragraphs = ['<p>Contaminated food or water can spread infections such as <strong>cholera</strong> and <strong>typhoid</strong>. <strong>Diarrhoea</strong> means frequent loose stools. It can have different causes, so it is a sign to tell a carer, not a diagnosis to guess.</p>', '<p>Use safe drinking water, clean hands, suitable sanitation and safe food handling. A grown-up handles treatment of drinking water, such as boiling when appropriate, then safe cooling and storage. Clear-looking water is not proof of safety. Tell a carer promptly if you have diarrhoea or feel unwell.</p>'];
    lesson.summary_points = ['Ringworm is caused by a fungus, not a worm.', 'Use your own comb and towel and ask a carer about a skin concern.', 'Some infections can spread through contaminated food or water; diarrhoea can have different causes.', 'Adults handle drinking-water treatment and help children seek care.'];
    lesson.exercises[3].prompt = 'Name one method a grown-up can use to kill germs in drinking water.';
    lesson.exercises[3].explanation = 'Boiling can kill disease-causing germs. An adult handles the hot water, safe cooling and storage; boiling does not remove every kind of contamination.';
    lesson.key_terms = lesson.key_terms.map((term) => term.term === 'water-borne disease' ? { ...term, meaning: 'an infection that can spread through contaminated water' } : term);
    sources.push('https://www.nhs.uk/conditions/ringworm/', 'https://www.who.int/news-room/fact-sheets/detail/Diarrhoeal-disease');
  }
  if (id === 'b2_rme_4_2_1') {
    lesson.chunks[0].paragraphs = ['<p><strong>Personal hygiene</strong> means caring for body cleanliness. Follow a suitable bathing and toothbrushing routine with a carer. Wash hands with soap before eating and after using the toilet. Wear suitable clean clothes. Different people may need different care or support.</p>', '<p>Muslims perform washing called <strong>wudu</strong> before prayer. Other traditions also include cleanliness practices. These religious examples do not mean a child must follow a religion to deserve care.</p>'];
    lesson.chunks[1].paragraphs = ['<p>Check with a trusted carer before going anywhere or accepting a request, even from someone you know. Tell a trusted adult about unwanted touch or any situation that makes you feel unsafe. Keep seeking help if the first person does not help.</p>', '<p>Cross roads with a trusted adult at a suitable place. They check traffic and make sure it is safe; a zebra crossing alone does not stop every vehicle. Keep away from fire, unknown medicines, wires, deep water and open drains.</p>'];
    lesson.chunks[2].paragraphs = ['<p>Trusted carers, teachers and appropriate services can help. A carer can teach contact details for seeking help, but do not share your address or phone number publicly. Adults should check current local emergency-contact guidance.</p>'];
    lesson.summary_points = ['I will follow care routines with support and wash my hands at important times.', 'I will check with my trusted carer before going anywhere, even with someone I know.', 'I will cross roads with a trusted adult who checks the traffic.', 'I will tell a trusted adult if I feel unsafe and keep seeking help if needed.'];
    const theory = draft.generated.practice.questions.find((q) => /two ways to keep your body clean/i.test(q.prompt));
    if (theory) theory.answer = 'For example: wash hands with soap and follow a suitable bathing routine; check with a trusted carer before going anywhere and cross roads with a trusted adult who checks traffic.';
    lesson.exercises[3].prompt = 'Which place can a trusted adult help you use to cross a road?';
    lesson.exercises[3].explanation = 'A suitable crossing can help, but the adult must still check traffic and make sure it is safe.';
    questionReview = true;
  }
  if (id === 'b2_ghanaian_language_3_1_1') {
    lesson.chunks[0].paragraphs = ['<p>Use a comfortable grip and make letters clear enough to read. Do not squeeze or press painfully. Check the open curves in ɛ and ɔ against the teacher’s model, and rest or use suitable support when needed.</p>'];
  }
  if (id === 'b2_ghanaian_language_1_1_1') {
    lesson.summary_points = ['I can explain how a work song can help people keep time together.',
      'I can recognise a play song by its use in a game.',
      'I will listen to the words and meaning before adding safe actions.',
      'I will not use real sharp tools to act out a song.'];
  }
  if (id === 'b2_ghanaian_language_5_4_1') {
    lesson.chunks[2].paragraphs.push('<p>The sentence about an elephant being biggest of all animals is a language example, not a correct claim about all real animals. Some sea animals are larger. A comparison must say which group is being considered.</p>');
    // Avoid duplicating the clarification when rebuilding an edited source.
    lesson.chunks[2].paragraphs = [...new Set(lesson.chunks[2].paragraphs)];
    const arena = draft.generated.arena.find((q) => q.prompt === 'Biggest of all animals?');
    if (arena) arena.prompt = 'Which taught Twi sentence says “biggest of all animals”?';
    questionReview = true;
  }
  return { sources, questionReview };
}

module.exports = { fix };
