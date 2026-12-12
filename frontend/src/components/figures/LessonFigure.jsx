// The figure for one lesson page, if it has one.
//
// A page's figure comes from, in order:
//   1. the page itself: chunk.illustration.figure (a concept id), set by authors;
//   2. the figure map: generated from the K12 drafts by
//      frontend/scripts/build_figure_map.mjs and keyed by topic id + page heading.
// Both the map and the drawings load only when a lesson page asks for them.
import { lazy, Suspense, useEffect, useState } from 'react';

const ConceptFigure = lazy(() => import('./index'));
let mapPromise = null;
const loadMap = () => { mapPromise ||= import('./figureMap.json').then((m) => m.default || m); return mapPromise; };

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function useFigureFor(topicId, heading, explicit) {
  const [concept, setConcept] = useState(explicit || null);
  useEffect(() => {
    if (explicit) { setConcept(explicit); return undefined; }
    setConcept(null);
    if (!topicId) return undefined;
    let live = true;
    loadMap().then((map) => { if (live) setConcept(map?.[topicId]?.[norm(heading)] || null); }).catch(() => {});
    return () => { live = false; };
  }, [topicId, heading, explicit]);
  return concept;
}

export default function LessonFigure({ topicId, heading, explicit }) {
  const concept = useFigureFor(topicId, heading, explicit);
  if (!concept) return null;
  return (
    <Suspense fallback={<div className="lp-figure-wait" aria-hidden="true" />}>
      <ConceptFigure concept={concept} />
    </Suspense>
  );
}

export { norm as normaliseHeading };
