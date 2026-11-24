import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { splitMath } from '../../utils/mathText';

const escapeHtml = (value) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/**
 * Renders plain text that may contain $…$ maths (practice prompts, options,
 * answers and explanations). Text is escaped; only KaTeX output is HTML.
 */
export default function MathText({ text, as: Tag = 'span', className }) {
  const html = useMemo(() => splitMath(text).map((segment) => {
    if (segment.type === 'text') return escapeHtml(segment.value);
    try {
      return katex.renderToString(segment.value, { displayMode: segment.display, throwOnError: false });
    } catch {
      return escapeHtml(`$${segment.value}$`);
    }
  }).join(''), [text]);

  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
