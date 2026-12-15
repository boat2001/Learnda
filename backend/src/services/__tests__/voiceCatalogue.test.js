const catalogue = require('../tts/voiceCatalogue');

const RAW = [
  { voice_id: 'default1', name: 'Ama', category: 'professional', labels: { gender: 'female', age: 'middle_aged', accent: 'african' } },
  { voice_id: 'old1', name: 'Kofi - wise', category: 'premade', labels: { gender: 'male', age: 'old', accent: 'british' } },
  { voice_id: 'young1', name: 'Esi', category: 'premade', labels: { gender: 'female', age: 'young', accent: 'american', description: 'warm' } },
  { voice_id: 'clone1', name: 'Someone', category: 'cloned', labels: { gender: 'male', age: 'young' } },
];

describe('voiceCatalogue', () => {
  const env = { ...process.env };
  let fetchMock;

  beforeEach(() => {
    delete process.env.ELEVENLABS_AFRICAN_VOICE_ID;
    process.env.ELEVENLABS_API_KEY = 'key';
    process.env.ELEVENLABS_VOICE_ID = 'default1';
    delete process.env.ELEVENLABS_VOICE_IDS;
    delete process.env.ELEVENLABS_VOICE_LIMIT;
    catalogue.resetCache();
    fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ voices: RAW }) });
    global.fetch = fetchMock;
  });

  afterAll(() => { process.env = env; });

  test('offers account voices with the default first and leaves clones out', () => {
    const voices = catalogue.buildList(RAW);
    expect(voices.map((v) => v.id)).toEqual(['default1', 'young1', 'old1']);
    expect(voices[0]).toMatchObject({ is_default: true, gender: 'female', age: 'adult', accent: 'African' });
    expect(voices[1]).toMatchObject({ name: 'Esi', age: 'young', description: 'Warm' });
    expect(voices[2]).toMatchObject({ name: 'Kofi', age: 'older' });
  });

  test('an allow list limits the offer, and can include a clone on purpose', () => {
    process.env.ELEVENLABS_VOICE_IDS = 'clone1';
    expect(catalogue.buildList(RAW).map((v) => v.id)).toEqual(['default1', 'clone1']);
  });

  test('the default is offered even when the account list leaves it out', () => {
    process.env.ELEVENLABS_VOICE_ID = 'missing';
    const voices = catalogue.buildList(RAW);
    expect(voices[0]).toMatchObject({ id: 'missing', is_default: true });
  });

  test('isOffered accepts listed voices only and fetches once', async () => {
    await expect(catalogue.isOffered('young1')).resolves.toBe(true);
    await expect(catalogue.isOffered('clone1')).resolves.toBe(false);
    await expect(catalogue.isOffered('anything')).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('a failed fetch offers only the default voice', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    const voices = await catalogue.listVoices();
    expect(voices).toEqual([expect.objectContaining({ id: 'default1', is_default: true })]);
  });

  test('keeps African, American and British age variants ahead of repeated voice types', () => {
    process.env.ELEVENLABS_AFRICAN_VOICE_ID = 'africa';
    process.env.ELEVENLABS_VOICE_LIMIT = '5';
    const voices = catalogue.buildList([
      ...Array.from({ length: 20 }, (_, i) => ({ voice_id: `us${i}`, name: `US ${i}`, category: 'professional', labels: { accent: 'american', age: 'young', gender: 'female' } })),
      { voice_id: 'africa', name: 'Ama', category: 'professional', labels: { accent: 'ghanaian', age: 'middle-aged', gender: 'female' } },
      { voice_id: 'africa-old', name: 'Kofi', category: 'professional', labels: { accent: 'nigerian', age: 'old', gender: 'male' } },
      { voice_id: 'uk', name: 'UK', category: 'professional', labels: { accent: 'british', age: 'old', gender: 'male' } },
    ]);
    expect(voices[0]).toMatchObject({ id: 'africa', is_default: true, accent_group: 'African' });
    expect(voices.map((v) => v.id)).toEqual(expect.arrayContaining(['africa-old', 'uk', 'us0']));
  });
});
