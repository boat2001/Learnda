import api from './api';
import { offlineOwner, pendingLearning, writeOfflineRecord, deleteOfflineRecord, notifyOffline } from './offlineStore';

let running;
export async function syncLearning({ force = false } = {}) {
  if (running) return running;
  const owner = offlineOwner();
  if (owner === 'guest' || navigator.onLine === false || !api.token) return;
  running = (async () => {
    let synced = 0;
    for (const event of await pendingLearning(owner)) {
      if (offlineOwner() !== owner || !api.token) break;
      if (!force && event.nextAttemptAt > Date.now()) break;
      if (event.blocked) continue;
      try {
        await api.request(event.endpoint, { method: 'POST', body: JSON.stringify(event.payload), silent: true });
        await deleteOfflineRecord(event.key);
        synced += 1;
      } catch (error) {
        if (error.status === 401 || offlineOwner() !== owner) break;
        const blocked = Boolean(error.status && error.status >= 400 && error.status < 500 && error.status !== 429);
        const attempts = event.attempts + 1;
        await writeOfflineRecord({ ...event, attempts, blocked, error: blocked ? 'This item needs attention before it can sync.' : '', nextAttemptAt: Date.now() + Math.min(300000, 5000 * 2 ** Math.min(attempts, 6)) });
        if (!blocked) break;
      }
    }
    if (synced) {
      api.invalidateCache(['/gamification', '/content/', '/subjects', '/courses']);
      window.dispatchEvent(new CustomEvent('learnda:learning-progress-updated', { detail: { synced: true } }));
    }
    notifyOffline();
  })().finally(() => { running = null; });
  return running;
}
