'use strict';

// Reproducible editorial update. No API calls and no database writes.
const fs = require('fs');
const path = require('path');
const stories = require('./k12_content/kg_story_starters');
const ROOT = path.resolve(__dirname, '../../content-drafts/k12/KINDERGARTEN');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

function refresh(root = ROOT, apply = false) {
  let count = 0;
  for (const file of walk(root).filter((name) => name.endsWith('.json'))) {
    const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
    const story = stories[draft.topic_id.replace(/^kg[12]_/, '')];
    if (!story) throw new Error(`Missing authored story for ${draft.topic_id}`);
    const lesson = draft.generated.lesson;
    const older = draft.context.class_level_code === 'KG2';
    lesson.story_opening = story[0];
    lesson.teaching = older ? [story[1], story[2]] : [story[1]];
    lesson.home_connection = story[3];
    lesson.description = story[0];
    lesson.note_for_adult = 'Read the story aloud, then explain and show the idea before inviting your child to try. Pause for their words, gestures or home language. Model an answer if they are unsure; this is play, not a test. Choose movements and materials your child can use comfortably. ' +
      (older ? 'Help your child describe what happens and give a simple reason. ' : 'Use one short instruction at a time. Point, show and repeat together. ') +
      'You can spread the activities over several short sessions. Use large, safe objects with close adult supervision.';
    draft.editorial = { ...(draft.editorial || {}), kg_story_version: 1, reviewed_class: draft.context.class_level_code };
    if (apply) fs.writeFileSync(file, JSON.stringify(draft, null, 2) + '\n');
    count += 1;
  }
  return count;
}

if (require.main === module) console.log(`${refresh(ROOT, process.argv.includes('--apply'))} KG lessons ${process.argv.includes('--apply') ? 'updated' : 'previewed'}.`);
module.exports = { refresh };
