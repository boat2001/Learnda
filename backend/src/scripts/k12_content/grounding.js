'use strict';
/**
 * Grounding for one topic of curriculum/topic-map.json:
 *   - the curriculum pages that hold the topic's standard, indicators and
 *     exemplars (pdftotext over the topic's source_pages), and
 *   - the passages from the subject's downloaded learner materials and
 *     teacher manuals that best match the topic (term-overlap ranking).
 *
 * These are private reference copies (see src/data/k12Sources.js). They are
 * given to the model as background only; generated wording must be original,
 * which checkCopying() enforces afterwards.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SOURCES_ROOT = path.resolve(__dirname, '../../../k12-sources');
const MANIFEST = path.join(SOURCES_ROOT, 'manifest.json');

const STOPWORDS = new Set(('a an the and or of to in on for with by at from as is are be this that these those it its their '
  + 'learners learner students student demonstrate understanding knowledge use using apply explain describe identify '
  + 'discuss show able ability skills skill various different including e g etc into how what why which about through').split(' '));

let manifestCache = null;
function manifest() {
  if (!manifestCache) manifestCache = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  return manifestCache;
}

function terms(text) {
  return String(text || '').toLowerCase().match(/[a-zà-ÿ]{3,}/g)?.filter((t) => !STOPWORDS.has(t)) || [];
}

// Curriculum pages for the topic, from the PDF the topic cites.
function curriculumPages(topic, maxChars) {
  const item = manifest().items.find((entry) => entry.source_url === topic.source_document_url && entry.local_path);
  if (!item || !topic.source_pages?.length) return null;
  const pdf = path.join(SOURCES_ROOT, item.local_path);
  const first = Math.min(...topic.source_pages);
  const last = Math.min(Math.max(...topic.source_pages), first + 4); // at most five pages
  try {
    const text = execFileSync('pdftotext', ['-enc', 'UTF-8', '-f', String(first), '-l', String(last), pdf, '-'],
      { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
    return { title: `${item.title} (pages ${first}–${last})`, url: item.source_url, text: text.replace(/\n{3,}/g, '\n\n').slice(0, maxChars) };
  } catch {
    return null;
  }
}

// Passage index per (level, subject, class): learner materials and teacher
// manuals, split into ~1,200-character passages.
const indexCache = new Map();
function passageIndex(levelGroup, subjectSlug, classCode) {
  const key = `${levelGroup}:${subjectSlug}:${classCode}`;
  if (indexCache.has(key)) return indexCache.get(key);
  const docs = manifest().items.filter((item) => item.text_path && !item.same_content_as && !item.duplicate_of
    && item.level_group === levelGroup && item.subject_slug === subjectSlug
    && ['learner_material', 'teacher_manual'].includes(item.doc_type)
    && (!item.class_levels?.length || item.class_levels.includes(classCode)));
  const passages = [];
  for (const doc of docs) {
    const text = fs.readFileSync(path.join(SOURCES_ROOT, doc.text_path), 'utf8');
    const paragraphs = text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length > 40);
    let buffer = '';
    for (const paragraph of paragraphs) {
      buffer = buffer ? `${buffer}\n${paragraph}` : paragraph;
      if (buffer.length >= 1200) {
        passages.push({ doc, text: buffer });
        buffer = '';
      }
    }
    if (buffer) passages.push({ doc, text: buffer });
  }
  // Document frequency for an idf weight.
  const df = new Map();
  for (const passage of passages) {
    passage.terms = new Set(terms(passage.text));
    for (const term of passage.terms) df.set(term, (df.get(term) || 0) + 1);
  }
  const index = { passages, df, n: passages.length };
  indexCache.set(key, index);
  return index;
}

function topPassages(topic, offering, count, maxChars) {
  const index = passageIndex(offering.level_group, offering.subject_slug, offering.class_level_code);
  if (!index.n) return [];
  const query = new Set(terms([topic.title, topic.content_standard, topic.learning_outcome, ...(topic.learning_objectives || [])].join(' ')));
  const scored = index.passages.map((passage) => {
    let score = 0;
    for (const term of query) if (passage.terms.has(term)) score += Math.log(1 + index.n / (index.df.get(term) || 1));
    // Teacher versions carry answers and worked solutions.
    if (passage.doc.version === 'teacher') score *= 1.1;
    return { passage, score };
  }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  const chosen = [];
  let used = 0;
  for (const { passage } of scored) {
    if (chosen.length >= count || used + passage.text.length > maxChars) break;
    chosen.push({ title: passage.doc.title, url: passage.doc.source_url, text: passage.text });
    used += passage.text.length;
  }
  return chosen;
}

function groundTopic(topic, offering, { curriculumChars = 9000, passageCount = 4, passageChars = 6000 } = {}) {
  return {
    curriculum: curriculumPages(topic, curriculumChars),
    passages: topPassages(topic, offering, passageCount, passageChars),
  };
}

// Flags any run of 12+ consecutive words shared with the grounding text.
function checkCopying(generatedText, grounding, runLength = 12) {
  const words = (text) => String(text || '').toLowerCase().replace(/<[^>]+>/g, ' ').match(/[a-zà-ÿ0-9']+/g) || [];
  const sourceRuns = new Set();
  for (const text of [grounding.curriculum?.text, ...grounding.passages.map((p) => p.text)]) {
    const w = words(text);
    for (let i = 0; i + runLength <= w.length; i += 1) sourceRuns.add(w.slice(i, i + runLength).join(' '));
  }
  const g = words(generatedText);
  const hits = [];
  for (let i = 0; i + runLength <= g.length; i += 1) {
    const run = g.slice(i, i + runLength).join(' ');
    if (sourceRuns.has(run)) { hits.push(run); i += runLength - 1; }
  }
  return hits;
}

module.exports = { groundTopic, checkCopying };
