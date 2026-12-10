import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./api.js', import.meta.url), 'utf8')
  .replace(/^import .*$/m, '')
  .replaceAll('import.meta.env.VITE_API_BASE_URL', "'/api'")
  .replaceAll('import.meta.env.VITE_SITE_URL', "'https://learnda.test'")
  .replaceAll('export const ', 'const ')
  .replace('export default api;', 'globalThis.client = api; globalThis.Client = ApiService;');

function setup() {
  const storage = () => {
    const data = new Map();
    return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  };
  const context = vm.createContext({ localStorage: storage(), sessionStorage: storage(),
    URL, URLSearchParams, FormData, console: { error() {} }, navigator: { onLine: true },
    fetch: async () => { throw new TypeError('Connection lost'); } });
  vm.runInContext(source, context);
  return context;
}

test('expired reads survive failed refreshes and tab reloads, but are cleared on account changes', async () => {
  const ctx = setup();
  const api = ctx.client;
  const key = api.getCacheKey('/subjects');
  api.setCachedResponse(key, { subjects: ['Maths'] }, -1000);
  assert.equal(api.getCachedResponse(key), null);
  const result = await api.request('/subjects', { cacheTtlMs: 1000 });
  assert.equal(result.subjects[0], 'Maths');
  const reloaded = new ctx.Client();
  assert.equal((await reloaded.request('/subjects', { cacheTtlMs: 1000 })).subjects[0], 'Maths');
  reloaded.setToken('another-account');
  await assert.rejects(reloaded.request('/subjects', { cacheTtlMs: 1000 }));
  assert.equal(new ctx.Client().responseCache.size, 0);
});

test('stale revalidation retains fallback data and permission errors are never hidden', async () => {
  const ctx = setup();
  ctx.client.setCachedResponse(ctx.client.getCacheKey('/subjects'), { success: true }, -1000);
  assert.equal((await ctx.client.request('/subjects', { cacheTtlMs: 1000, staleWhileRevalidate: true })).success, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(ctx.client.responseCache.size, 1);
  ctx.fetch = async () => ({ status: 403, ok: false, json: async () => ({ error: 'Access denied' }) });
  await assert.rejects(ctx.client.request('/subjects', { cacheTtlMs: 1000 }), { status: 403 });
});

test('temporary refresh failures keep the session and writes are not replayed', async () => {
  const ctx = setup();
  ctx.client.setToken('existing-token');
  ctx.localStorage.setItem('refreshToken', 'refresh');
  let calls = 0;
  ctx.fetch = async () => {
    calls += 1;
    if (calls === 1) return { status: 401, ok: false, json: async () => ({ error: 'Session expired' }) };
    throw new TypeError('Connection lost');
  };
  await assert.rejects(ctx.client.request('/me'));
  assert.equal(ctx.client.token, 'existing-token');
  assert.equal(ctx.localStorage.getItem('refreshToken'), 'refresh');
  calls = 0;
  ctx.fetch = async () => { calls += 1; throw new TypeError('Connection lost'); };
  await assert.rejects(ctx.client.request('/content', { method: 'POST', body: '{}' }));
  assert.equal(calls, 1);
});
