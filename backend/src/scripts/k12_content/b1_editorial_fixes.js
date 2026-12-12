'use strict';

// Specific corrections found during the B1 review. Keep these explicit rather
// than rewriting facts or answers with broad search-and-replace rules.
const REFERENCES = {
  skin: ['https://www.nhs.uk/conditions/ringworm/', 'https://www.nhs.uk/conditions/scabies/'],
  food: ['https://www.who.int/docs/default-source/food-safety/five-keys-to-safer-food-poster/5keys-en.pdf'],
  hands: ['https://www.cdc.gov/clean-hands/faq/'],
  coins: ['https://www.bog.gov.gh/wp-content/uploads/2026/07/Notice-No.23-BOG-SEC-GOV-2026-REJECTION-OF-GHANA-CEDI-COINS.pdf'],
  history: ['https://whc.unesco.org/en/list/34'],
};

function fix(draft) {
  const lesson = draft.generated.lesson;
  const id = draft.topic_id;
  let references = [];
  if (id === 'b1_science_5_2_1') {
    lesson.chunks = [
      { heading: 'Skin problems need care', paragraphs: [
        '<p>Your skin covers and protects your body. Sometimes it may itch, hurt or develop a patch. These changes can have different causes. A health professional helps find the cause. We do not diagnose ourselves or a friend from one sign.</p>',
        '<p><strong>Ringworm</strong> is a skin infection caused by a fungus. It can cause an itchy, scaly patch. <strong>Scabies</strong> is caused by tiny mites and can cause a very itchy rash. Anyone can get scabies; it does not mean someone is dirty.</p>',
      ] },
      { heading: 'How we can help', paragraphs: [
        '<p>Use your own towel and comb. Some skin infections can spread through close contact or shared items. The way they spread depends on the cause. A rash is not always infectious, so do not guess or tease anyone.</p>',
        '<p>Washing is part of daily care, but it does not prevent or treat every skin condition. Use only treatment a carer has checked with an appropriate health professional.</p>',
      ] },
      { heading: 'Tell a trusted grown-up', paragraphs: [
        '<p>Tell a trusted grown-up about a new, painful or itchy patch, spots or swelling. They can help you get advice. Do not share medicines or put unknown substances on your skin.</p>',
        '<p>Be kind to someone with a skin problem. They need care and friendship, not blame.</p>',
      ] },
    ];
    lesson.summary_points = ['Ringworm is caused by a fungus; scabies is caused by tiny mites.', 'An itch or rash can have different causes; a health professional can check it.', 'Use your own towel and comb.', 'Tell a trusted grown-up about a skin concern and treat others kindly.'];
    const question = draft.generated.practice.questions.find((q) => /not bathing/i.test(q.prompt));
    if (question) Object.assign(question, { prompt: 'Anyone can get scabies, even if they wash regularly.', answer: 'True', explanation: 'Scabies is caused by mites. It is not caused by being dirty.' });
    lesson.exercises[0].prompt = 'Which condition taught here can cause an itchy, scaly patch?';
    lesson.exercises[0].explanation = 'Ringworm is caused by a fungus and can cause an itchy, scaly patch. A patch alone cannot tell us the diagnosis.';
    lesson.exercises[1].prompt = 'Sharing combs can spread some skin infections.';
    lesson.exercises[1].explanation = 'Some infections can pass through shared items, so use your own comb.';
    lesson.exercises[2].explanation = 'Scabies is caused by tiny mites, not by dirt.';
    const arena = draft.generated.arena.find((q) => /bathing causes ringworm/i.test(q.prompt));
    if (arena) arena.explanation = 'Ringworm is caused by a fungus. Washing alone does not prevent or treat every skin infection.';
    references = REFERENCES.skin;
  }
  if (id === 'b1_science_5_3_2') {
    lesson.chunks = [
      { heading: 'Why food needs safe storage', paragraphs: ['<p>Some foods spoil quickly. A grown-up chooses a suitable way to store them so they stay safe for the right amount of time. <strong>Preserving</strong> means slowing spoilage. It does not mean food will stay safe forever.</p>'] },
      { heading: 'Different ways to preserve food', paragraphs: ['<p>Adults may use suitable cooling, drying, salting or smoking methods for particular foods. Koobi is fish preserved with salt. Smoking is another way used for fish. Pepper and okra can be dried. A fridge or freezer keeps suitable food cold.</p>', '<p>These methods need care. Cooking or frying by itself does not mean food can be left out safely for a long time. A grown-up puts food that needs cooling in a working fridge promptly.</p>', '<p>Keep hands, tools and storage containers clean. Do not taste food to find out if it has spoiled. Tell a grown-up if you are unsure.</p>'] },
      { heading: 'Changing food into another form', paragraphs: ['<p><strong>Processing</strong> changes food into another form. Maize can be ground into flour. Groundnuts can become paste, and palm fruits can be processed to obtain palm oil. Cassava can be processed into gari; dried cassava flour is used to make kokonte.</p>', '<p>Processing and preserving are related ideas, but not every change makes food last longer. Adults handle heat, knives and the safe preparation of foods such as cassava.</p>'] },
    ];
    lesson.summary_points = ['Preserving slows spoilage but does not keep food safe forever.', 'Different foods need suitable methods and storage.', 'Cooking or frying alone does not make food safe to leave out for a long time.', 'Adults handle food storage, heat and sharp tools.'];
    const foodQuestion = draft.generated.arena.find((q) => /fisherman caught many fish/i.test(q.prompt));
    if (foodQuestion) Object.assign(foodQuestion, { prompt: 'Which method could a trained adult use as part of safely preserving fish?', explanation: 'Suitable smoking or salting methods can slow spoilage. Safe preparation and storage still matter; there is no fixed guarantee of how long the fish will keep.' });
    references = REFERENCES.food;
  }
  if (id === 'b1_mathematics_1_4_1') {
    lesson.chunks[0].paragraphs = ['<p>Ghana uses <strong>pesewas</strong> and <strong>cedis</strong>. Coins include 1, 5, 10, 20 and 50 pesewas, and 1 and 2 cedis. Read the value on a coin rather than guessing by its size.</p>'];
    lesson.chunks[1].paragraphs = ['<p>In order of value: 1 pesewa, 5 pesewas, 10 pesewas, 20 pesewas, 50 pesewas, 1 cedi, 2 cedis.</p><p>A coin’s physical size does not tell us its value. Use paper coin drawings for safe practice.</p>'];
    lesson.summary_points[0] = 'Ghanaian coins include 1p, 5p, 10p, 20p, 50p, 1 cedi and 2 cedis.';
    lesson.exercises[0].prompt = 'Which of these coins has the greatest value?';
    const coinsQuestion = draft.generated.practice.questions.find((q) => /six Ghanaian coins/i.test(q.prompt));
    if (coinsQuestion) Object.assign(coinsQuestion, { prompt: 'Name the seven Ghanaian coin values taught here, from smallest to largest.', answer: '1 pesewa, 5 pesewas, 10 pesewas, 20 pesewas, 50 pesewas, 1 cedi, 2 cedis.', explanation: 'Read the values in increasing order; the 2-cedi coin comes after the 1-cedi coin.' });
    references = REFERENCES.coins;
  }
  if (id === 'b1_mathematics_1_2_1') {
    lesson.summary_points = lesson.summary_points.map((line) => /tells us to add|tells us to subtract/.test(line)
      ? 'Read what happens in the whole story before choosing to add or subtract.' : line);
  }
  if (id === 'b1_history_3_1_1') {
    lesson.chunks[2].paragraphs = ['<p>European traders came for goods such as gold. Forts and castles were used in trade. Many later became places where people were held during the trade in enslaved people. People were taken from their homes and forced to work. This was wrong and caused great harm.</p><p>These buildings help us learn about that history and remember the people affected. A trusted adult can help with questions or upsetting feelings.</p>'];
    references = REFERENCES.history;
  }
  if (id === 'b1_rme_4_1_1') {
    lesson.chunks[0].paragraphs = ['<p>Families can include parents, children, grandparents and other carers or relatives. Parents and their children are often called a <strong>nuclear family</strong>. An <strong>extended family</strong> includes other relatives, such as grandparents, aunts, uncles and cousins.</p>', '<p>Some children live with one parent or another trusted carer. Families have different forms, and every child deserves care and belonging.</p>'];
    lesson.chunks[1].paragraphs = ['<p>Adults share responsibilities such as earning, cooking, providing care and keeping children safe. These jobs are not fixed by gender. Children can learn and help with safe, small tasks. Older relatives may share stories, support and advice.</p>'];
  }
  if (id === 'b1_ghanaian_language_1_4_1' || id === 'b1_ghanaian_language_1_5_1') {
    // The scene is pretend; no hot food or jumping while holding props.
    lesson.chunks.forEach((chunk) => {
      chunk.paragraphs = chunk.paragraphs.map((html) => html.replace(/Ananse jumps and shouts/g, 'Ananse pretends to be surprised and says').replace(/hold your head and jump/g, 'use a safe pretend expression without touching or jumping'));
    });
  }
  if (id === 'b1_ghanaian_language_2_4_1') {
    lesson.chunks[2].paragraphs = ['<p>Listen to your teacher’s spoken model and clap once for each syllable, or spoken beat. For example, <strong>papa</strong> has pa-pa, 2 beats; <strong>sika</strong> has si-ka, 2 beats. A syllable is different from a single sound. Do not count each written letter as a separate beat.</p>'];
    const beatsQuestion = draft.generated.practice.questions.find((q) => /syllables.*nhoma/i.test(q.prompt));
    if (beatsQuestion) Object.assign(beatsQuestion, { prompt: 'How many syllables are shown in pa-pa?', answer: '2', explanation: 'Pa-pa has two spoken beats: pa and pa.' });
  }
  if (id === 'b1_ghanaian_language_2_8_1') {
    lesson.chunks[1].paragraphs = ['<p>Listen to a fluent speaker model the taught words. Echo each word slowly and clearly, paying attention to sounds shown by ɛ, ɔ and letter pairs such as ky. Twi sounds do not always match English sounds exactly, so use the spoken model rather than an English spelling guess.</p>'];
  }
  if (id === 'b1_ghanaian_language_2_7_1') {
    lesson.chunks[1].paragraphs = ['<p>Follow a familiar sentence at your own pace. Use a finger or reading guide if helpful. You may whisper or ask for support while you learn. Understanding matters more than keeping completely silent.</p>'];
  }
  if (id === 'b1_science_5_1_1') references = REFERENCES.hands;
  return references;
}

module.exports = { fix, REFERENCES };
