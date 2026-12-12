// Works out which parts of a text are Asante Twi, so read-aloud can send them
// to the Twi voice (Khaya) and the rest to the English voice.
//
// The Twi lessons follow fixed conventions (curriculum/content-sessions.md):
// standard Akan orthography, so almost every Twi sentence has ɛ or ɔ; Twi
// words and phrases in English-led lessons are in <em>; English glosses sit in
// brackets or in "English note" paragraphs.

const AKAN_LETTERS = /[ɛɔŋƐƆŊ]/;

// Very common English words. A run made mostly of these is English even when
// it is in <em> ("English note:") or has no Akan letters.
const ENGLISH_WORDS = new Set((
  'a an the and or but of to in on at for from with by is are was were be been it its this that these those '
  + 'i you he she we they me him her us them my your his our their what which who how when where why '
  + 'means mean say says said word words english note it\'s is not do does can will has have had there here '
  + 'one two three four five six seven eight nine ten half past o\'clock day days week'
).split(' '));

export const hasAkanLetters = (text) => AKAN_LETTERS.test(text);

// Twi cheers spelt without ɛ or ɔ, so the letter test misses them ("Ayekoo!").
const TWI_CHEERS = new Set('ayekoo ayeekoo ayekoo-o mmo mo medaase akwaaba ampa yiye'.split(' '));

/** True when a short line is Twi: Akan letters, or made only of Twi cheers. */
export function isTwiLine(text) {
  if (hasAkanLetters(text)) return true;
  const words = String(text || '').toLowerCase().match(/[\p{L}'-]+/gu) || [];
  return words.length > 0 && words.every((w) => TWI_CHEERS.has(w));
}

function englishShare(text) {
  const words = text.toLowerCase().match(/[a-z']+/g) || [];
  if (!words.length) return 0;
  return words.filter((w) => ENGLISH_WORDS.has(w)).length / words.length;
}

/** "twi" or "en" for one run of text. `emphasised`: it came from <em>/<i>. */
export function classifyRun(text, { emphasised = false } = {}) {
  if (hasAkanLetters(text)) return 'twi';
  if (englishShare(text) >= 0.3) return 'en';
  return emphasised ? 'twi' : 'en';
}

const BLOCK = /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|TR|TD|TH|SECTION|ARTICLE|FIGCAPTION|UL|OL|TABLE)$/;
const SKIP = /^(SCRIPT|STYLE|BUTTON|SVG|MATH)$/;
const READING_WORDS = '.lp-kw, .lp-bw'; // key words and big words

/**
 * Reads a rendered lesson element into speech items, one or more per block:
 * [{ text, lang }], with lang "twi" or "en-twi" (English in a Twi lesson, read
 * by the same Twi voice so the speaker does not change mid-sentence).
 */
export function twiLessonItems(root, heading) {
  const items = [];
  let line = [];

  const flush = () => {
    // Merge neighbouring runs in the same language, then split bracketed
    // English glosses off Twi runs and vice versa at sentence level.
    const merged = [];
    line.forEach((run) => {
      const last = merged[merged.length - 1];
      if (last && last.lang === run.lang) last.text += run.text;
      else merged.push({ ...run });
    });
    merged.forEach((run) => {
      const text = run.text.replace(/\s+/g, ' ').trim().replace(/^[,;:…\s]+/, '');
      if (/[\p{L}\p{N}]/u.test(text)) items.push({ text, lang: run.lang === 'twi' ? 'twi' : 'en-twi' });
    });
    line = [];
  };

  const addText = (raw, emphasised) => {
    // Brackets usually hold the English gloss of the Twi beside them.
    raw.split(/(\([^)]*\))/).forEach((piece) => {
      if (!piece.trim()) { if (line.length) line[line.length - 1].text += piece; return; }
      const bracketed = /^\(.*\)$/.test(piece.trim());
      if (bracketed) { line.push({ text: piece, lang: classifyRun(piece) }); return; }
      // Plain prose: classify sentence by sentence, as B4+ mixes whole
      // Twi paragraphs with English ones.
      (piece.match(/[^.!?]+[.!?]*\s*/g) || [piece]).forEach((sentence) => {
        line.push({ text: sentence, lang: classifyRun(sentence, { emphasised }) });
      });
    });
  };

  const walk = (node, emphasised) => {
    if (node.nodeType === 3) { addText(node.nodeValue, emphasised); return; }
    if (node.nodeType !== 1 || node.getAttribute('aria-hidden') === 'true') return;
    // Tappable words in the reading are buttons too, but they are part of it.
    if (SKIP.test(node.tagName) && !node.matches?.(READING_WORDS)) return;
    const block = BLOCK.test(node.tagName);
    if (block || node.tagName === 'BR') flush();
    const emph = emphasised || node.tagName === 'EM' || node.tagName === 'I';
    node.childNodes.forEach((child) => walk(child, emph));
    if (block) flush();
  };

  if (heading) { addText(heading, false); flush(); }
  if (root) walk(root, false);
  flush();
  return items;
}

/**
 * For free text such as a Bee reply: pieces with Akan letters go to the Twi
 * voice. Sentences are also split at colons and quotes, so "In Twi we say:
 * Ɛyɛ dɔn baako." reads the English part in English.
 */
export function textItems(text) {
  return (String(text || '').match(/[^.!?\n]+[.!?]*\s*|\n+/g) || [])
    .flatMap((sentence) => sentence.split(/(?<=:)\s+|\s*[“”"]\s*/))
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s))
    .reduce((items, sentence) => {
      const lang = isTwiLine(sentence) ? 'twi' : 'en';
      const last = items[items.length - 1];
      if (last && last.lang === lang) last.text += ` ${sentence}`;
      else items.push({ text: sentence, lang });
      return items;
    }, []);
}
