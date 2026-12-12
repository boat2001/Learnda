'use strict';
const page = (heading, ...paragraphs) => ({ heading, paragraphs: paragraphs.map((p) => `<p>${p}</p>`) });
function fix(draft) {
  const id = draft.topic_id;
  const lesson = draft.generated.lesson;
  const practice = draft.generated.practice.questions;
  const arena = draft.generated.arena;
  const sources = [];
  let questionReview = false;
  if (id === 'b5_computing_1_1_1') {
    lesson.chunks[1] = page('Analogue and digital representations', 'Analogue represents a quantity continuously, such as a needle’s position on a dial. Digital uses distinct values, commonly encoded in binary digits. A clock with hands displays time differently from a clock showing number digits.', 'A device can combine analogue and digital parts. Digital does not automatically mean clearer, more reliable or connected to the internet. Compare the actual function and design.');
    const history = lesson.chunks[4];
    if (!history.paragraphs.some((p) => p.includes('Historical groupings overlap'))) history.paragraphs.push('<p>Historical groupings overlap and their dates are approximate. Artificial intelligence uses modern computers rather than being a wholly separate hardware technology.</p>');
  }
  if (id === 'b5_computing_1_3_1') {
    lesson.chunks[1] = page('Sources depend on content and question', 'A first-hand experiment record or an interview about someone’s own experience can be a primary source. A later explanation based on other people’s records can be secondary. The content and question matter, not whether information arrives by radio, phone, paper or the internet.', 'For class data, information you collect is first-hand for you. Someone else using your completed record uses second-hand data. Share only appropriate information through approved channels.');
    lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('A double stores more decimal places than a float.', 'Float and double are floating-point formats. In many systems double provides greater precision, but details depend on the language and system. Not every decimal value is stored exactly.'));
    Object.assign(lesson.exercises[2], { prompt: 'A newspaper report explaining other people’s findings can be a secondary source.', answer: 'True', explanation: 'A medium alone does not determine source type.' });
    practice[2].prompt = 'A radio report summarises other people’s flood records. In that use it is a:';
    practice[5].prompt = 'Which of these numeric data types is suitable for a value such as 36.8?';
    practice[5].explanation = 'Floating-point formats can represent fractional numeric values, sometimes approximately.';
    Object.assign(arena[1], { prompt: 'A diary describing its writer’s own experiences can be a primary source about those experiences.', answer: 'True', explanation: 'First-hand content matters.' });
    questionReview = true;
  }
  if (id === 'b5_computing_1_4_1') {
    lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace('Every digital system has three building blocks:', 'These are three useful parts of a connected digital system. Some digital devices work without a network:'));
    arena[5].prompt = 'In a connected digital system, what carries data between devices?';
    arena[5].explanation = 'A network connects devices; not every digital task needs a network.';
    questionReview = true;
  }
  if (id === 'b5_computing_6_6_1') {
    lesson.chunks[1] = page('Extensions and older plug-ins', 'An extension adds browser features, such as a dictionary tool. Firefox groups extensions under add-ons. A responsible adult checks the source, purpose and permissions before installing one, even from an official store.', 'Older browsers used separate plug-ins for some content. Modern browsers commonly provide built-in PDF and media support. Legacy plug-ins are no longer a general installation requirement. Menus and features vary by version.');
    Object.assign(arena[3], { prompt: 'A browser’s built-in PDF viewer can display:', options: ['PDF documents', 'Printed paper only', 'A router signal', 'A physical keyboard'], answer: 'PDF documents', explanation: 'Modern browsers commonly have built-in PDF support.' });
    practice[4].explanation = 'Use an official source only after an adult checks permissions and suitability; a listing alone does not guarantee safety.';
    sources.push('https://support.mozilla.org/en-US/kb/npapi-plugins', 'https://support.mozilla.org/en-US/kb/choose-your-preferred-pdf-viewer-firefox');
    questionReview = true;
  }
  if (id === 'b5_computing_6_7_1') {
    lesson.chunks[2] = page('Suitable accounts and adult support', 'Practise with a fictional address and an unsent message. A parent or teacher arranges an account appropriate to the learner, provider and school. Age requirements, supervision and setup procedures differ. Do not invent an age or enter private details to bypass them.', 'For an authorised account, follow actual provider instructions with adult guidance. Use a unique, suitably strong password and appropriate recovery arrangements. Never copy a password printed in a lesson as a real secret.');
    practice[5].explanation = 'In an authorised setup, follow the provider’s actual sequence with a responsible adult. Do not register independently or invent an age.';
    sources.push('https://support.google.com/accounts/answer/1350409');
    questionReview = true;
  }
  if (id === 'b5_mathematics_3_4_2') lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('(the arms point down-right instead of up-right)', '(the top and bottom positions reverse while the arms still extend to the right)'));
  if (id === 'b5_mathematics_3_3_2') lesson.chunks = lesson.chunks.map((c) => ({ ...c, paragraphs: c.paragraphs.map((p) => p.replace('A hollow cube 10 cm × 10 cm × 10 cm', 'A container with inside dimensions 10 cm × 10 cm × 10 cm').replace('A carton 10 cm × 6 cm × 5 cm', 'A carton with inside dimensions 10 cm × 6 cm × 5 cm').replace('A fish tank is 40 cm × 25 cm × 30 cm', 'A fish tank has inside dimensions 40 cm × 25 cm × 30 cm')) }));
  if (id === 'b5_mathematics_4_2_1') {
    lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p.replace('A spinner works the same way:', 'For equally sized, equally likely spinner sections:'));
    lesson.chunks[2].paragraphs = lesson.chunks[2].paragraphs.map((p) => p.replace('With more tosses (100, 200…), the results usually get closer to half and half.', 'For a fair coin, the proportion often settles nearer one half over many tosses. This does not guarantee each batch or predict the next toss.'));
  }
  if (id === 'b5_owop_5_1_2') lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p.replace('The extra quarter day adds up to one extra day every four years – a <strong>leap year</strong> of 366 days, when February has 29 days.', 'Calendar adjustments include <strong>leap years</strong> of 366 days with 29 days in February. Gregorian years divisible by 4 are leap years except century years not divisible by 400. The year length of 365¼ days is approximate.'));
  if (id === 'b5_owop_4_2_2') lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p.replace('citizens aged 18+ vote and can contest elections.', 'eligible adult citizens can vote under the relevant rules; eligibility to stand for a particular office has separate requirements.'));
  if (id === 'b5_french_4_4') lesson.chunks = lesson.chunks.map((c) => ({ ...c, paragraphs: c.paragraphs.map((p) => p.replace('(it snows – only in cold countries!)', '(it is snowing)')) }));
  if (id === 'b5_science_2_1_2') lesson.chunks[0].paragraphs = lesson.chunks[0].paragraphs.map((p) => p.replace('all our food depends on the sun', 'most familiar food chains depend on sunlight'));
  if (id === 'b5_science_1_1_2') lesson.chunks[1].paragraphs = lesson.chunks[1].paragraphs.map((p) => p.replace('A seed in a packet looks lifeless but is', 'A viable seed in a packet may look lifeless but is'));
  if (id === 'b5_science_1_2_3') lesson.chunks[2] = page('Different liquids and suitable separation', 'Oil and water form layers because they do not mix fully. A teacher can use a suitable separating funnel to demonstrate separating the layers. Distillation uses evaporation and condensation to separate suitable mixtures according to their boiling behaviour.', 'Alcohol and water are an example discussed in relation to distillation, not a learner heating activity. Alcohol is flammable. Use diagrams and teacher-approved demonstrations only; do not heat, taste or drink classroom mixtures.');
  if (id === 'b5_science_2_1_3') lesson.chunks[0] = page('Observing evaporation and condensation safely', 'Compare equal amounts of water in suitable shallow containers under teacher guidance, noting the conditions and water levels. Liquid water can evaporate without boiling. Keep the comparison fair and do not drink the samples.', 'For condensation, use a teacher-approved cold container: dry its outside, then observe droplets forming as water vapour from surrounding air cools. Keep spills away from electricity. Do not hold objects over a kettle or hot steam; steam and hot water can burn.');
  if (id === 'b5_rme_5_1_1') {
    const first = lesson.chunks[0];
    if (!first.paragraphs.some((p) => p.includes('Train up a child'))) first.paragraphs.push('<p>The selected biblical example is Proverbs 22:6: “Train up a child in the way he should go.” It is studied here as a religious teaching about guidance, not a guarantee of a child’s future behaviour or permission for harmful treatment.</p>');
  }
  return { sources, questionReview };
}
module.exports = { fix };
