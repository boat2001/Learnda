// services/learnerAccess.js
//
// How Ghanaian learners get into Learnda without email or Google:
//   * Learnda ID  - a short username made from the learner's name ("kwabo"),
//                   typed by them or picked from ideas, for Class 4 and above.
//   * PIN         - 4 digits, Class 4 and above, with no retry lockout.
//   * Devices     - each device remembers its accounts with a device
//                   credential. Tapping the account unlocks it (with the PIN
//                   from Class 4). Several devices at once are fine.
//   * Parent phone - an SMS code to the parent's phone registers children,
//                   finds them on a new device, and resets a forgotten PIN.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const models = require('../models');
const config = require('../config/env');
const smsService = require('./smsService');
const { usernameIdeas, usernameProblem } = require('./usernames');
const { normalizePhoneNumber } = require('../utils/contact');
const { CLASS_LEVEL_CODES, normalizeClassLevelCode } = require('../config/educationStructure');

const { User, DeviceCredential, PhoneVerification } = models;

const httpError = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, code, ...extra });
const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

// ---------------------------------------------------------------- classes

const PIN_FROM_INDEX = CLASS_LEVEL_CODES.indexOf('B4');

/** Class 4 and above protect their account with a PIN. */
const classNeedsPin = (classLevel) => {
  const code = normalizeClassLevelCode(classLevel);
  return Boolean(code) && CLASS_LEVEL_CODES.indexOf(code) >= PIN_FROM_INDEX;
};

// ---------------------------------------------------------------- phone

/** A Ghana mobile number in +233 form, or null. */
function normalizeGhanaPhone(raw) {
  const phone = normalizePhoneNumber(raw);
  // Mobile numbers start 02x or 05x; 03x are landlines and cannot get SMS.
  return /^\+233[25][0-9]{8}$/.test(phone) ? phone : null;
}

const maskPhone = (phone) => `${phone.slice(0, 4)} ** *** ${phone.slice(-4)}`;

// ---------------------------------------------------------------- PIN



/** Returns an error message for a PIN a child should not use, or null. */
function pinProblem(pin) {
  const value = String(pin ?? '');
  if (!/^[0-9]{4}$/.test(value)) return 'Your PIN must be exactly 4 numbers.';
  if (/^(\d)\1{3}$/.test(value)) return 'Pick a PIN that is not the same number four times.';
  if ('0123456789'.includes(value) || '9876543210'.includes(value)) return 'Pick a PIN that is harder to guess than counting up or down.';
  return null;
}

const hashPin = (pin) => bcrypt.hash(String(pin), 10);

/** Checks a PIN without counting retries or locking the learner out. */
async function verifyPin(user, pin) {
  const ok = user.pin_hash && /^[0-9]{4}$/.test(String(pin ?? '')) && await bcrypt.compare(String(pin), user.pin_hash);
  if (!ok) throw httpError(401, 'That PIN is not right. Try again.', 'PIN_INCORRECT');
  if (user.pin_failed_attempts || user.pin_locked_until) {
    await user.update({ pin_failed_attempts: 0, pin_locked_until: null });
  }
}

async function setPin(user, pin) {
  const problem = pinProblem(pin);
  if (problem) throw httpError(400, problem, 'PIN_INVALID');
  await user.update({ pin_hash: await hashPin(pin), pin_failed_attempts: 0, pin_locked_until: null });
}

// ---------------------------------------------------------------- Learnda ID

// A Learnda ID is a short username ("kwabo", "ama27"); see usernames.js.
// IDs made before usernames (KA42, AMA4821) still work.
const ID_PATTERN = /^(?=.{4,16}$)[a-z]{2,12}[0-9]{0,4}$/;

const shuffled = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

async function freeOnly(ids) {
  if (!ids.length) return [];
  const rows = await User.findAll({ where: { learner_id: ids }, attributes: ['learner_id'] });
  const taken = new Set(rows.map((row) => row.learner_id));
  return ids.filter((id) => !taken.has(id));
}

/**
 * Free usernames for a name, one of each style first (name, word, numbers).
 * `exclude` holds ideas already shown, so "more ideas" brings new ones.
 */
async function suggestUsernames(fullName, { count = 3, exclude = [] } = {}) {
  const seen = new Set(exclude.map(normalizeLearnerId));
  const ideas = usernameIdeas(fullName);
  const fresh = (list) => list.filter((id) => !seen.has(id));
  const [names, words, numbers] = await Promise.all([
    freeOnly(fresh(ideas.names)), // best first
    freeOnly(shuffled(fresh(ideas.words))),
    freeOnly(shuffled(fresh(ideas.numbers))),
  ]);
  const picked = [];
  for (let i = 0; picked.length < count && (names[i] || words[i] || numbers[i]); i += 1) {
    picked.push(...[names[i], words[i], numbers[i]].filter(Boolean));
  }
  if (picked.length < count) picked.push(...await freeOnly(shuffled(fresh(ideas.spare))));
  return [...new Set(picked)].slice(0, count);
}

/** A free username for a learner who has not picked one. */
async function createLearnerId(fullName) {
  const [username] = await suggestUsernames(fullName, { count: 1 });
  if (username) return username;
  throw httpError(409, 'We ran out of usernames for this name. Contact Learnda for help creating your account.', 'LEARNER_ID_FULL');
}

const usernameTaken = () => httpError(409, 'Someone just picked that username. Choose another one.', 'USERNAME_TAKEN');

/** Whether a typed username can be used: { available, reason?, message? }. */
async function checkUsername(fullName, raw) {
  const username = normalizeLearnerId(raw);
  const problem = usernameProblem(username, fullName);
  if (problem) return { available: false, reason: 'invalid', message: problem };
  if (!(await freeOnly([username])).length) return { available: false, reason: 'taken', message: 'That username is taken.' };
  return { available: true };
}

/** The username a learner chose, checked again before it is saved. */
async function chosenUsername(fullName, raw) {
  const username = normalizeLearnerId(raw);
  const result = await checkUsername(fullName, username);
  if (result.reason === 'taken') throw usernameTaken();
  if (!result.available) throw httpError(400, result.message, 'USERNAME_INVALID');
  return username;
}

/** True when a save failed because two learners picked the same username at once. */
const isUsernameClash = (error) => error?.name === 'SequelizeUniqueConstraintError'
  && (Boolean(error.fields?.learner_id) || /learner_id/.test(`${error.parent?.constraint || ''}`));

const normalizeLearnerId = (raw) => String(raw || '').trim().toLowerCase().replace(/[\s-]/g, '');
const isLearnerId = (raw) => ID_PATTERN.test(normalizeLearnerId(raw));

/** The account a phone number opens on the teacher side, if any. */
async function findTeacherByPhone(phone) {
  const user = await User.findOne({ where: { phone_number: phone, sign_in_method: 'teacher' } })
    || await User.findOne({ where: { phone_number: phone, role: 'admin' } });
  return user && ['lecturer', 'admin'].includes(user.role) && user.pin_hash ? user : null;
}

// ---------------------------------------------------------------- devices

/** Remembers `user` on a device. Returns the raw token the device keeps. */
async function rememberDevice(user, { deviceId, label } = {}) {
  const token = randomToken();
  const credential = await DeviceCredential.create({
    user_id: user.id,
    token_hash: sha256(token),
    device_id: deviceId ? String(deviceId).slice(0, 64) : null,
    label: label ? String(label).slice(0, 120) : null,
    last_used_at: new Date(),
  });
  return { token, credential };
}

async function findDeviceCredential(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const credential = await DeviceCredential.findOne({ where: { token_hash: sha256(token), revoked_at: null } });
  return credential || null;
}

/** True if the credential behind a device session is still live. */
async function isDeviceSessionLive(credentialId, userId) {
  if (!credentialId) return false;
  const credential = await DeviceCredential.findByPk(credentialId, { attributes: ['id', 'user_id', 'revoked_at'] });
  return Boolean(credential && !credential.revoked_at && String(credential.user_id) === String(userId));
}

// ---------------------------------------------------------------- SMS codes

const CODE_TTL_MINUTES = 10;
const CODE_MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const PROOF_TTL_MINUTES = 30;
const HOURLY_CODES_PER_PHONE = 5;
const PURPOSES = new Set(['register', 'recover', 'reset_pin']);

const smsBypass = (purpose) => purpose !== 'reset_pin' && Boolean(config.features?.disableRegistrationOtpVerification);
const BYPASS_CODE = '000000';

// Finding children with the parent's phone sends no text message for now
// (decided 2026-12-12). PHONE_SIGNIN_CODE=true turns the code back on.
// PINs work as before: Class 4+ enter theirs, or the parent makes a new one.
const recoverNeedsCode = () => process.env.PHONE_SIGNIN_CODE === 'true';
const codeRequired = (purpose) => purpose !== 'recover' || recoverNeedsCode();
const NO_CODE_HASH = '0'.repeat(64);

async function sendPhoneCode(rawPhone, purpose) {
  if (!PURPOSES.has(purpose)) throw httpError(400, 'Unknown purpose.');
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone) throw httpError(400, 'Enter a Ghana mobile number, like 024 123 4567.', 'PHONE_INVALID');
  if (!codeRequired(purpose)) return { phone, masked_phone: maskPhone(phone), code_required: false };
  if (!smsService.isConfigured() && !smsBypass(purpose)) {
    throw httpError(503, 'We cannot send text messages right now. Please try again later.', 'SMS_UNAVAILABLE');
  }

  const latest = await PhoneVerification.findOne({ where: { phone, purpose }, order: [['created_at', 'DESC']] });
  if (latest && Date.now() - new Date(latest.created_at).getTime() < RESEND_SECONDS * 1000) {
    throw httpError(429, 'A code was just sent. Wait a few seconds before asking for another.', 'CODE_TOO_SOON', {
      resend_in: Math.ceil((RESEND_SECONDS * 1000 - (Date.now() - new Date(latest.created_at).getTime())) / 1000),
    });
  }

  // Protects parents' phones (and the SMS bill) from repeated requests.
  const lastHour = await PhoneVerification.count({
    where: { phone, created_at: { [Op.gt]: new Date(Date.now() - 3600000) } },
  });
  if (lastHour >= HOURLY_CODES_PER_PHONE) {
    throw httpError(429, 'Too many codes for this number. Try again in an hour.', 'CODE_LIMIT');
  }

  const code = smsBypass(purpose) ? BYPASS_CODE : String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await PhoneVerification.create({
    phone,
    purpose,
    code_hash: sha256(`${phone}:${code}`),
    expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60000),
  });
  if (!smsBypass(purpose)) {
    const sent = await smsService.sendOtpSms(phone, code, 'verification', CODE_TTL_MINUTES);
    if (!sent?.success) throw httpError(502, 'The text message could not be sent. Check the number and try again.', 'SMS_FAILED');
  }
  return { phone, masked_phone: maskPhone(phone), resend_in: RESEND_SECONDS, expires_in: CODE_TTL_MINUTES * 60, code_required: true };
}

/** Checks a code. Returns a proof token good for PROOF_TTL_MINUTES. */
async function verifyPhoneCode(rawPhone, purpose, rawCode) {
  const phone = normalizeGhanaPhone(rawPhone);
  const code = String(rawCode || '').replace(/\D/g, '');
  if (!phone || !PURPOSES.has(purpose)) throw httpError(400, 'Check the phone number.', 'PHONE_INVALID');
  if (!codeRequired(purpose)) return proofWithoutCode(phone, purpose);

  const row = await PhoneVerification.findOne({
    where: { phone, purpose, verified_at: null, expires_at: { [Op.gt]: new Date() } },
    order: [['created_at', 'DESC']],
  });
  if (!row) throw httpError(400, 'That code has expired. Ask for a new one.', 'CODE_EXPIRED');
  if (row.attempts >= CODE_MAX_ATTEMPTS) throw httpError(429, 'Too many tries. Ask for a new code.', 'CODE_LOCKED');

  if (row.code_hash !== sha256(`${phone}:${code}`)) {
    await row.update({ attempts: row.attempts + 1 });
    throw httpError(400, 'That code is not right. Check the text message and try again.', 'CODE_INCORRECT', {
      attempts_left: CODE_MAX_ATTEMPTS - row.attempts,
    });
  }

  const proof = randomToken();
  await row.update({
    verified_at: new Date(),
    proof_hash: sha256(proof),
    proof_expires_at: new Date(Date.now() + PROOF_TTL_MINUTES * 60000),
  });
  return { phone, proof };
}

/** A proof for a phone taken as typed (no code). Limited per phone per hour. */
async function proofWithoutCode(phone, purpose) {
  const lastHour = await PhoneVerification.count({
    where: { phone, created_at: { [Op.gt]: new Date(Date.now() - 3600000) } },
  });
  if (lastHour >= HOURLY_CODES_PER_PHONE * 2) {
    throw httpError(429, 'Too many tries with this number. Try again in an hour.', 'CODE_LIMIT');
  }
  const proof = randomToken();
  await PhoneVerification.create({
    phone,
    purpose,
    code_hash: NO_CODE_HASH,
    expires_at: new Date(),
    verified_at: new Date(),
    proof_hash: sha256(proof),
    proof_expires_at: new Date(Date.now() + PROOF_TTL_MINUTES * 60000),
  });
  return { phone, proof, codeFree: true };
}

/** The phone a proof token stands for, and whether it was made without a code. */
async function phoneProof(proof, purpose) {
  if (typeof proof !== 'string' || !proof) throw httpError(401, 'Verify the parent\'s phone first.', 'PROOF_REQUIRED');
  const row = await PhoneVerification.findOne({
    where: { proof_hash: sha256(proof), purpose, proof_expires_at: { [Op.gt]: new Date() } },
  });
  if (!row) throw httpError(401, 'That phone check has expired. Verify the phone again.', 'PROOF_EXPIRED');
  return { phone: row.phone, codeFree: row.code_hash === NO_CODE_HASH };
}

/** The verified phone a proof token stands for, or an error. */
async function phoneFromProof(proof, purpose) {
  return (await phoneProof(proof, purpose)).phone;
}

// ---------------------------------------------------------------- accounts

/** What a device shows for one remembered account. */
function accountCard(user, profile) {
  const classLevel = profile?.class_level || null;
  const lockedUntil = null;
  // Teachers always unlock with their PIN, whatever class they are viewing.
  if (user.role === 'lecturer' || user.role === 'admin') {
    return {
      user_id: user.id,
      kind: user.role === 'admin' ? 'admin' : 'teacher',
      name: user.full_name,
      avatar_url: user.avatar_url || null,
      class_level: classLevel,
      pin_required: true,
      needs_pin_setup: !user.pin_hash,
      learner_id: user.role === 'admin' ? user.learner_id : null,
      phone_hint: user.phone_number ? maskPhone(user.phone_number) : null,
      locked_until: lockedUntil,
    };
  }
  const pinRequired = classNeedsPin(classLevel);
  return {
    user_id: user.id,
    kind: 'learner',
    name: user.full_name,
    avatar_url: user.avatar_url || null,
    class_level: classLevel,
    pin_required: pinRequired,
    // Promoted into Class 4 without a PIN yet: they make one on next unlock.
    needs_pin_setup: pinRequired && !user.pin_hash,
    learner_id: pinRequired ? user.learner_id : null,
    locked_until: lockedUntil,
  };
}

module.exports = {
  classNeedsPin,
  normalizeGhanaPhone,
  maskPhone,
  pinProblem,
  hashPin,
  verifyPin,
  setPin,
  suggestUsernames,
  createLearnerId,
  checkUsername,
  chosenUsername,
  usernameTaken,
  isUsernameClash,
  findTeacherByPhone,
  codeRequired,
  normalizeLearnerId,
  isLearnerId,
  rememberDevice,
  findDeviceCredential,
  isDeviceSessionLive,
  sendPhoneCode,
  verifyPhoneCode,
  phoneFromProof,
  phoneProof,
  accountCard,
  httpError,
};
