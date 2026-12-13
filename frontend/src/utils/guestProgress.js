// Guest learning, kept on this device until the learner makes an account.
//
// Learnda lets anyone learn without signing up. What a guest finishes is kept
// here so that nothing is lost: when they register or sign in,
// GuestProgressSync replays these completions into their account.
//
// Everything is wrapped in try/catch: private windows and blocked storage just
// mean nothing is remembered, never a broken page.
import { getClassLevel } from '../constants/education';

const PROGRESS_KEY = 'learnda_guest_progress_v1';
const CLASS_KEY = 'learnda_explore_class';
const PAPERS_KEY = 'learnda_guest_papers_v1';
const PROMPT_KEY = 'learnda_save_prompt_dismissed_at';

/** Past papers a guest can open before being asked for a free account. */
export const GUEST_PAPER_LIMIT = 1;
/** After "Not now", wait this long before asking again. */
const PROMPT_COOLDOWN_MS = 2 * 60 * 60 * 1000;
/** Keep the store small; the oldest completions drop off first. */
const MAX_ITEMS = 100;

const read = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage is optional */ }
};

const remove = (key) => {
  try { window.localStorage.removeItem(key); } catch { /* storage is optional */ }
};

// ---- The class a guest is exploring -------------------------------------

export const readGuestClass = () => {
  try {
    const code = window.localStorage.getItem(CLASS_KEY);
    return getClassLevel(code) ? code : null;
  } catch {
    return null;
  }
};

/** Fired when a guest picks a class, so the navigation can match it. */
export const GUEST_CLASS_EVENT = 'learnda:guest-class';

export const writeGuestClass = (code) => {
  try { window.localStorage.setItem(CLASS_KEY, code); } catch { /* storage is optional */ }
  try { window.dispatchEvent(new CustomEvent(GUEST_CLASS_EVENT, { detail: { classLevel: code } })); } catch { /* no window */ }
};

// The guest's term and school, shown in the Learn header.
const TERM_KEY = 'learnda_guest_term';
const SCHOOL_KEY = 'learnda_guest_school';

export const readGuestTerm = () => read(TERM_KEY, null);
export const writeGuestTerm = (term) => write(TERM_KEY, term);
export const readGuestSchool = () => read(SCHOOL_KEY, null);
export const writeGuestSchool = (name) => (name ? write(SCHOOL_KEY, name) : remove(SCHOOL_KEY));

// ---- Completions ----------------------------------------------------------

/** Every completion this guest has made, oldest first. */
export const getGuestProgress = () => {
  const items = read(PROGRESS_KEY, []);
  return Array.isArray(items) ? items : [];
};

export const getGuestProgressSummary = () => {
  const items = getGuestProgress();
  return {
    total: items.length,
    lessons: items.filter((item) => item.kind === 'lesson').length,
    practice: items.filter((item) => item.kind !== 'lesson').length,
    xp: items.reduce((sum, item) => sum + (Number(item.xp) || 0), 0),
  };
};

/**
 * Remember a finished lesson or practice set and tell the app about it, so the
 * "save your progress" prompt can appear. Re-finishing the same item replaces
 * the earlier record rather than adding a second one.
 */
export const recordGuestCompletion = ({ id, kind = 'lesson', title = '', durationSeconds = 0, xp = 0, metadata = {} }) => {
  if (!id) return getGuestProgressSummary();
  const items = getGuestProgress().filter((item) => String(item.id) !== String(id));
  items.push({
    id: String(id),
    kind,
    title: String(title || '').slice(0, 200),
    duration_seconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
    xp: Math.max(0, Math.round(Number(xp) || 0)),
    metadata,
    completed_at: new Date().toISOString(),
  });
  write(PROGRESS_KEY, items.slice(-MAX_ITEMS));

  const summary = getGuestProgressSummary();
  try {
    window.dispatchEvent(new CustomEvent('learnda:guest-progress', { detail: { kind, title, summary } }));
  } catch { /* events are best-effort */ }
  return summary;
};

export const clearGuestProgress = () => remove(PROGRESS_KEY);

// ---- Guest past papers ----------------------------------------------------

export const getGuestPapersOpened = () => {
  const ids = read(PAPERS_KEY, []);
  return Array.isArray(ids) ? ids.map(String) : [];
};

/** A guest may open a paper they already opened, or a new one while under the limit. */
export const canGuestOpenPaper = (paperId) => {
  const opened = getGuestPapersOpened();
  return opened.includes(String(paperId)) || opened.length < GUEST_PAPER_LIMIT;
};

export const markGuestPaperOpened = (paperId) => {
  const opened = getGuestPapersOpened();
  if (!opened.includes(String(paperId))) write(PAPERS_KEY, [...opened, String(paperId)]);
};

// ---- The save-progress prompt's "Not now" -----------------------------------

export const isSavePromptSnoozed = () => {
  const at = Number(read(PROMPT_KEY, 0));
  return Number.isFinite(at) && Date.now() - at < PROMPT_COOLDOWN_MS;
};

export const snoozeSavePrompt = () => write(PROMPT_KEY, Date.now());

/** Open the sign-up modal (or sign-in) from anywhere. */
export const openAuth = (mode = 'register') => {
  window.dispatchEvent(new CustomEvent('openAuthModal', { detail: mode }));
};
