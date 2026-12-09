// routes/glossary.js
//
// POST /glossary/define { word, sentence, subject, subject_name, class_level }
//   -> { word, headword, word_class, meaning, example, syllables, source }
//
// Open to guests because lessons are (free roam). Saved meanings cost
// nothing; a new word may call Claude, so lookups are rate limited.
const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { defineWord } = require('../services/glossary/wordMeaning');
const logger = require('../config/logger');

const lookupLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 120,
  keyGenerator: (req) => (req.user?.id ? `glossary-u:${req.user.id}` : `glossary-ip:${req.ip}`),
  message: { success: false, error: 'You have looked up a lot of words just now. Try again in a few minutes.' },
});

router.post('/define', optionalAuth, lookupLimiter, async (req, res) => {
  const body = req.body || {};
  try {
    const entry = await defineWord({
      word: body.word,
      sentence: body.sentence,
      subject: body.subject,
      subjectName: body.subject_name,
      classLevel: body.class_level,
    });
    return res.json({ success: true, data: entry });
  } catch (error) {
    if (error.status && error.status < 500) {
      return res.status(error.status).json({ success: false, error: error.message });
    }
    logger.error('Glossary lookup error:', error);
    return res.status(502).json({ success: false, error: 'Word meanings are unavailable right now.' });
  }
});

module.exports = router;
