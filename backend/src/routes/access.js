// routes/access.js — learner access (no email or Google). See
// services/learnerAccess.js for the rules and controllers/learnerAccessController.js.
//
// POST /access/phone/send        { phone, purpose }            SMS code to the parent's phone
// POST /access/phone/verify      { phone, purpose, code }      -> proof (+ accounts for "recover")
// POST /access/usernames         { student_name, exclude? }    -> three free usernames
// POST /access/usernames/check   { username, student_name }    -> { available, reason?, message? }
// POST /access/register          multipart, "avatar" photo     -> session + device account
// POST /access/devices/accounts  { tokens }                    -> cards for remembered accounts
// POST /access/devices/unlock    { device_token, pin?, new_pin? }
// POST /access/devices/forget    { device_token }
// POST /access/sign-in           { learner_id, pin }           new device, Class 4+
// POST /access/recover           { proof, user_id, pin?, new_pin? }
const router = require('express').Router();
const controller = require('../controllers/learnerAccessController');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { codeRequired } = require('../services/learnerAccess');
const { avatarUpload } = require('../config/upload');

const byIp = (name) => (req) => `${name}:${req.ip}`;

// SMS costs money and reaches a real parent's phone; codes per number are also capped in the service.
const smsLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  // Finding an account sends no text for now, so a busy staff room is not blocked.
  skip: (req) => !codeRequired(req.body?.purpose),
  keyGenerator: byIp('access-sms'),
  message: { success: false, error: 'Too many text messages from here. Try again later.', code: 'RATE_LIMITED' },
});

// Verification-code attempts per network. PIN sign-in has no retry lockout.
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

// A whole class can register from one school network, each asking a few times.
const usernameLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 600,
  keyGenerator: byIp('access-usernames'),
  message: { success: false, error: 'Too many tries from here. Wait 15 minutes and try again.', code: 'RATE_LIMITED' },
});

router.post('/phone/send', smsLimiter, (req, res) => controller.sendCode(req, res));
router.post('/phone/verify', attemptLimiter, (req, res) => controller.verifyCode(req, res));
router.post('/usernames', usernameLimiter, (req, res) => controller.usernames(req, res));
router.post('/usernames/check', usernameLimiter, (req, res) => controller.checkUsername(req, res));
router.post('/register', registerLimiter, avatarUpload, (req, res) => controller.register(req, res));
router.post('/devices/accounts', (req, res) => controller.deviceAccounts(req, res));
router.post('/devices/unlock', (req, res) => controller.unlock(req, res));
router.post('/devices/forget', (req, res) => controller.forget(req, res));
router.post('/sign-in', (req, res) => controller.signIn(req, res));
router.post('/recover', (req, res) => controller.recover(req, res));

module.exports = router;
