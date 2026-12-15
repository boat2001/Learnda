// routes/tts.js
//
// GET  /tts/status                  -> { enabled, provider, twi }
// GET  /tts/voices                  -> { voices: [{ id, name, gender, age, accent, description, is_default }] }
// POST /tts  { text, purpose, lang, voice } -> { id, url, words }   (synthesises once, then cached)
//      voice: an id from /tts/voices for English lesson lines; anything else uses the default
//      words: [[charIndex, ms], ...] when the voice reports word timings, else null
//      lang: "en" (default) | "twi" | "en-twi" (English in a Twi lesson)
// GET  /tts/audio/:id.(mp3|wav)      -> the audio, cacheable forever
//
// Open to guests because lessons are (free roam), but rate limited: a fresh
// line costs money to synthesise, a cached one does not.
const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const tts = require('../services/tts/ttsService');
const logger = require('../config/logger');

const synthLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 240,
  keyGenerator: (req) => (req.user?.id ? `u:${req.user.id}` : `ip:${req.ip}`),
  message: { success: false, error: 'You have listened to a lot just now. Try again in a few minutes.' },
});

router.get('/status', (req, res) => {
  res.json({ success: true, data: {
    enabled: tts.isEnabled(),
    provider: tts.activeProviderName(),
    twi: tts.isTwiEnabled(),
    max_chars: tts.MAX_CHARS,
  } });
});

router.get('/voices', async (req, res) => {
  const voices = await tts.listVoices();
  res.set('Cache-Control', voices.length ? 'public, max-age=3600' : 'no-store');
  res.json({ success: true, data: { voices } });
});

router.post('/', optionalAuth, synthLimiter, async (req, res) => {
  try {
    const purpose = req.body?.purpose === 'bee' ? 'bee' : 'lesson';
    const lang = typeof req.body?.lang === 'string' ? req.body.lang : 'en';
    const voiceId = typeof req.body?.voice === 'string' ? req.body.voice : null;
    const { hash, format, words } = await tts.ensureSpeech(req.body?.text, { purpose, lang, voiceId });
    return res.json({ success: true, data: { id: hash, url: `/tts/audio/${hash}.${format}`, words: words || null } });
  } catch (error) {
    // 4xx and 503 ("not configured") are expected; anything else is a provider failure.
    const expected = error.status && (error.status < 500 || error.status === 503);
    const status = expected ? error.status : 502;
    if (!expected) logger.error('TTS synthesis error:', error);
    return res.status(status).json({ success: false, error: expected ? error.message : 'The voice is unavailable right now.' });
  }
});

router.get('/audio/:file', async (req, res, next) => {
  try {
    const found = await tts.audioFileFor(req.params.file);
    if (!found) return res.status(404).end();
    // The id is a hash of the content, so the bytes never change.
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(found.type);
    return found.audio ? res.send(found.audio) : res.sendFile(found.file);
  } catch (error) { return next(error); }
});

module.exports = router;
