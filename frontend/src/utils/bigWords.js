// Big words: hard words in a lesson reading that a learner can tap to see
// what they mean, their word class, an example and their syllables.
//
// Which words count as big depends on the class: "different" is a big word
// in Basic 1 but not in JHS. Each word is marked once per page, so the
// reading does not turn into a sea of underlines.
import { API_BASE_URL } from '../services/api';
import api from '../services/api';

// How long, and how many syllables, before a word is "big" for each band.
//   minLength + minSyllables, or longer than `always` whatever its syllables.
const BANDS = {
  'lower-primary': { minLength: 7, minSyllables: 3, always: 10 },
  'upper-primary': { minLength: 8, minSyllables: 3, always: 11 },
  jhs: { minLength: 9, minSyllables: 4, always: 12 },
  shs: { minLength: 10, minSyllables: 4, always: 13 },
};

const MAX_PER_PAGE = 12;

// Long but everyday words a learner already knows.
const EVERYDAY = new Set((
  'everything everyone everybody everywhere something someone somebody sometimes somewhere anything anyone '
  + 'another because different together children yourself yourselves ourselves themselves understand '
  + 'remember following question questions answer answers example examples morning evening afternoon '
  + 'teacher teachers classroom birthday football beautiful family families between without through '
  + 'yesterday tomorrow homework learning lesson lessons reading writing sentence sentences picture '
  + 'pictures important interesting animals another favourite holiday holidays computer telephone '
  + 'grandmother grandfather grandparents brothers sisters mothers fathers students student'
).split(' '));

const AKAN_LETTERS = /[ɛɔŋƐƆŊ]/;
const WORD = /[A-Za-z][A-Za-z'’-]*[A-Za-z]/g;

/** The reading band for a class code (KG1, B3, JHS2, SHS1 ...). */
export function bandForClass(classCode) {
  const code = String(classCode || '').toUpperCase().replace(/\s+/g, '');
  if (/^KG/.test(code) || /^B[1-3]$/.test(code)) return 'lower-primary';
  if (/^B[4-6]$/.test(code)) return 'upper-primary';
  if (/^SHS/.test(code)) return 'shs';
  return 'jhs';
}

/** A rough count of spoken syllables: vowel groups, less a silent final e. */
export function countSyllables(word) {
  const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** True when `word` is likely to be hard for a reader in `band`. */
export function isBigWord(word, band = 'jhs') {
  const rule = BANDS[band] || BANDS.jhs;
  const w = String(word || '').replace(/[’]/g, "'");
  if (!/^[A-Za-z][A-Za-z'-]*[A-Za-z]$/.test(w) || AKAN_LETTERS.test(w)) return false;
  const lower = w.toLowerCase();
  if (EVERYDAY.has(lower) || EVERYDAY.has(lower.replace(/s$/, ''))) return false;
  const letters = lower.replace(/[^a-z]/g, '').length;
  if (letters >= rule.always) return true;
  return letters >= rule.minLength && countSyllables(lower) >= rule.minSyllables;
}

// A capital letter mid-sentence is usually a name (Kwame, Accra, Volta).
function looksLikeName(value, index, node) {
  if (!/^[A-Z]/.test(value[index])) return false;
  const before = value.slice(0, index).trimEnd();
  if (before) return !/[.!?:"“]$/.test(before);
  return Boolean(node.previousSibling); // the start of a block opens a sentence
}

/**
 * Wraps big words inside `root` in buttons (class "lp-bw"). `used` is shared
 * across the parts of a page (and holds the key terms already marked) so a
 * word is marked once, where it first appears. `skip` lists words (lower
 * case) never to mark, such as the lesson's key terms.
 */
export function markBigWords(root, { band, used, skip = new Set() } = {}) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement.closest('.katex, code, pre, .lp-kw, .lp-bw, button, a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const start of nodes) {
    let node = start;
    WORD.lastIndex = 0;
    let match;
    while (node && (match = WORD.exec(node.nodeValue))) {
      if (used.size >= MAX_PER_PAGE) return;
      const word = match[0];
      const key = word.toLowerCase();
      if (used.has(key) || skip.has(key) || !isBigWord(word, band) || looksLikeName(node.nodeValue, match.index, node)) continue;
      used.add(key);
      const piece = node.splitText(match.index);
      const rest = piece.splitText(word.length);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lp-bw';
      button.dataset.word = word;
      button.textContent = piece.nodeValue;
      piece.replaceWith(button);
      node = rest;
      WORD.lastIndex = 0;
    }
  }
}

/** The sentence around a tapped word, to tell the dictionary which sense is meant. */
export function sentenceAround(element) {
  const block = element.closest('p, li, td, th, dd, blockquote, figcaption') || element.parentElement;
  const text = String(block?.textContent || '').replace(/\s+/g, ' ').trim();
  const word = element.textContent.trim();
  const sentences = text.split(/(?<=[.!?])\s+/);
  return (sentences.find((s) => s.includes(word)) || text).slice(0, 300);
}

// ---------------------------------------------------------------- lookups

const STORE_KEY = 'learnda.wordMeanings.v1';
const STORE_MAX = 300;
const memory = new Map(); // key -> Promise<entry>

function readStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}

function remember(key, entry) {
  try {
    const store = readStore();
    store[key] = { ...entry, at: Date.now() };
    const keys = Object.keys(store);
    if (keys.length > STORE_MAX) {
      keys.sort((a, b) => (store[a].at || 0) - (store[b].at || 0)).slice(0, keys.length - STORE_MAX).forEach((k) => delete store[k]);
    }
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch { /* storage full or blocked: the memory copy still works */ }
}

/**
 * Looks up a word for a learner. Resolves to
 * { word, headword, word_class, meaning, example, syllables }.
 * Rejects with an Error whose message can be shown to the learner.
 */
export function lookUpWord({ word, sentence, subject, subjectName, classCode }) {
  const band = bandForClass(classCode);
  const key = `${String(word).toLowerCase()}|${subject || 'general'}|${band}`;
  if (!memory.has(key)) {
    const stored = readStore()[key];
    const job = stored ? Promise.resolve(stored) : fetch(`${API_BASE_URL}/glossary/define`, {
      method: 'POST',
      headers: api.getHeaders(),
      body: JSON.stringify({ word, sentence, subject, subject_name: subjectName, class_level: classCode }),
    }).then(async (response) => {
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) {
        const fallback = response.status === 404 ? "We don't have a meaning for this word yet." : 'Could not look this word up right now.';
        throw new Error(body?.error || fallback);
      }
      remember(key, body.data);
      return body.data;
    }, () => {
      throw new Error('Connect to the internet to look this word up.');
    });
    job.catch(() => memory.delete(key)); // try again on the next tap
    memory.set(key, job);
  }
  return memory.get(key);
}
