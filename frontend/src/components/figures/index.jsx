// Draws a concept from the catalogue. Loaded on demand by LessonFigure, so the
// drawings cost nothing until a lesson page needs one.
import * as general from './general';
import * as maths from './maths';
import * as science from './science';
import * as other from './other';
import { CONCEPTS } from './concepts';
import './figures.css';

export const FAMILIES = { ...general, ...maths, ...science, ...other };

export default function ConceptFigure({ concept, caption }) {
  const entry = CONCEPTS[concept];
  const Draw = entry && FAMILIES[entry.family];
  if (!Draw) return null;
  const text = caption ?? entry.caption;
  return (
    <figure className="fig lp-figure--drawn">
      <Draw {...entry.props} />
      {text && <figcaption>{text}</figcaption>}
    </figure>
  );
}
