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
