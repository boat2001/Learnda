// "Tap to read on": bring the part that just appeared to the middle of the
// screen, sliding the parts before it up, so the learner's eyes stay in one
// place while the reading grows.

const GAP = 16; // px kept clear under the header when a part is too tall to centre

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The part of the window not covered by the lesson header or bottom bar. */
function visibleBand(lesson) {
  const top = lesson?.querySelector('.lp-top')?.getBoundingClientRect().bottom ?? 0;
  const barTop = lesson?.querySelector('.lp-bar')?.getBoundingClientRect().top ?? window.innerHeight;
  return { top: Math.max(0, top), bottom: Math.min(window.innerHeight, barTop) };
}

/** Window scroll position that puts `part` in the middle of the visible band. */
function scrollTargetFor(part, lesson) {
  const band = visibleBand(lesson);
  const rect = part.getBoundingClientRect();
  // Where the part will rest: leave out its slide-in offset, which is still
  // playing when it is measured.
  const transform = getComputedStyle(part).transform;
  const lift = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
  const box = { top: rect.top - lift, height: rect.height };
  const room = band.bottom - band.top;
  // Taller than the space: show its start just under the header instead.
  if (box.height > room - 2 * GAP) return window.scrollY + box.top - band.top - GAP;
  return window.scrollY + (box.top + box.height / 2) - (band.top + band.bottom) / 2;
}

/**
 * Centre `part` (a newly revealed block) inside `page` (the reading section).
 * When the page is too short to scroll that far, it grows a blank tail
 * (the --lp-tail padding) just big enough to let it.
 */
export function centreNewPart(part, page) {
  if (!part || !page) return;
  const lesson = page.closest('.lp');
  const scroller = document.scrollingElement || document.documentElement;
  const before = page.getBoundingClientRect().top;

  // Adding room below can move a vertically centred page, so measure again
  // after each change; it settles within a couple of rounds.
  let tail = parseFloat(page.style.getPropertyValue('--lp-tail')) || 0;
  for (let round = 0; round < 6; round += 1) {
    const furthest = scroller.scrollHeight - window.innerHeight;
    const target = scrollTargetFor(part, lesson);
    if (target <= furthest + 1) break;
    tail += target - furthest;
    page.style.setProperty('--lp-tail', `${Math.ceil(tail)}px`);
  }

  window.scrollTo({ top: Math.max(0, scrollTargetFor(part, lesson)), behavior: 'instant' });

  // Jump there in one go, then slide the page from where it was, so the
  // earlier parts glide up rather than leap.
  const moved = before - page.getBoundingClientRect().top;
  if (Math.abs(moved) < 1 || reducedMotion() || !page.animate) return;
  page.animate(
    [{ transform: `translateY(${moved}px)` }, { transform: 'none' }],
    { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
  );
}
