// Splits plain text into text and math segments for $…$ and $$…$$.
// Follows Pandoc's rule so currency such as "$5 and $10" stays text: the
// opening $ must be followed by a non-space, the closing $ preceded by a
// non-space and not followed by a digit.
export function splitMath(text) {
  const source = String(text ?? '');
  const segments = [];
  let buffer = '';
  let i = 0;
  while (i < source.length) {
    if (source[i] === '\\' && source[i + 1] === '$') {
      buffer += '$';
      i += 2;
      continue;
    }
    if (source[i] === '$') {
      const display = source[i + 1] === '$';
      const open = display ? 2 : 1;
      const start = i + open;
      const end = findClose(source, start, display);
      if (end !== -1) {
        if (buffer) segments.push({ type: 'text', value: buffer });
        buffer = '';
        segments.push({ type: 'math', value: source.slice(start, end), display });
        i = end + open;
        continue;
      }
    }
    buffer += source[i];
    i += 1;
  }
  if (buffer) segments.push({ type: 'text', value: buffer });
  return segments;
}

function findClose(source, start, display) {
  if (start >= source.length || /\s/.test(source[start])) return -1;
  for (let j = start; j < source.length; j += 1) {
    if (source[j] === '\\') { j += 1; continue; }
    if (source[j] !== '$') continue;
    if (display) return source[j + 1] === '$' ? j : -1;
    if (/\s/.test(source[j - 1]) || /\d/.test(source[j + 1] || '')) return -1;
    return j;
  }
  return -1;
}

export const hasMath = (text) => splitMath(text).some((segment) => segment.type === 'math');

const LETTER_MARKS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const ROMAN_MARKS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];

/** Where each mark of a run (a), (b), (c)… starts, in order; stops at the first gap. */
function markPositions(source, marks) {
  const found = [];
  let from = 0;
  for (const mark of marks) {
    const pattern = new RegExp(`(^|[\\s.;:?!])\\(${mark}\\)\\s`, 'g');
    pattern.lastIndex = from;
    const hit = pattern.exec(source);
    if (!hit) break;
    const at = hit.index + hit[1].length;
    found.push(at);
    from = at + mark.length + 2;
  }
  return found;
}

/**
 * Splits a question with sub-parts into the lead-in and one piece per part,
 * so "(a) … (b) … (c) …" can show each part on its own line. Needs at least
 * (a) and (b) (or (i) and (ii)) in order; anything else comes back whole.
 */
export function splitSubParts(text) {
  const source = String(text ?? '');
  const letters = markPositions(source, LETTER_MARKS);
  const romans = markPositions(source, ROMAN_MARKS);
  const marks = letters.length >= 2 ? letters : romans.length >= 2 ? romans : [];
  if (!marks.length) return [source];
  const parts = [];
  const lead = source.slice(0, marks[0]).trim();
  if (lead) parts.push(lead);
  marks.forEach((at, i) => parts.push(source.slice(at, marks[i + 1] ?? source.length).trim()));
  return parts;
}
