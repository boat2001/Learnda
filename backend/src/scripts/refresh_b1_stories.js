'use strict';

// Rebuild authored B1 expansions without an API or database connection.
const fs = require('fs');
const path = require('path');
const { fix } = require('./k12_content/b1_editorial_fixes');
const stories = Object.assign({},
  require('./k12_content/b1_mathematics_stories'), require('./k12_content/b1_english_stories'),
  require('./k12_content/b1_science_stories'), require('./k12_content/b1_community_stories'),
  require('./k12_content/b1_arts_stories'), require('./k12_content/b1_twi_stories'),
  require('./k12_content/b1_history_belief_stories'));
const ROOT = path.resolve(__dirname, '../../content-drafts/k12/PRIMARY');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const segmenter = new globalThis.Intl.Segmenter('en-GB', { granularity: 'sentence' });
function page(id, heading, text) {
  const sentences = [...segmenter.segment(text)].map((part) => part.segment.trim());
  const paragraphs = [];
  // Small connected pairs work with the player's tap-to-reveal reading parts.
  for (let i = 0; i < sentences.length; i += 2) paragraphs.push(`<p>${escape(sentences.slice(i, i + 2).join(' '))}</p>`);
  return { editorial_section: id, heading, paragraphs };
}

function enrich(draft) {
  if (draft.context.class_level_code !== 'B1') throw new Error('This editorial pass is only for B1.');
  const story = stories[draft.topic_id.replace(/^b1_/, '')];
  if (!story) throw new Error(`Missing authored teaching for ${draft.topic_id}`);
  const lesson = draft.generated.lesson;
  // Remove only our added sections so a second run never duplicates them.
  lesson.chunks = lesson.chunks.filter((chunk) => !chunk.editorial_section?.startsWith('b1_story_'));
  const references = fix(draft);
  const [first, ...rest] = lesson.chunks;
  if (!first) throw new Error(`Missing core teaching for ${draft.topic_id}`);
  lesson.chunks = [page('b1_story_opening', 'Let us begin', story[0]), first,
    page('b1_story_model', 'Let us work it out together', story[1]), ...rest,
    page('b1_story_everyday', 'Try it in your day', story[2])];
  lesson.description = story[0];
  draft.editorial = { ...(draft.editorial || {}), b1_story_version: 1,
    reviewed_class: 'B1', fact_check_sources: references };
  return draft;
}

function refresh(root = ROOT, apply = false) {
  let count = 0;
  for (const file of walk(root).filter((name) => name.endsWith('.json'))) {
    const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (draft.context.class_level_code !== 'B1') continue;
    enrich(draft);
    if (apply) fs.writeFileSync(file, JSON.stringify(draft, null, 2) + '\n');
    count += 1;
  }
  if (count !== Object.keys(stories).length) throw new Error(`Coverage mismatch: ${count} drafts and ${Object.keys(stories).length} authored entries.`);
  return count;
}
if (require.main === module) console.log(`${refresh(ROOT, process.argv.includes('--apply'))} B1 lessons ${process.argv.includes('--apply') ? 'updated' : 'previewed'}.`);
module.exports = { enrich, refresh, stories };
