// Read-along: lights up each word on screen as the voice reads it.
//
// buildReadAlong(blocks) turns elements on the page (a heading, paragraphs,
// list items) into lines for the voice, and remembers where every word sits.
// The highlight is painted with the CSS Custom Highlight API, so the page's
// own HTML (maths, tappable key words) is never changed. Browsers without it
// get the whole line marked instead (the "is-reading" class).

const BLOCKS = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, figcaption, dt, dd';
const SKIP = '.katex-mathml, .lp-note, [aria-hidden="true"], script, style';

const hasHighlights = () => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof window.Highlight === 'function';

/** The innermost reading blocks inside `root`, in reading order. */
export function readingBlocks(root) {
  if (!root) return [];
  const all = [...root.querySelectorAll(BLOCKS)].filter((el) => !el.closest(SKIP));
  const leaves = all.filter((el) => !el.querySelector(BLOCKS));
  return leaves.length ? leaves : [root];
}

/**
 * One block's words: [{ start, end, node, from, to }] and its spoken text.
 * An element with data-say (an answer's "A" badge) is read as those words,
 * even when it is hidden from screen readers, and lights up as a whole.
 */
function mapBlock(block) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => {
      if (node.nodeType === 1) {
        if (node.hasAttribute('data-say')) return NodeFilter.FILTER_ACCEPT;
        return node.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
      if (node.parentElement?.closest('[data-say]')) return NodeFilter.FILTER_REJECT;
      return node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  const words = [];
  let text = '';
  let glued = false; // the last node ended mid-word, so the next may continue it
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === 1) {
      (node.getAttribute('data-say').match(/\S+/g) || []).forEach((word) => {
        if (text) text += ' ';
        const start = text.length;
        text += word;
        words.push({ start, end: text.length, node, from: 0, to: node.childNodes.length });
      });
      glued = false;
      continue;
    }
    const value = node.nodeValue || '';
    const pattern = /\S+/g;
    let match;
    while ((match = pattern.exec(value))) {
      const continues = glued && match.index === 0;
      if (text && !continues) text += ' ';
      const start = text.length;
      text += match[0];
      words.push({ start, end: text.length, node, from: match.index, to: match.index + match[0].length });
      glued = false;
    }
    glued = value.length > 0 && !/\s$/.test(value);
  }
  return { text, words };
}

export function buildReadAlong(blocks) {
  const mapped = blocks.map((block) => ({ block, ...mapBlock(block) })).filter((b) => b.text);
  let marked = null;
  let said = null;

  const clear = () => {
    if (hasHighlights()) { CSS.highlights.delete('read-along'); CSS.highlights.delete('read-along-line'); }
    if (said) { said.classList.remove('is-said'); said = null; }
    if (marked) { marked.classList.remove('is-reading'); marked = null; }
  };

  /** Highlights the word at character `at` of line `i`; follows it on screen. */
  const show = (i, at) => {
    const line = mapped[i];
    if (!line) return;
    if (marked !== line.block) {
      if (marked) marked.classList.remove('is-reading');
      marked = line.block;
      marked.classList.add('is-reading');
    }
    if (!hasHighlights()) return;
    // The word that holds `at`, or the next one if `at` falls on a space.
    let first = line.words.findIndex((w) => at < w.end);
    if (first < 0) first = line.words.length - 1;
    // A word split across nodes ("<b>pho</b>tosynthesis") lights every piece:
    // pieces of one word touch, with no space between them.
    let last = first;
    while (first > 0 && line.words[first - 1].end === line.words[first].start) first -= 1;
    while (last < line.words.length - 1 && line.words[last + 1].start === line.words[last].end) last += 1;
    const pieces = line.words.slice(first, last + 1);
    // A data-say badge ("A") lights up whole while it is being said.
    const badge = pieces[0].node.nodeType === 1 ? pieces[0].node : null;
    if (badge !== said) { said?.classList.remove('is-said'); said = badge; said?.classList.add('is-said'); }
    try {
      const ranges = pieces.map((w) => {
        const range = document.createRange();
        range.setStart(w.node, w.from);
        range.setEnd(w.node, w.to);
        return range;
      });
      CSS.highlights.set('read-along', new window.Highlight(...ranges));
      const box = ranges[0].getBoundingClientRect();
      const bottomLimit = window.innerHeight - 110; // keep clear of the bottom bar
      if (box.bottom > bottomLimit || box.top < 70) {
        window.scrollBy({ top: box.top - window.innerHeight * 0.4, behavior: 'smooth' });
      }
    } catch { /* the page changed under us; skip this word */ }
  };

  /**
   * Where each speech item sits on screen, for speech split differently from
   * the blocks (Twi lessons send each language run separately). Items are
   * matched in reading order: item k -> { line, offset } or null.
   */
  const locate = (items) => {
    let line = 0;
    let from = 0;
    return items.map((item) => {
      const text = String(item?.text ?? item ?? '').replace(/\s+/g, ' ').trim();
      if (!text) return null;
      for (let i = line; i < Math.min(mapped.length, line + 3); i += 1) {
        const at = mapped[i].text.indexOf(text, i === line ? from : 0);
        if (at >= 0) {
          line = i;
          from = at + text.length;
          return { line: i, offset: at };
        }
      }
      return null;
    });
  };

  return { lines: mapped.map((b) => b.text), show, clear, locate };
}
