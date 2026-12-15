const DB_NAME = 'learnda-offline-v1';
const STORE = 'records';
export const OFFLINE_EVENT = 'learnda:offline-changed';
let opening;

function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Offline storage is unavailable on this device.')); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => { opening = null; throw error; });
  return opening;
}

export function offlineOwner() {
  try { return String(JSON.parse(localStorage.getItem('user') || 'null')?.id || 'guest'); } catch { return 'guest'; }
}

export const notifyOffline = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OFFLINE_EVENT));
};

async function transaction(mode, work) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error || new Error('Could not save learning on this device.'));
    tx.onabort = () => reject(tx.error || new Error('Offline storage is full. Free some space and try again.'));
  });
}

export const allOfflineRecords = () => transaction('readonly', (store) => store.getAll());
export const readOfflineRecord = (key) => transaction('readonly', (store) => store.get(key));
export const writeOfflineRecord = (record) => transaction('readwrite', (store) => store.put(record));
export const deleteOfflineRecord = async (key) => { await transaction('readwrite', (store) => store.delete(key)); notifyOffline(); };

export const cacheableOfflineRead = (endpoint) => /^(?:\/subjects(?:[/?]|$)|\/courses(?:[/?]|$)|\/content\/[a-f0-9-]{36}(?:\?|$))/.test(endpoint);
export const offlineKey = (owner, endpoint) => `cache:${owner}:${endpoint}`;

export async function readOfflineResponse(owner, endpoint) {
  try { return (await readOfflineRecord(offlineKey(owner, endpoint)))?.value || null; } catch { return null; }
}

export async function cacheOfflineResponse(owner, endpoint, value) {
  if (!cacheableOfflineRead(endpoint) || !value || value.success === false) return;
  const key = offlineKey(owner, endpoint);
  const old = await readOfflineRecord(key);
  const content = value.content || value.data?.content;
  await writeOfflineRecord({ key, kind: 'cache', owner, endpoint, value, pinned: Boolean(old?.pinned), keptAt: old?.keptAt, title: content?.title || '', contentType: content?.type || '', bytes: new Blob([JSON.stringify(value)]).size, savedAt: Date.now() });
  const records = (await allOfflineRecords()).filter((row) => row.kind === 'cache' && !row.pinned).sort((a, b) => a.savedAt - b.savedAt);
  let bytes = records.reduce((sum, row) => sum + row.bytes, 0);
  while (records.length > 100 || bytes > 20 * 1024 * 1024) {
    const row = records.shift();
    if (!row) break;
    bytes -= row.bytes;
    await deleteOfflineRecord(row.key);
  }
}

// Lessons the app keeps for the learner automatically (the one they are on and
// the next few). Kept lessons are safe from the rolling cache above, but are
// capped too, so they can never fill an entry-level phone: past the cap the
// longest-kept become ordinary cached lessons again.
export const KEPT_LIMIT = 40;

export async function keepOffline(owner, id) {
  const key = offlineKey(owner, `/content/${id}`);
  const record = await readOfflineRecord(key);
  if (!record) return false;
  if (!record.pinned) await writeOfflineRecord({ ...record, pinned: true, keptAt: Date.now() });
  const kept = (await allOfflineRecords()).filter((row) => row.kind === 'cache' && row.owner === owner && row.pinned)
    .sort((a, b) => (a.keptAt || a.savedAt) - (b.keptAt || b.savedAt));
  while (kept.length > KEPT_LIMIT) {
    const row = kept.shift();
    await writeOfflineRecord({ ...row, pinned: false });
  }
  notifyOffline();
  return true;
}

export async function pinOfflineContent(owner, id, value) {
  const endpoint = `/content/${id}`;
  await cacheOfflineResponse(owner, endpoint, value);
  const key = offlineKey(owner, endpoint);
  const record = await readOfflineRecord(key);
  if (!record) throw new Error('This lesson could not be saved.');
  await writeOfflineRecord({ ...record, pinned: true, keptAt: Date.now() });
  try { await navigator.storage?.persist?.(); } catch { /* Some devices manage storage automatically. */ }
  notifyOffline();
}

export async function offlineLibrary(owner = offlineOwner()) {
  return (await allOfflineRecords()).filter((row) => row.kind === 'cache' && row.owner === owner && row.title).sort((a, b) => b.savedAt - a.savedAt);
}

export function dataSaverEnabled() {
  try {
    const preference = localStorage.getItem('learnda-data-saver');
    if (preference != null) return preference === 'true';
    return Boolean(navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || ''));
  } catch { return false; }
}

export function setDataSaver(enabled) {
  localStorage.setItem('learnda-data-saver', String(enabled));
  notifyOffline();
}

export function makeLearningEvent(owner, endpoint, payload) {
  return { key: `event:${crypto.randomUUID()}`, kind: 'event', owner, endpoint, payload, createdAt: Date.now(), attempts: 0, nextAttemptAt: 0 };
}

export async function queueLearningEvent(event) {
  // Progress heartbeats are superseded by the latest state; completions are never dropped.
  await transaction('readwrite', (store) => {
    const request = store.getAll();
    request.onsuccess = () => {
      if (event.payload.action === 'progress') {
        for (const row of request.result) {
          if (row.kind === 'event' && row.owner === event.owner && row.endpoint === event.endpoint && row.payload.action === 'progress') store.delete(row.key);
        }
      }
      store.put(event);
    };
    return request;
  });
  notifyOffline();
}

export async function pendingLearning(owner = offlineOwner()) {
  return (await allOfflineRecords()).filter((row) => row.kind === 'event' && row.owner === owner).sort((a, b) => a.createdAt - b.createdAt);
}

export async function applyLocalLearning(owner, contentId, payload) {
  const key = offlineKey(owner, `/content/${contentId}`);
  const row = await readOfflineRecord(key);
  const content = row?.value?.content;
  if (!content) return;
  const before = content.user_engagement || {};
  const completed = before.completed || payload.action === 'complete';
  const engagement = { ...before, completed, progress_percentage: completed ? 100 : Math.max(before.progress_percentage || 0, payload.progress || payload.progress_percentage || 0),
    metadata: { ...before.metadata, ...payload.metadata }, lesson_state: payload.metadata?.lesson_state || before.lesson_state,
    completion_summary: payload.metadata?.completion_summary || before.completion_summary };
  await writeOfflineRecord({ ...row, value: { ...row.value, content: { ...content, user_engagement: engagement } } });
}
