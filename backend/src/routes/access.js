// routes/access.js — learner access (no email or Google). See
// services/learnerAccess.js for the rules and controllers/learnerAccessController.js.
//
// POST /access/phone/send        { phone, purpose }            SMS code to the parent's phone
// POST /access/phone/verify      { phone, purpose, code }      -> proof (+ accounts for "recover")
// POST /access/register          multipart, "avatar" photo     -> session + device account
// POST /access/devices/accounts  { tokens }                    -> cards for remembered accounts
// POST /access/devices/unlock    { device_token, pin?, new_pin? }
// POST /access/devices/forget    { device_token }
// POST /access/sign-in           { learner_id, pin }           new device, Class 4+
// POST /access/recover           { proof, user_id, pin?, new_pin? }
const router = require('express').Router();
const controller = require('../controllers/learnerAccessController');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { uploadAvatar } = require('../config/upload');

const byIp = (name) => (req) => `${name}:${req.ip}`;

// SMS costs money and reaches a real parent's phone; codes per number are also capped in the service.
const smsLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: byIp('access-sms'),
  message: { success: false, error: 'Too many text messages from here. Try again later.', code: 'RATE_LIMITED' },
});

// Failed PIN / code / ID attempts per network. Each account also locks itself after 5 wrong PINs.
const attemptLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  keyGenerator: byIp('access-attempt'),
  message: { success: false, error: 'Too many tries from here. Wait 15 minutes and try again.', code: 'RATE_LIMITED' },
});

const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: byIp('access-register'),
  message: { success: false, error: 'Too many sign-ups from here. Try again later.', code: 'RATE_LIMITED' },
});

/** Turns multer errors (too big, wrong type) into a friendly 400. */
const avatarUpload = (req, res, next) => uploadAvatar.single('avatar')(req, res, (error) => {
  if (!error) return next();
  const message = error.code === 'LIMIT_FILE_SIZE'
    ? 'The photo is too big. Choose one under 5 MB.'
    : error.code === 'LIMIT_FILE_TYPE' ? error.message : 'The photo could not be uploaded. Try another one.';
  return res.status(400).json({ success: false, error: message, code: 'AVATAR_INVALID' });
});

router.post('/phone/send', smsLimiter, (req, res) => controller.sendCode(req, res));
router.post('/phone/verify', attemptLimiter, (req, res) => controller.verifyCode(req, res));
router.post('/register', registerLimiter, avatarUpload, (req, res) => controller.register(req, res));
router.post('/devices/accounts', (req, res) => controller.deviceAccounts(req, res));
router.post('/devices/unlock', attemptLimiter, (req, res) => controller.unlock(req, res));
router.post('/devices/forget', (req, res) => controller.forget(req, res));
router.post('/sign-in', attemptLimiter, (req, res) => controller.signIn(req, res));
router.post('/recover', attemptLimiter, (req, res) => controller.recover(req, res));

module.exports = router;
