// Automatic offline learning. Learners never press a "save" button: the app
// keeps the lesson they are on and quietly downloads the next few, so the
// lesson after this one is already on the device when the signal drops.
//
// Downloads run one at a time, only while online, with a pause between them so
// they never compete with what the learner is doing. "Use less data" limits
// them to the single next lesson.
import api from './api';
import { offlineOwner, offlineKey, readOfflineRecord, keepOffline, dataSaverEnabled } from './offlineStore';

const AHEAD = 3;
const PAUSE_MS = 1500;
const queue = [];
let running = false;

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const usable = (id) => id && !String(id).startsWith('draft-');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Keeps a lesson that is already on the device (for example, the one open now). */
export function keepLesson(id) {
  if (!usable(id)) return;
  void keepOffline(offlineOwner(), id).catch(() => undefined);
}

/**
 * Downloads and keeps these lessons, in order. Pass the lessons that come
 * next; only the first few are taken (one with "Use less data" on).
 */
export function downloadAhead(ids, { limit = AHEAD } = {}) {
  const take = dataSaverEnabled() ? 1 : limit;
  for (const id of (ids || []).filter(usable).slice(0, take)) {
    if (!queue.includes(id)) queue.push(id);
  }
  void run();
}

/** Picks up downloads that stopped when the connection dropped. */
export function resumeDownloads() { void run(); }

async function run() {
  if (running) return;
  running = true;
  try {
    while (queue.length && online()) {
      const id = queue[0];
      const owner = offlineOwner();
      const saved = await readOfflineRecord(offlineKey(owner, `/content/${id}`)).catch(() => null);
      if (!saved) {
        try {
          // A network read writes the lesson to the device as a side effect
          // (see cacheOfflineResponse in api.js).
          await api.request(`/content/${id}`, { bypassCache: true });
        } catch (error) {
          if (!online() || error?.offline) break; // keep it queued for later
          queue.shift(); // not available to this learner; skip it
          continue;
        }
      }
      await keepOffline(owner, id).catch(() => undefined);
      queue.shift();
      await sleep(PAUSE_MS);
    }
  } finally {
    running = false;
  }
}

// ---- the app's own screens (web only) ----
// In a browser, the lesson and practice screens are separate files. The
// service worker stores them once per app version, so a lesson can open with
// no signal even if the learner never visited that screen online.
let preparing = false;

export function prepareAppForOffline() {
  if (preparing || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.Capacitor?.isNativePlatform?.() || import.meta.env.DEV) return; // the app ships its screens
  if (!online() || dataSaverEnabled()) return;
  preparing = true;
  const start = () => navigator.serviceWorker.ready
    .then((registration) => registration?.active?.postMessage({ type: 'CACHE_LEARNING_SHELL' }))
    .catch(() => { preparing = false; });
  // Wait until the page has settled so this never slows the first screen.
  if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 15000 });
  else setTimeout(start, 8000);
}
