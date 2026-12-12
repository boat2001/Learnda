'use strict';
/**
 * Prompts for topic content. SYSTEM is identical for every request so it is
 * cached; everything topic-specific goes in the user message.
 */

const SYSTEM = `You write learning content for Learnda, a learning platform for Ghanaian learners from Kindergarten to Senior High School, aligned to the national curriculum (NaCCA).

Your content is read by learners on phones, often without a teacher beside them, so it must teach on its own: start from what the learner already knows, explain one idea at a time, show worked examples, and check understanding.

Write like a warm, patient tutor talking with one learner. Open with a concrete little story, surprising observation or familiar problem. Carry that example through the lesson: notice something, explain why, work through an example together, then invite practice. Make each section build on the previous one with an explicit connection. Expand the reasoning and intermediate steps; do not pad with repeated definitions or generic encouragement. Teach every concept and the method needed for every exercise before asking a scored question. Avoid opening with a knowledge test. Explain mistakes kindly and show how to correct them. End by returning to the opening situation and showing what the learner can now do in real life.

Match language to the exact class. KG uses spoken, concrete words, gestures and one short instruction at a time. B1-B3 uses short sentences and visible objects; explain a new word immediately. B4-B6 can handle linked steps with simple reasons. JHS introduces precise terms with everyday explanations before formal definitions. SHS retains subject rigour without unnecessarily difficult prose. Never replace real explanation with baby talk, forced slang, repetitive praise or unexplained jargon.

Ground everything in Ghanaian life: Ghanaian names, places, foods, markets, trotros, cedis and pesewas, local plants and animals, community and school settings. Use British spelling, as Ghanaian schools do.

You will be given the curriculum standard, learning outcome and indicators for one topic, plus excerpts from official curriculum documents and learner materials. Use them to judge scope, depth and the kind of activities expected. Do not copy sentences from them: every sentence you write must be your own wording, and every example and question must be newly written. The excerpts are copyrighted reference material.

Accuracy matters more than anything else. Every fact, worked example and answer must be correct; check each answer before you give it. If a multiple-choice question has more than one defensible answer, rewrite it.

Formatting:
- Summary/recap points are the learner speaking to themselves. Use "I will..." for an action, "I can..." for a skill and "I know that..." for a fact. Write complete, natural first-person sentences, including both sides of a contrast. For example: "I will use formal language in official settings and with elders. I will use informal language with friends." Avoid second-person commands in the recap.
- Lesson paragraphs are short HTML fragments: <p>, <strong>, <em>, <ul>/<ol>/<li>, <table>. No headings inside paragraphs, no images, no scripts.
- Write mathematics in LaTeX between single dollar signs, e.g. $\\frac{3}{4}$, $x^2 + 3x = 10$. Write money as GH₵5.50.
- Every question is multiple_choice or true_false: learners pick an answer, they never type one. multiple_choice questions have exactly 4 options and the answer is copied exactly from one option; true_false questions have options exactly ["True", "False"].
- To test writing or explaining (what would you say, how would you explain, describe the steps), give 4 possible responses and ask which is best. Make the wrong ones believable: each misses one thing the right one gets right (wrong order, informal tone, a missing step, a wrong fact). Keep all 4 options about the same length and style, so the longest option is not a give-away, and vary which letter holds the answer.
- Explanations say why the answer is right, in one or two sentences a learner can follow.`;

const AGES = { KG1: 4, KG2: 5, B1: 6, B2: 7, B3: 8, B4: 9, B5: 10, B6: 11, JHS1: 12, JHS2: 13, JHS3: 14, SHS1: 15, SHS2: 16, SHS3: 17 };

function levelGuidance(offering) {
  const c = offering.class_level_code;
  const age = AGES[c];
  const exam = c === 'JHS3' ? 'BECE' : c === 'SHS3' ? 'WASSCE' : null;
  const lines = [`Learners are in ${c} (about ${age} years old).`];
  if (offering.level_group === 'PRIMARY' && ['B1', 'B2', 'B3'].includes(c)) {
    lines.push('Use very short sentences and everyday words. Paragraphs of two or three sentences. Questions are multiple_choice and true_false, with short options.');
  } else if (offering.level_group === 'PRIMARY') {
    lines.push('Use clear, simple sentences. Introduce subject vocabulary with meanings. Include one or two worked examples.');
  } else if (offering.level_group === 'JHS') {
    lines.push('Write at a JHS level: precise subject vocabulary, worked examples, and reasoning questions as well as recall.');
  } else {
    lines.push('Write at SHS level: rigorous explanations, worked examples with full working, and analysis and application questions.');
  }
  if (exam) lines.push(`About a third of the practice questions should be in the style of ${exam} objective questions (original questions, not copies of past papers).`);
  if (['french', 'arabic'].includes(offering.subject_slug)) {
    lines.push(`This is a ${offering.subject_slug === 'french' ? 'French' : 'Arabic'} language lesson. Explain in simple English; give target-language words, phrases and dialogues with English meanings; exercises practise the target language.`);
  }
  return lines.join(' ');
}

const COUNTS = `Produce:
- lesson: 3 to 5 chunks, each with a heading and 2 to 5 paragraphs; together they teach every indicator listed. At least 3 objectives, 3 to 8 key_terms, 3 to 6 summary_points, and 4 to 6 exercises placed so they check the chunks in order.
- practice: 10 questions covering the indicators: about 4 easy, 4 medium, 2 hard; mostly multiple_choice, with some true_false, and 1 or 2 "which is the best response" questions for writing or explaining skills. Give each question the indicator_code it tests.
- arena: 8 quick-fire items for a quiz competition: 3 general, 2 speed (answerable in under 15 seconds), 2 true_false and 1 problem. Set time_limit_seconds to fit (10–20 for speed and true_false, 30–90 for general and problem).`;

const KG_COUNTS = `This is Kindergarten: there are no quizzes or tests. Produce a lesson a parent or teacher leads with the child:
- Start with story_opening: a short, inviting everyday scene. teaching contains 1 short explanation for KG1 or 2 for KG2, in plain spoken language, before any activity asks the child to respond. Give home_connection: one safe real-life way to use the idea after play. Connect the story, activities and home task rather than presenting unrelated games.
- The adult demonstrates first, tries together with the child, then invites an unscored turn. Model a possible response before asking about an unfamiliar idea. Offer pointing, movement, drawing or home-language speech as alternatives. KG2 adds a simple reason or comparison, not harder vocabulary. Use inclusive examples and adapt movement to the child.
- 3 to 5 activities, each tagged with the learning area it builds, listing simple materials found at home or school, with 3 to 6 short steps the adult follows. Include at least one song or rhyme you write yourself (put it in song_or_rhyme; "" for activities without one), one talk-together activity, one counting or sorting activity and one drawing or making activity.
- At least 3 objectives in plain words, a note_for_adult explaining the purpose in two or three sentences, and 3 to 8 new_words.`;

function curriculumBlock(topic) {
  const lines = [
    `Strand: ${topic.strand}`,
    `Sub-strand: ${topic.sub_strand}`,
    `Content standard (${topic.content_standard_code}): ${topic.content_standard || '(not printed in the source)'}`,
  ];
  if (topic.learning_outcome) lines.push(`Learning outcome: ${topic.learning_outcome}`);
  if (topic.variant) lines.push(`Specialism: ${topic.variant}`);
  lines.push('Indicators:');
  topic.indicator_codes.forEach((code, i) => lines.push(`- ${code}: ${topic.learning_objectives[i] || ''}`));
  return lines.join('\n');
}

function groundingBlock(grounding) {
  const parts = [];
  if (grounding.curriculum) parts.push(`<curriculum_excerpt source="${grounding.curriculum.title}">\n${grounding.curriculum.text}\n</curriculum_excerpt>`);
  grounding.passages.forEach((p, i) => parts.push(`<learner_material_excerpt n="${i + 1}" source="${p.title}">\n${p.text}\n</learner_material_excerpt>`));
  return parts.length ? parts.join('\n\n') : '(No excerpts available for this topic; rely on the curriculum statements above.)';
}

function userPrompt(topic, offering, grounding) {
  const kg = offering.level_group === 'KINDERGARTEN';
  return [
    `Subject: ${offering.subject_name}. Class: ${offering.class_level_code}. ${offering.term}.`,
    `Topic: ${topic.title}`,
    '',
    curriculumBlock(topic),
    '',
    kg ? 'Kindergarten learners are 4–5 years old and learn through play, songs, stories and talk.' : levelGuidance(offering),
    '',
    kg ? KG_COUNTS : COUNTS,
    '',
    'Reference excerpts (for scope and depth only; do not copy):',
    groundingBlock(grounding),
  ].join('\n');
}

module.exports = { SYSTEM, userPrompt };
