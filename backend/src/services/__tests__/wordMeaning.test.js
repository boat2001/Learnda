jest.mock('../../models', () => ({
  WordMeaning: {
    sync: jest.fn().mockResolvedValue(),
    findOne: jest.fn(),
    upsert: jest.fn().mockResolvedValue(),
  },
}));

const mockCreate = jest.fn();
jest.mock('@anthropic-ai/sdk', () => jest.fn().mockImplementation(() => ({ beta: { messages: { create: mockCreate } } })));

const models = require('../../models');
const { defineWord, normalizeWord, bandFor } = require('../glossary/wordMeaning');
const { wordTimings } = require('../tts/ttsService');

const claudeReply = (entry) => ({
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: JSON.stringify(entry) }],
});

describe('word meanings', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env };
    jest.clearAllMocks();
    models.WordMeaning.findOne.mockResolvedValue(null);
    global.fetch = jest.fn();
  });
  afterAll(() => { process.env = env; });

  test('normalizeWord accepts single words only', () => {
    expect(normalizeWord(' Photosynthesis ')).toBe('photosynthesis');
    expect(normalizeWord('well-being')).toBe('well-being');
    expect(normalizeWord('two words')).toBeNull();
    expect(normalizeWord('abc123')).toBeNull();
    expect(normalizeWord('')).toBeNull();
  });

  test('bandFor groups classes by reading level', () => {
    expect(bandFor('B2')).toBe('lower-primary');
    expect(bandFor('KG1')).toBe('lower-primary');
    expect(bandFor('B5')).toBe('upper-primary');
    expect(bandFor('JHS2')).toBe('jhs');
    expect(bandFor('SHS1')).toBe('shs');
  });

  test('serves a saved meaning without calling anyone', async () => {
    process.env.ANTHROPIC_API_KEY = 'test';
    models.WordMeaning.findOne.mockResolvedValue({ word: 'evaporate', headword: 'evaporate', word_class: 'verb', meaning: 'To turn into gas.', example: null, syllables: 'e·vap·o·rate', source: 'claude' });
    const entry = await defineWord({ word: 'Evaporate', subject: 'science', classLevel: 'B4' });
    expect(entry.meaning).toBe('To turn into gas.');
    expect(models.WordMeaning.findOne).toHaveBeenCalledWith({ where: { word: 'evaporate', context_key: 'science|upper-primary' } });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('asks Claude for a new word and saves the answer', async () => {
    process.env.ANTHROPIC_API_KEY = 'test';
    mockCreate.mockResolvedValue(claudeReply({
      found: true, headword: 'evaporate', word_class: 'verb', meaning: 'When water dries up and goes into the air.', example: 'Puddles evaporate in the sun.', syllables: 'e·vap·o·rat·ed',
    }));
    const entry = await defineWord({ word: 'evaporated', sentence: 'The water evaporated.', subject: 'science', classLevel: 'B2' });
    expect(entry).toMatchObject({ word: 'evaporated', word_class: 'verb', syllables: 'e·vap·o·rat·ed', source: 'claude' });
    const params = mockCreate.mock.calls[0][0];
    expect(params.output_config.format.type).toBe('json_schema');
    expect(params.messages[0].content).toContain('The water evaporated.');
    expect(params.system).toContain('Basic 1 to 3');
    expect(models.WordMeaning.upsert).toHaveBeenCalledWith(expect.objectContaining({ word: 'evaporated', context_key: 'science|lower-primary' }));
  });

  test('a word Claude does not recognise is a 404', async () => {
    process.env.ANTHROPIC_API_KEY = 'test';
    mockCreate.mockResolvedValue(claudeReply({ found: false, headword: '', word_class: 'noun', meaning: '', example: '', syllables: '' }));
    global.fetch.mockResolvedValue({ status: 404, ok: false });
    await expect(defineWord({ word: 'Kwabenya' })).rejects.toMatchObject({ status: 404 });
  });

  test('falls back to the free dictionary without a Claude key', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{ word: 'habitat', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'The natural home of an animal or plant.', example: 'The forest is its habitat.' }] }] }],
    });
    const entry = await defineWord({ word: 'habitat', classLevel: 'JHS1' });
    expect(entry).toMatchObject({ word_class: 'noun', source: 'dictionary', example: 'The forest is its habitat.' });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('rejects things that are not words', async () => {
    await expect(defineWord({ word: '<script>' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('TTS word timings', () => {
  test('one start time per word, from the character alignment', () => {
    const text = 'Plants make food.';
    const alignment = {
      characters: text.split(''),
      character_start_times_seconds: text.split('').map((_, i) => i * 0.05),
    };
    expect(wordTimings(text, alignment)).toEqual([[0, 0], [7, 350], [12, 600]]);
  });

  test('no timings when the alignment does not match the text', () => {
    expect(wordTimings('Hello there', { characters: ['H', 'i'], character_start_times_seconds: [0, 0.1] })).toBeNull();
    expect(wordTimings('Hello', null)).toBeNull();
  });
});
