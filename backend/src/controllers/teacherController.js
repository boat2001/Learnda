// Teachers: sign-up and their classes and subjects.
//
// Teachers sign up and sign in with their mobile number and a 4-number PIN
// (POST /auth/teacher/register, POST /auth/teacher/login): no email and no
// password. Sign-up is instant: the account is a teacher straight away. They
// are stored with the backend's 'lecturer' role and sign_in_method 'teacher'.
//
// Like learners, a teacher is remembered on the device they sign in on: the
// next time they tap their card and enter the PIN (POST /access/devices/unlock).
//
// Forgot the PIN: there is no text message for now, so sign-up shows a rescue
// code once (e.g. 7KQ2M-X9PRD). Phone + rescue code sets a new PIN
// (POST /auth/teacher/rescue) and gives a fresh code. Its bcrypt hash lives in
// password_hash, which teachers do not otherwise use and which never leaves
// the server; the email/password login refuses 'teacher' accounts.
//
// A teacher also gets an AcademicProfile. Its class is the class they are
// looking at right now (Lessons, Assessment and TLRs follow it), and they
// switch it between the classes they teach. The classes and subjects they
// teach live in preferences.teacher.
const crypto = require('crypto');
const models = require('../models');
const authController = require('./authController');
const access = require('../services/learnerAccess');
const { getAvatarUrl } = require('../config/upload');
const { isSuperAdmin } = require('../utils/adminAccess');
const {
  ACADEMIC_TERMS,
  ACADEMIC_PROFILE_STATUSES,
  CLASS_LEVEL_CODES,
  normalizeClassLevelCode,
  isBannedClassCode,
  getLevelGroup,
  getAcademicYearLabel,
} = require('../config/educationStructure');

const { User, AcademicProfile, UserProgress } = models;

const MAX_CLASSES = 12;
// No 0/O, 1/I/L: easy to read back from a screenshot or paper.
const RESCUE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const MAX_SUBJECTS = 20;

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function fail(res, error, fallback = 'Something went wrong. Please try again.') {
  const status = error.status || error.statusCode;
  if (status && status < 500) {
    return res.status(status).json({ success: false, error: error.message, code: error.code || null });
  }
  console.error('Teacher route error:', error);
  return res.status(500).json({ success: false, error: fallback });
}

/** A new rescue code, e.g. "7KQ2M-X9PRD". */
function newRescueCode() {
  const chars = Array.from({ length: 10 }, () => RESCUE_ALPHABET[crypto.randomInt(0, RESCUE_ALPHABET.length)]);
  return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}

/** Upper-case, no spaces or dashes, so "7kq2m x9prd" matches. */
const normalizeRescueCode = (raw) => String(raw || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

const deviceInfo = (body = {}) => ({
  deviceId: clean(body.device_id, 64) || null,
  label: clean(body.device_label, 120) || null,
});

/** Signs the teacher in and remembers them on this device. */
async function teacherSession(req, user, method) {
  const { token, credential } = await access.rememberDevice(user, deviceInfo(req.body));
  await user.update({ last_active_at: new Date() });
  const auth = await authController.buildAuthResponse(user, req, { method }, { deviceCredentialId: credential.id });
  const profile = await AcademicProfile.findOne({ where: { user_id: user.id } });
  return { ...auth, device_account: { token, ...access.accountCard(user, profile) } };
}

/** Sends a known error with its code (and PIN lock details); others as 500. */
function failWithDetails(res, error, fallback) {
  if (error.status && error.status < 500) {
    return res.status(error.status).json({
      success: false, error: error.message, code: error.code || null,
      ...(error.attempts_left !== undefined ? { attempts_left: error.attempts_left } : {}),
      ...(error.locked_until ? { locked_until: error.locked_until } : {}),
    });
  }
  return fail(res, error, fallback);
}

/** A list sent as an array (JSON), as a JSON string (multipart form) or comma separated. */
function listFrom(raw) {
  if (Array.isArray(raw)) return raw;
  const text = String(raw || '').trim();
  if (text.startsWith('[')) {
    try { const parsed = JSON.parse(text); if (Array.isArray(parsed)) return parsed; } catch { /* fall through */ }
  }
  return text.split(',');
}

/** The classes a teacher teaches: valid codes only, in school order, no repeats. */
function parseClasses(raw) {
  const list = listFrom(raw);
  const codes = new Set(list.map((code) => normalizeClassLevelCode(code)).filter((code) => code && !isBannedClassCode(code)));
  return CLASS_LEVEL_CODES.filter((code) => codes.has(code)).slice(0, MAX_CLASSES);
}

/** The subjects a teacher teaches: slugs such as "mathematics". */
function parseSubjects(raw) {
  const list = listFrom(raw);
  return [...new Set(list.map((item) => clean(item, 60).toLowerCase()).filter((item) => /^[a-z0-9_]+$/.test(item)))].slice(0, MAX_SUBJECTS);
}

/**
 * The class a teacher is looking at. Teachers an admin made before sign-up
 * existed may have no profile yet; give them one on the class asked for.
 */
async function viewingProfile(userId, classLevel) {
  const profile = await AcademicProfile.findOne({ where: { user_id: userId } });
  if (profile) {
    if (profile.class_level !== classLevel) {
      await profile.update({ class_level: classLevel, level_group: getLevelGroup(classLevel), pathway_id: null });
    }
    return profile;
  }
  return AcademicProfile.create({
    user_id: userId,
    class_level: classLevel,
    level_group: getLevelGroup(classLevel),
    academic_year: getAcademicYearLabel(),
    term: ACADEMIC_TERMS[0],
    status: ACADEMIC_PROFILE_STATUSES.ACTIVE,
    auto_progression: false,
    pathway_id: null,
    is_stem_school: false,
    metadata: {},
  });
}

class TeacherController {
  /**
   * POST /auth/teacher/register
   * { full_name, phone, pin, school_name, classes[], subjects[] }, as JSON, or
   * multipart with an "avatar" photo (lists then come as JSON strings).
   */
  async register(req, res) {
    try {
      const body = req.body || {};
      const fullName = clean(body.full_name, 120);
      const schoolName = clean(body.school_name, 160);
      const pin = String(body.pin ?? '');
      const classes = parseClasses(body.classes);
      const subjects = parseSubjects(body.subjects);

      if (fullName.length < 2) throw new HttpError(400, 'Enter your full name.', 'NAME_REQUIRED');
      const phone = access.normalizeGhanaPhone(body.phone);
      if (!phone) throw new HttpError(400, 'Enter your mobile number, like 024 123 4567.', 'PHONE_INVALID');
      const pinProblem = access.pinProblem(pin);
      if (pinProblem) throw new HttpError(400, pinProblem, 'PIN_INVALID');
      if (schoolName.length < 2) throw new HttpError(400, 'Enter the school you teach at.', 'SCHOOL_REQUIRED');
      if (!classes.length) throw new HttpError(400, 'Choose at least one class you teach.', 'CLASSES_REQUIRED');

      const existing = await User.findOne({ where: { phone_number: phone }, attributes: ['id'] });
      if (existing) throw new HttpError(409, 'That phone number already has an account. Sign in instead.', 'CONTACT_TAKEN');
      const pinHash = await access.hashPin(pin);
      const rescueCode = newRescueCode();

      let created;
      await models.sequelize.transaction(async (transaction) => {
        created = await User.create({
          email: authController.resolveIdentityContact(phone).email,
          phone_number: phone,
          email_verified: false,
          phone_verified: false,
          // The rescue code; hashed by the model's beforeCreate hook.
          password_hash: normalizeRescueCode(rescueCode),
          password_set: false,
          pin_hash: pinHash,
          sign_in_method: 'teacher',
          full_name: fullName,
          role: 'lecturer',
          avatar_url: req.file ? getAvatarUrl(req.file) : null,
          profile_complete: true,
          last_active_at: new Date(),
          session_token: crypto.randomUUID(),
          preferences: {
            learner_identity: { account_type: 'teacher' },
            registration_identity: { primary_channel: 'phone', registered_as: 'teacher' },
            teacher: { classes, subjects },
          },
        }, { transaction });

        // The class the teacher is looking at; it starts on the first class they teach.
        await AcademicProfile.create({
          user_id: created.id,
          class_level: classes[0],
          level_group: getLevelGroup(classes[0]),
          academic_year: getAcademicYearLabel(),
          term: ACADEMIC_TERMS[0],
          status: ACADEMIC_PROFILE_STATUSES.ACTIVE,
          auto_progression: false,
          pathway_id: null,
          is_stem_school: false,
          metadata: { school_name: schoolName },
        }, { transaction });

        await UserProgress.create({ user_id: created.id, xp: 0, level: 1, streak: 0, last_activity_date: new Date() }, { transaction });
      });

      await authController.assignDefaultFreePlan(created.id);
      const user = await User.findByPk(created.id);
      const session = await teacherSession(req, user, 'teacher_register');
      return res.status(201).json({ ...session, rescue_code: rescueCode });
    } catch (error) {
      return fail(res, error, 'We could not create your teacher account. Please try again.');
    }
  }

  /** POST /auth/teacher/login { phone, pin } */
  async login(req, res) {
    try {
      const phone = access.normalizeGhanaPhone(req.body?.phone);
      if (!phone) throw new HttpError(400, 'Enter your mobile number, like 024 123 4567.', 'PHONE_INVALID');
      const user = await access.findTeacherByPhone(phone);
      if (!user) {
        throw new HttpError(404, 'No teacher account uses that number. Check it, or create one.', 'NO_TEACHER');
      }
      if (user.account_status && user.account_status !== 'active') {
        throw new HttpError(403, 'This account is not active. Contact support.', 'ACCOUNT_INACTIVE');
      }
      try {
        await access.verifyPin(user, req.body?.pin);
      } catch (error) {
        // The learner message says to ask a parent; teachers just wait.
        if (error.code === 'PIN_LOCKED') error.message = 'Too many wrong PINs. Wait 15 minutes, then try again.';
        throw error;
      }
      return res.json(await teacherSession(req, user, 'teacher_pin'));
    } catch (error) {
      return failWithDetails(res, error, 'We could not sign you in. Please try again.');
    }
  }

  /**
   * POST /auth/teacher/rescue { phone, rescue_code, new_pin }
   * Forgot the PIN: the rescue code sets a new one, signs in, and is replaced.
   */
  async rescue(req, res) {
    try {
      const phone = access.normalizeGhanaPhone(req.body?.phone);
      if (!phone) throw new HttpError(400, 'Enter your mobile number, like 024 123 4567.', 'PHONE_INVALID');
      const code = normalizeRescueCode(req.body?.rescue_code);
      if (code.length !== 10) throw new HttpError(400, 'A rescue code has 10 letters and numbers, like 7KQ2M-X9PRD.', 'RESCUE_CODE_INVALID');
      const problem = access.pinProblem(req.body?.new_pin);
      if (problem) throw new HttpError(400, problem, 'PIN_INVALID');

      const user = await User.findOne({ where: { phone_number: phone, sign_in_method: 'teacher' } });
      // One reply for an unknown number and a wrong code.
      const wrong = new HttpError(401, 'That phone number and rescue code do not match. Check both and try again.', 'RESCUE_FAILED');
      if (!user || user.role !== 'lecturer' || !user.password_hash) throw wrong;
      if (!(await user.verifyPassword(code))) throw wrong;
      if (user.account_status && user.account_status !== 'active') {
        throw new HttpError(403, 'This account is not active. Contact support.', 'ACCOUNT_INACTIVE');
      }

      await access.setPin(user, req.body.new_pin);
      const rescueCode = newRescueCode();
      await user.update({ password_hash: normalizeRescueCode(rescueCode) });
      return res.json({ ...(await teacherSession(req, user, 'teacher_rescue')), rescue_code: rescueCode });
    } catch (error) {
      return failWithDetails(res, error, 'We could not reset your PIN. Please try again.');
    }
  }

  /** POST /me/teacher/rescue-code { pin }: a fresh rescue code (the old one stops working). */
  async newRescue(req, res) {
    try {
      const user = await User.findByPk(req.user.id);
      if (!user || user.role !== 'lecturer' || user.sign_in_method !== 'teacher') {
        throw new HttpError(403, 'Only teachers who sign in with a PIN have a rescue code.', 'NOT_A_TEACHER');
      }
      try {
        await access.verifyPin(user, req.body?.pin);
      } catch (error) {
        // A wrong PIN here is not a lost session: 401 would sign them out.
        if (error.status === 401) error.status = 400;
        if (error.code === 'PIN_LOCKED') error.message = 'Too many wrong PINs. Wait 15 minutes, then try again.';
        throw error;
      }
      const rescueCode = newRescueCode();
      await user.update({ password_hash: normalizeRescueCode(rescueCode) });
      return res.json({ success: true, data: { rescue_code: rescueCode } });
    } catch (error) {
      return failWithDetails(res, error);
    }
  }

  /** PUT /me/teacher { classes[], subjects[] }: change what a teacher teaches. */
  async updateTeaching(req, res) {
    try {
      const user = await User.findByPk(req.user.id);
      if (!user || (user.role !== 'lecturer' && !isSuperAdmin(user))) throw new HttpError(403, 'Only teachers and full admins can do this.', 'NOT_A_TEACHER');
      const classes = parseClasses(req.body?.classes);
      const subjects = parseSubjects(req.body?.subjects);
      if (!classes.length) throw new HttpError(400, 'Choose at least one class you teach.', 'CLASSES_REQUIRED');

      const preferences = { ...(user.preferences || {}), teacher: { classes, subjects } };
      await user.update({ preferences });

      // Keep the class being viewed among the classes taught.
      const profile = await AcademicProfile.findOne({ where: { user_id: user.id } });
      if (!profile || !classes.includes(profile.class_level)) await viewingProfile(user.id, classes[0]);
      return res.json({ success: true, data: { classes, subjects } });
    } catch (error) {
      return fail(res, error);
    }
  }

  /** PUT /me/teacher/class { class_level }: the class a teacher is looking at. */
  async viewClass(req, res) {
    try {
      const user = await User.findByPk(req.user.id);
      if (!user || (user.role !== 'lecturer' && !isSuperAdmin(user))) throw new HttpError(403, 'Only teachers and full admins can do this.', 'NOT_A_TEACHER');
      const classLevel = normalizeClassLevelCode(req.body?.class_level);
      if (!classLevel || isBannedClassCode(classLevel)) throw new HttpError(400, 'Choose a class.', 'CLASS_REQUIRED');

      await viewingProfile(user.id, classLevel);
      return res.json({ success: true, data: { class_level: classLevel } });
    } catch (error) {
      return fail(res, error);
    }
  }
}

module.exports = new TeacherController();
module.exports.parseClasses = parseClasses;
module.exports.parseSubjects = parseSubjects;
module.exports.newRescueCode = newRescueCode;
module.exports.normalizeRescueCode = normalizeRescueCode;
