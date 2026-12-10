// Lightweight "pick up where you left off" tracker.
//
// We record the last meaningful thing the student did — opening a course
// (learning), a practice, or a file — in localStorage, so the Home page can
// offer a one-tap way back into it. Intentionally client-side and best-effort:
// it reflects this device's activity and never blocks anything if storage is
// unavailable.

const STORAGE_KEY = 'learnda_last_activity';
const scopedKey = ({ userId, classLevel } = {}) => userId && classLevel
  ? `${STORAGE_KEY}:${encodeURIComponent(userId)}:${encodeURIComponent(classLevel)}` : null;

export const ACTIVITY_TYPES = {
  LEARNING: 'learning',
  PRACTICE: 'practice',
  FILES: 'files',
};

/** Curriculum names arrive as "2. Sub-strand name" or "2.1 Name": drop the number. */
export const curriculumName = (value) => String(value || '').trim().replace(/^\d+(\.\d+)*[.)]?\s+/, '');

/**
 * Persist the most recent activity.
 * @param {{ type: string, title?: string, subtitle?: string, subject?: string, strand?: string, subStrand?: string, credits?: string, path: string, progress?: number }} activity
 */
export function recordLastActivity(activity) {
  if (typeof window === 'undefined') return;
  if (!activity || !activity.type || !activity.path) return;
  try {
    const payload = {
      type: activity.type,
      title: activity.title || '',
      subtitle: activity.subtitle || '',
      subject: activity.subject || '',
      strand: curriculumName(activity.strand),
      subStrand: curriculumName(activity.subStrand),
      credits: activity.credits || '',
      path: activity.path,
      userId: activity.userId || null,
      classLevel: activity.classLevel || null,
      progress: Number.isFinite(Number(activity.progress))
        ? Math.max(0, Math.min(100, Math.round(Number(activity.progress))))
        : null,
      at: Date.now(),
    };
    window.localStorage.setItem(scopedKey(activity) || STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage is optional — ignore quota/availability errors.
  }
}

/**
 * Read the last recorded activity, or null if none/invalid.
 * @returns {{ type: string, title: string, subtitle: string, subject?: string, strand?: string, subStrand?: string, credits: string, path: string, progress: number | null, at: number } | null}
 */
export function readLastActivity(scope) {
  if (typeof window === 'undefined') return null;
  try {
    const key = scope ? scopedKey(scope) : STORAGE_KEY;
    // Unscoped legacy activity cannot be safely assigned to an account/class.
    if (!key) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.type || !parsed.path) return null;
    if (scope && (parsed.userId !== scope.userId || parsed.classLevel !== scope.classLevel)) return null;
    return parsed;
  } catch {
    return null;
  }
}
