// routes/bee.js
//
// GET  /bee/status -> { enabled, signed_in, daily_limit }
// POST /bee/chat   { messages: [{role, content}], context } -> text/event-stream
//   data: {"type":"text","text":"..."}       reply as it is written
//   data: {"type":"action","action":{...}}   e.g. open a page
//   data: {"type":"done"} | {"type":"error","message":"..."}
//
// Signed-in learners get a daily allowance; guests get a few messages and are
// then asked to create a free account (code BEE_GUEST_LIMIT).
const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const bee = require('../services/bee/beeAssistant');
const logger = require('../config/logger');

const DAY = 24 * 60 * 60 * 1000;
const GUEST_DAILY = Number(process.env.BEE_GUEST_DAILY_LIMIT || 8);
const USER_DAILY = Number(process.env.BEE_USER_DAILY_LIMIT || 60);

const guestLimiter = createRateLimiter({
  windowMs: DAY,
  max: GUEST_DAILY,
  keyGenerator: (req) => `bee-guest:${req.ip}`,
  message: {
    success: false,
    code: 'BEE_GUEST_LIMIT',
    error: "That's all the questions I can answer for guests today. Create a free account and we can keep learning together!",
  },
});
const userLimiter = createRateLimiter({
  windowMs: DAY,
  max: USER_DAILY,
  keyGenerator: (req) => `bee-user:${req.user.id}`,
  message: {
    success: false,
    code: 'BEE_DAILY_LIMIT',
    error: "We've talked a lot today! Let's rest and pick this up again tomorrow.",
  },
});
const dailyAllowance = (req, res, next) => (req.user?.id ? userLimiter : guestLimiter)(req, res, next);

router.get('/status', optionalAuth, (req, res) => {
  res.json({
    success: true,
    data: {
      enabled: bee.isConfigured(),
      signed_in: Boolean(req.user?.id),
      daily_limit: req.user?.id ? USER_DAILY : GUEST_DAILY,
    },
  });
});

router.post('/chat', optionalAuth, (req, res, next) => {
  if (!bee.isConfigured()) {
    return res.status(503).json({ success: false, error: 'Learnda Bee is resting right now. Please try again later.' });
  }
  return next();
}, dailyAllowance, async (req, res) => {
  const { messages, context } = req.body || {};

  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform keeps compression() from buffering the stream.
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  const send = (event) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    if (typeof res.flush === 'function') res.flush();
  };

  const controller = new AbortController();
  res.on('close', () => { if (!res.writableFinished) controller.abort(); });

  try {
    const { actions } = await bee.chat({
      history: messages,
      context: context && typeof context === 'object' ? context : {},
      user: req.user || null,
      emit: send,
      signal: controller.signal,
    });
    actions.forEach((action) => send({ type: 'action', action }));
    send({ type: 'done' });
  } catch (error) {
    if (controller.signal.aborted) return;
    logger.error('Bee chat error:', error);
    send({
      type: 'error',
      message: error.status === 400 ? error.message : "I couldn't think of an answer just now. Please try again.",
    });
  } finally {
    res.end();
  }
});

module.exports = router;
