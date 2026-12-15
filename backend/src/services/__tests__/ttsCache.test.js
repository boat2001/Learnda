jest.mock('../tts/speechStorage', () => ({
  configured: jest.fn(() => true), read: jest.fn(), write: jest.fn(), withLock: jest.fn(), ensureWritable: jest.fn(async () => {}),
}));
jest.mock('../tts/voiceCatalogue', () => ({ isOffered: jest.fn(async () => true) }));
const fs = require('fs');
const storage = require('../tts/speechStorage');
const tts = require('../tts/ttsService');

describe('shared lesson recordings', () => {
  const env = { ...process.env };
  let saved;
  beforeEach(() => {
    process.env.TTS_PROVIDER = 'elevenlabs';
    process.env.ELEVENLABS_API_KEY = 'test-key';
    process.env.ELEVENLABS_VOICE_ID = 'fallback';
    process.env.ELEVENLABS_AFRICAN_VOICE_ID = 'african';
    saved = new Map();
    jest.clearAllMocks();
    storage.configured.mockReturnValue(true);
    storage.read.mockImplementation(async (hash) => saved.get(hash) || null);
    storage.write.mockImplementation(async (hash, format, audio, words) => saved.set(hash, { audio, words }));
    storage.withLock.mockImplementation(async (hash, fn) => fn());
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ audio_base64: Buffer.from('recording').toString('base64') }) }));
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => { process.env = env; });

  test('uses the African default and reuses its recording for later learners', async () => {
    const first = await tts.ensureSpeech('Hello class');
    const second = await tts.ensureSpeech('  Hello   class  ');
    expect(first.cached).toBe(false);
    expect(second).toMatchObject({ hash: first.hash, cached: true });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toContain('/african/');
    const playback = await tts.audioFileFor(`${first.hash}.mp3`);
    expect(playback.audio.toString()).toBe('recording');
  });

  test('concurrent learners share synthesis; changing voices makes a separate reusable recording', async () => {
    const [a, b] = await Promise.all([tts.ensureSpeech('One lesson'), tts.ensureSpeech('One lesson')]);
    expect(a.hash).toBe(b.hash);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const other = await tts.ensureSpeech('One lesson', { voiceId: 'british' });
    expect(other.hash).not.toBe(a.hash);
    await tts.ensureSpeech('One lesson', { voiceId: 'british' });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('an independent server instance reuses shared recordings', async () => {
    const first = await tts.ensureSpeech('Saved across instances');
    let another;
    jest.isolateModules(() => { another = require('../tts/ttsService'); });
    expect(await another.ensureSpeech('Saved across instances')).toMatchObject({ hash: first.hash, cached: true });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('two independent servers racing on a cache miss generate only once under the shared lock', async () => {
    let queue = Promise.resolve();
    storage.withLock.mockImplementation((hash, fn) => {
      const job = queue.then(fn);
      queue = job.catch(() => {});
      return job;
    });
    let another;
    jest.isolateModules(() => { another = require('../tts/ttsService'); });
    const [a, b] = await Promise.all([
      tts.ensureSpeech('Two servers, one recording'), another.ensureSpeech('Two servers, one recording'),
    ]);
    expect(a.hash).toBe(b.hash);
    expect([a.cached, b.cached].sort()).toEqual([false, true]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('a storage outage does not trigger paid regeneration', async () => {
    storage.read.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(tts.ensureSpeech('Do not charge again')).rejects.toThrow('storage unavailable');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('missing write permission prevents paid synthesis', async () => {
    storage.ensureWritable.mockRejectedValueOnce(new Error('Access Denied'));
    await expect(tts.ensureSpeech('Check storage before spending')).rejects.toThrow('Access Denied');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('serverless generation is blocked without durable storage', async () => {
    process.env.VERCEL = '1';
    storage.configured.mockReturnValue(false);
    await expect(tts.ensureSpeech('Needs persistent storage')).rejects.toMatchObject({ status: 503 });
    expect(global.fetch).not.toHaveBeenCalled();
    delete process.env.VERCEL;
  });

  test('older recordings without timings are reused without another synthesis call', async () => {
    storage.configured.mockReturnValue(false);
    fs.existsSync.mockReturnValue(true);
    const result = await tts.ensureSpeech('An existing recording');
    expect(result.cached).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
