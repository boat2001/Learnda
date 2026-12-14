const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.resolve(__dirname, '../../../frontend/src/services/learningSync.js'), 'utf8').replace(/^import .*;\r?\n/gm, '').replace('export async function', 'async function');

function client(records, owner = 'learner-a') {
  const state = { owner, records, api: { token: 'token', request: jest.fn().mockResolvedValue({ success: true }), invalidateCache: jest.fn() } };
  const context = {
    api: state.api, navigator: { onLine: true }, Date,
    offlineOwner: () => state.owner,
    pendingLearning: async (scope) => state.records.filter((row) => row.owner === scope),
    writeOfflineRecord: async (row) => { state.records = state.records.map((old) => old.key === row.key ? row : old); },
    deleteOfflineRecord: async (key) => { state.records = state.records.filter((row) => row.key !== key); },
    notifyOffline: jest.fn(), window: { dispatchEvent: jest.fn() }, CustomEvent: class {},
  };
  vm.runInNewContext(`${source}; this.sync = syncLearning;`, context);
  return { state, sync: context.sync };
}
const event = (key, owner = 'learner-a') => ({ key, owner, endpoint: '/content/test/learning-progress', payload: { action: 'complete' }, attempts: 0, nextAttemptAt: 0 });

test('sync sends only the current account’s saved work', async () => {
  const { state, sync } = client([event('a'), event('b', 'learner-b')]);
  await sync();
  expect(state.api.request).toHaveBeenCalledTimes(1);
  expect(state.records.map((row) => row.key)).toEqual(['b']);
});

test('temporary failures retain work and apply backoff', async () => {
  const { state, sync } = client([event('a')]);
  state.api.request.mockRejectedValue({ status: 503 });
  await sync();
  expect(state.records[0].attempts).toBe(1);
  expect(state.records[0].nextAttemptAt).toBeGreaterThan(Date.now());
  await sync();
  expect(state.api.request).toHaveBeenCalledTimes(1);
});

test('expired authentication preserves unsynced learning', async () => {
  const { state, sync } = client([event('a')]);
  state.api.request.mockRejectedValue({ status: 401 });
  await sync();
  expect(state.records).toHaveLength(1);
});

test('an account switch stops the remaining batch', async () => {
  const { state, sync } = client([event('a'), event('b')]);
  state.api.request.mockImplementation(async () => { state.owner = 'learner-b'; return { success: true }; });
  await sync();
  expect(state.api.request).toHaveBeenCalledTimes(1);
  expect(state.records.map((row) => row.key)).toEqual(['b']);
});

test('overlapping reconnect events share one synchronization run', async () => {
  const { state, sync } = client([event('a')]);
  await Promise.all([sync(), sync(), sync()]);
  expect(state.api.request).toHaveBeenCalledTimes(1);
});
