import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { randomUUID } from 'node:crypto';
import * as store from './offlineStore.js';

globalThis.indexedDB = indexedDB;
globalThis.window = new EventTarget();
const local = new Map();
globalThis.localStorage = { getItem: (key) => local.get(key) || null, setItem: (key, value) => local.set(key, value) };
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const endpoint = `/content/${id}`;
const content = { success: true, content: { id, title: 'Fractions', type: 'text_lesson' } };

beforeEach(async () => {
  local.clear();
  for (const row of await store.allOfflineRecords()) await store.deleteOfflineRecord(row.key);
});

test('saved lessons persist and stay isolated between accounts', async () => {
  await store.pinOfflineContent('learner-a', id, content);
  assert.equal((await store.offlineLibrary('learner-a'))[0].pinned, true);
  assert.deepEqual(await store.readOfflineResponse('learner-a', endpoint), content);
  assert.equal(await store.readOfflineResponse('learner-b', endpoint), null);
  assert.equal((await store.offlineLibrary('learner-b')).length, 0);
});

test('private auth and admin responses never enter the offline catalogue', async () => {
  await store.cacheOfflineResponse('learner-a', '/auth/profile', content);
  await store.cacheOfflineResponse('learner-a', '/admin/users', content);
  assert.equal((await store.allOfflineRecords()).length, 0);
});

test('new progress supersedes an older heartbeat but keeps every completion', async () => {
  const event = (action) => ({ key: `event:${randomUUID()}`, kind: 'event', owner: 'learner-a', endpoint: `/content/${id}/learning-progress`, payload: { action }, createdAt: Date.now() });
  await store.queueLearningEvent(event('progress'));
  await store.queueLearningEvent(event('complete'));
  await store.queueLearningEvent(event('progress'));
  const pending = await store.pendingLearning('learner-a');
  assert.equal(pending.length, 2);
  assert.equal(pending.filter((row) => row.payload.action === 'complete').length, 1);
  assert.equal((await store.pendingLearning('learner-b')).length, 0);
});

test('an offline completion survives reopening and does not lower later progress', async () => {
  await store.pinOfflineContent('learner-a', id, content);
  await store.applyLocalLearning('learner-a', id, { action: 'complete', metadata: { completion_summary: { xp: 24 } } });
  await store.applyLocalLearning('learner-a', id, { action: 'progress', progress: 12, metadata: {} });
  const saved = await store.readOfflineResponse('learner-a', endpoint);
  assert.equal(saved.content.user_engagement.completed, true);
  assert.equal(saved.content.user_engagement.progress_percentage, 100);
  assert.equal(saved.content.user_engagement.completion_summary.xp, 24);
});

test('pinned lessons survive rolling cache eviction', async () => {
  await store.pinOfflineContent('learner-a', id, content);
  for (let i = 0; i < 105; i += 1) await store.cacheOfflineResponse('learner-a', `/subjects?class=${i}`, { success: true, data: i });
  assert.equal((await store.offlineLibrary('learner-a'))[0].pinned, true);
  assert.equal((await store.allOfflineRecords()).filter((row) => !row.pinned).length, 100);
});
