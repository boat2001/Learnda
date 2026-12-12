'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { walkDrafts } = require('./import_k12_drafts');
const ROOT = path.resolve(__dirname, '../../content-drafts/k12');
const BANKS = {
  B2: ['mathematics', 'science', 'english', 'arts', 'community', 'history_belief', 'twi'],
  B3: ['mathematics', 'science', 'english', 'arts', 'community', 'history_belief', 'twi'],
  B4: ['mathematics', 'science', 'computing', 'english', 'french', 'arts', 'community', 'history_belief', 'twi'],
  B5: ['mathematics', 'science', 'computing', 'english', 'french', 'arts', 'community', 'history_belief', 'twi'],
};
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const segmenter = new globalThis.Intl.Segmenter('en-GB', { granularity: 'sentence' });

function page(section, heading, text) {
  const lines = [...segmenter.segment(text)].map((entry) => entry.segment.trim());
  const paragraphs = [];
  for (let i = 0; i < lines.length; i += 2) paragraphs.push(`<p>${escape(lines.slice(i, i + 2).join(' '))}</p>`);
  return { editorial_section: section, heading, paragraphs };
}

function storiesFor(classCode) {
  if (!BANKS[classCode]) throw new Error(`No reviewed story bank for ${classCode}.`);
  const entries = BANKS[classCode].flatMap((subject) => Object.entries(require(`./k12_content/${classCode.toLowerCase()}_${subject}_stories`)));
  const stories = Object.fromEntries(entries);
  if (entries.length !== Object.keys(stories).length) throw new Error('Duplicate authored topic keys.');
  return stories;
}

function enrich(draft, classCode, stories, learnerRecap) {
  if (draft.context.class_level_code !== classCode) throw new Error('Class does not match the reviewed bank.');
  const story = stories[draft.topic_id.replace(new RegExp(`^${classCode.toLowerCase()}_`), '')];
  if (!Array.isArray(story) || story.length !== 3 || story.some((part) => !part?.trim())) throw new Error(`Missing authored teaching: ${draft.topic_id}`);
  const lesson = draft.generated.lesson;
  const prefix = `${classCode.toLowerCase()}_story_`;
  lesson.chunks = lesson.chunks.filter((chunk) => !chunk.editorial_section?.startsWith(prefix));
  const { sources, questionReview } = require(`./k12_content/${classCode.toLowerCase()}_editorial_fixes`).fix(draft);
  const [first, ...rest] = lesson.chunks;
  if (!first) throw new Error(`Missing core teaching: ${draft.topic_id}`);
  lesson.chunks = [page(prefix + 'opening', 'Let us begin', story[0]), first,
    page(prefix + 'model', 'Let us work it out together', story[1]), ...rest,
    page(prefix + 'everyday', 'Try it in your day', story[2])];
  lesson.description = story[0];
  lesson.summary_points = lesson.summary_points.map(learnerRecap);
  draft.editorial = { ...(draft.editorial || {}), school_story_version: 1,
    reviewed_class: classCode, learner_voice: 'first_person', fact_check_sources: sources,
    question_review: questionReview };
  return draft;
}

async function refresh(classCode, apply = false, root = ROOT) {
  const stories = storiesFor(classCode);
  const { learnerRecap } = await import(pathToFileURL(path.resolve(__dirname, '../../../frontend/src/utils/learnerRecap.js')).href);
  const selected = walkDrafts(root).map((file) => ({ file, draft: JSON.parse(fs.readFileSync(file, 'utf8')) }))
    .filter(({ draft }) => draft.context.class_level_code === classCode);
  if (selected.length !== Object.keys(stories).length) throw new Error('Authored coverage does not match source topics.');
  // Validate coverage before writing any file.
  for (const row of selected) enrich(row.draft, classCode, stories, learnerRecap);
  if (apply) for (const row of selected) fs.writeFileSync(row.file, JSON.stringify(row.draft, null, 2) + '\n');
  return selected.length;
}
if (require.main === module) {
  const classCode = process.argv.find((arg) => arg.startsWith('--class='))?.split('=')[1]?.toUpperCase();
  refresh(classCode, process.argv.includes('--apply')).then((count) => console.log(`${classCode}: ${count} lessons ${process.argv.includes('--apply') ? 'updated' : 'previewed'}.`))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { enrich, refresh, storiesFor };
