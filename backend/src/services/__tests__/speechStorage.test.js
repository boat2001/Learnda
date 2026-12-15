const mockSend = jest.fn();
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn(() => ({ send: mockSend })),
  GetObjectCommand: jest.fn((input) => ({ kind: 'read', input })),
  PutObjectCommand: jest.fn((input) => ({ kind: 'write', input })),
}));
jest.mock('../../models', () => ({ sequelize: {
  transaction: jest.fn(async (fn) => fn({ id: 'transaction' })), query: jest.fn(async () => []),
} }));
const storage = require('../tts/speechStorage');
const { sequelize } = require('../../models');

describe('persistent speech storage', () => {
  const env = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, { R2_ENDPOINT: 'https://storage.test', R2_BUCKET: 'test', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secret' });
    jest.clearAllMocks();
  });
  afterAll(() => { process.env = env; });

  test('saves audio and word timings together and reads them back', async () => {
    mockSend.mockImplementation(async (command) => {
      if (command.kind === 'write') return {};
      return { Body: { transformToString: async () => mockSend.mock.calls[0][0].input.Body } };
    });
    await storage.write('hash', 'mp3', Buffer.from('audio'), [[0, 0], [6, 300]]);
    expect(mockSend.mock.calls[0][0].input.Key).toBe('tts/v1/hash.mp3.json');
    const saved = await storage.read('hash', 'mp3');
    expect(saved.audio.toString()).toBe('audio');
    expect(saved.words).toEqual([[0, 0], [6, 300]]);
  });

  test('only a missing object is treated as a cache miss', async () => {
    mockSend.mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NoSuchKey' }));
    expect(await storage.read('hash', 'mp3')).toBeNull();
    mockSend.mockRejectedValueOnce(Object.assign(new Error('denied'), { $metadata: { httpStatusCode: 403 } }));
    await expect(storage.read('hash', 'mp3')).rejects.toThrow('denied');
  });

  test('obtains a transaction-scoped lock before generating across server instances', async () => {
    const generate = jest.fn(async () => {
      expect(sequelize.query).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), expect.objectContaining({
        transaction: { id: 'transaction' }, replacements: { key: '-1' },
      }));
      return 'saved';
    });
    expect(await storage.withLock('f'.repeat(64), generate)).toBe('saved');
    expect(generate).toHaveBeenCalledTimes(1);
  });
});
