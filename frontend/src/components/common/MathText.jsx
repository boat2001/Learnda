import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { splitMath, splitSubParts } from '../../utils/mathText';
import './MathText.css';

const escapeHtml = (value) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const toHtml = (text) => splitMath(text).map((segment) => {
  if (segment.type === 'text') return escapeHtml(segment.value);
  try {
    return katex.renderToString(segment.value, { displayMode: segment.display, throwOnError: false });
  } catch {
    return escapeHtml(`$${segment.value}$`);
  }
}).join('');

/**
 * Renders plain text that may contain $…$ maths (practice prompts, options,
 * answers and explanations). Text is escaped; only KaTeX output is HTML.
 * A question in parts, "(a) … (b) …", shows each part on its own line.
 */
export default function MathText({ text, as: Tag = 'span', className }) {
  const html = useMemo(() => {
    const parts = splitSubParts(text);
    if (parts.length < 2) return toHtml(text);
    return parts.map((part) => `<span class="mt-part">${toHtml(part)}</span>`).join('');
  }, [text]);

  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
