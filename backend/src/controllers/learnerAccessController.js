// controllers/learnerAccessController.js
//
// Endpoints for students (and parents) getting into Learnda without email:
// registration, remembered-device accounts, Learnda ID + PIN, and the
// parent's phone. Rules live in services/learnerAccess.js.
const crypto = require('crypto');
const models = require('../models');
const access = require('../services/learnerAccess');
const authController = require('./authController');
const { getAvatarUrl } = require('../config/upload');
const {
  ACADEMIC_TERMS,
  ACADEMIC_PROFILE_STATUSES,
  LEVEL_GROUPS,
  normalizeClassLevelCode,
  isBannedClassCode,
  getLevelGroup,
  getAcademicYearLabel,
} = require('../config/educationStructure');

const { User, AcademicProfile, UserProgress } = models;
const { httpError } = access;

const MAX_CHILDREN_PER_PHONE = 8;
const MAX_INTERESTS = 10;

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Sends `error` as JSON: known errors with their status and code, others as 500. */
function fail(res, error, fallback = 'Something went wrong. Please try again.') {
  if (error.status && error.status < 500) {
    const { status, message, code, attempts_left: attemptsLeft, locked_until: lockedUntil, resend_in: resendIn } = error;
    return res.status(status).json({
      success: false,
      error: message,
      code: code || null,
      ...(attemptsLeft !== undefined ? { attempts_left: attemptsLeft } : {}),
      ...(lockedUntil ? { locked_until: lockedUntil } : {}),
      ...(resendIn !== undefined ? { resend_in: resendIn } : {}),
    });
  }
  if (error.status === 503 || error.status === 502) {
    return res.status(error.status).json({ success: false, error: error.message, code: error.code || null });
  }
  console.error('Learner access error:', error);
  return res.status(500).json({ success: false, error: fallback });
}

const deviceInfo = (body = {}) => ({
  deviceId: clean(body.device_id, 64) || null,
  label: clean(body.device_label, 120) || null,
});

async function loadProfile(user) {
  return AcademicProfile.findOne({ where: { user_id: user.id } });
}

/** Signs `user` in on this device and returns the session plus the device's account card. */
async function deviceSession(req, user, credential, token) {
  await credential.update({ last_used_at: new Date() });
  await user.update({ last_active_at: new Date() });
  const auth = await authController.buildAuthResponse(user, req, { method: 'learner_device' }, { deviceCredentialId: credential.id });
  const profile = await loadProfile(user);
  return { ...auth, device_account: { token, ...access.accountCard(user, profile) } };
}

/** Who will pay for a plan, as asked at sign-up. */
const PAYERS = ['self', 'parent', 'not_sure'];

function parseInterests(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch { list = raw.split(','); }
  }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((i) => clean(i, 40)).filter(Boolean))].slice(0, MAX_INTERESTS);
}

class LearnerAccessController {
  /** POST /access/phone/send { phone, purpose: "register" | "recover" } */
  async sendCode(req, res) {
    try {
      const result = await access.sendPhoneCode(req.body?.phone, req.body?.purpose);
      return res.json({ success: true, data: { masked_phone: result.masked_phone, resend_in: result.resend_in, expires_in: result.expires_in, code_required: result.code_required !== false } });
    } catch (error) {
      return fail(res, error);
    }
  }

  /**
   * POST /access/phone/verify { phone, purpose, code }
   * Returns a proof token. For "recover" it also lists the children
   * registered with that phone, so the right one can be picked.
   */
  async verifyCode(req, res) {
    try {
      const { phone, proof, codeFree } = await access.verifyPhoneCode(req.body?.phone, req.body?.purpose, req.body?.code);
      // code_free: the phone was taken as typed, without a text-message code.
      const data = { phone, proof, masked_phone: access.maskPhone(phone), code_free: Boolean(codeFree) };
      if (req.body?.purpose === 'recover') {
        const children = await User.findAll({
          where: { guardian_phone: phone, sign_in_method: 'device', account_status: 'active' },
          order: [['created_at', 'ASC']],
        });
        const profiles = await AcademicProfile.findAll({ where: { user_id: children.map((c) => c.id) } });
        const byUser = new Map(profiles.map((p) => [p.user_id, p]));
        data.accounts = children.map((child) => access.accountCard(child, byUser.get(child.id)));
        // The Parent / Teacher tab asks one number for both; a teacher goes on to their PIN.
        data.has_teacher = Boolean(await access.findTeacherByPhone(phone));
      }
      return res.json({ success: true, data });
    } catch (error) {
      return fail(res, error);
    }
  }

  /**
   * POST /access/usernames { student_name, exclude?: [...] }
   * Three free usernames made from the name; `exclude` asks for new ones.
   */
  async usernames(req, res) {
    try {
      const name = clean(req.body?.student_name, 80);
      if (name.length < 2) throw httpError(400, "Enter the student's name.", 'NAME_REQUIRED');
      const exclude = Array.isArray(req.body?.exclude) ? req.body.exclude.slice(0, 200).map((id) => clean(id, 16)) : [];
      return res.json({ success: true, data: { usernames: await access.suggestUsernames(name, { exclude }) } });
    } catch (error) {
      return fail(res, error);
    }
  }

  /** POST /access/usernames/check { username, student_name }: is this one free? */
  async checkUsername(req, res) {
    try {
      return res.json({ success: true, data: await access.checkUsername(clean(req.body?.student_name, 80), clean(req.body?.username, 32)) });
    } catch (error) {
      return fail(res, error);
    }
  }

  /**
   * POST /access/register (multipart; "avatar" is the photo)
   * { proof, student_name, school_name, class_level, interests, guardian_name,
   *   username (Class 4+), pin (Class 4+), registered_by: "student" | "parent",
   *   contact: "own" | "parent" (whose phone it is; a student may give their own),
   *   payer: "self" | "parent" | "not_sure", device_id, device_label }
   */
  async register(req, res) {
    let createdUser = null; // set inside the transaction
    try {
      const body = req.body || {};
      // Registration no longer texts a code: the parent's number is taken as
      // typed (it must be a Ghana mobile number). A proof from the old SMS
      // step is still accepted, for apps that have not updated yet. Signing in
      // with the parent's phone on a new device still needs the SMS code.
      let guardianPhone;
      if (body.proof) {
        guardianPhone = await access.phoneFromProof(body.proof, 'register');
      } else {
        guardianPhone = access.normalizeGhanaPhone(body.guardian_phone);
        if (!guardianPhone) throw httpError(400, "Enter the parent's mobile number, like 024 123 4567.", 'PHONE_INVALID');
      }

      const studentName = clean(body.student_name, 80);
      const byParent = body.registered_by === 'parent';
      // A student may give their own phone; then there is no parent's name to ask for.
      const ownContact = !byParent && body.contact === 'own';
      const guardianName = ownContact ? '' : clean(body.guardian_name, 80);
      const payer = byParent ? 'parent' : (PAYERS.includes(body.payer) ? body.payer : 'not_sure');
      const schoolName = clean(body.school_name, 160);
      const classLevel = normalizeClassLevelCode(body.class_level);
      const interests = parseInterests(body.interests);

      if (studentName.length < 2) throw httpError(400, "Enter the student's name.", 'NAME_REQUIRED');
      if (!ownContact && guardianName.length < 2) throw httpError(400, "Enter the parent's name.", 'GUARDIAN_REQUIRED');
      if (schoolName.length < 2) throw httpError(400, "Enter the student's school.", 'SCHOOL_REQUIRED');
      if (!classLevel || isBannedClassCode?.(classLevel)) throw httpError(400, 'Choose the class.', 'CLASS_REQUIRED');

      const needsPin = access.classNeedsPin(classLevel);
      if (needsPin) {
        const problem = access.pinProblem(body.pin);
        if (problem) throw httpError(400, problem, 'PIN_INVALID');
      }

      const siblings = await User.count({ where: { guardian_phone: guardianPhone, sign_in_method: 'device' } });
      if (siblings >= MAX_CHILDREN_PER_PHONE) {
        throw httpError(409, 'This phone already has the most children we allow. Contact Learnda for help.', 'TOO_MANY_CHILDREN');
      }

      // Younger learners, and apps from before usernames, get one picked for them.
      const learnerId = needsPin && body.username
        ? await access.chosenUsername(studentName, body.username)
        : await access.createLearnerId(studentName);
      // Came through a friend's invite link: credit the friend (a superhero).
      const referralCode = clean(body.referral_code, 40);
      const referrer = referralCode
        ? await User.findOne({ where: { invite_code: referralCode }, attributes: ['id'] })
        : null;
      const levelGroup = getLevelGroup(classLevel);

      await models.sequelize.transaction(async (transaction) => {
        createdUser = await User.create({
          // Email stays required in the schema; learners get an unusable placeholder.
          email: `learner.${crypto.randomUUID()}@auth.learnda.app`,
          // Never used to sign in (sign_in_method "device"); hashed by the model hook.
          password_hash: crypto.randomBytes(32).toString('hex'),
          password_set: false,
          sign_in_method: 'device',
          full_name: studentName,
          role: 'student',
          avatar_url: req.file ? getAvatarUrl(req.file) : null,
          learner_id: learnerId,
          pin_hash: needsPin ? await access.hashPin(body.pin) : null,
          guardian_name: guardianName || null,
          guardian_phone: guardianPhone,
          interests,
          profile_complete: true,
          last_active_at: new Date(),
          session_token: crypto.randomUUID(),
          referral_code: referrer ? referralCode : null,
          referred_by_user_id: referrer?.id || null,
          preferences: {
            learner_identity: { account_type: 'learner', learner_name: studentName },
            registration_identity: {
              primary_channel: 'learner_access',
              registered_by: byParent ? 'parent' : 'student',
              contact: ownContact ? 'own' : 'parent',
            },
            // Who will pay for a plan, asked at sign-up: whom to talk to about upgrades.
            billing: { payer },
          },
        }, { transaction });

        await AcademicProfile.create({
          user_id: createdUser.id,
          class_level: classLevel,
          level_group: levelGroup,
          academic_year: getAcademicYearLabel(),
          term: ACADEMIC_TERMS[0],
          status: ACADEMIC_PROFILE_STATUSES.ACTIVE,
          auto_progression: true,
          // SHS pathways are picked later, when the learner first opens subjects.
          pathway_id: null,
          is_stem_school: false,
          metadata: { school_name: schoolName },
        }, { transaction });

        await UserProgress.create({
          user_id: createdUser.id, xp: 0, level: 1, streak: 0, last_activity_date: new Date(),
        }, { transaction });
      });

      await authController.assignDefaultFreePlan(createdUser.id);
      const user = await User.findByPk(createdUser.id);
      const { token, credential } = await access.rememberDevice(user, deviceInfo(body));
      const session = await deviceSession(req, user, credential, token);
      return res.status(201).json({
        ...session,
        learner_id: needsPin ? learnerId : null,
        level_group: levelGroup,
        is_shs: levelGroup === LEVEL_GROUPS.SHS,
      });
    } catch (error) {
      // A failure inside the transaction rolls back the user and profile rows.
      return fail(res, access.isUsernameClash(error) ? access.usernameTaken() : error, 'We could not create the account. Please try again.');
    }
  }

  /**
   * POST /access/devices/accounts { tokens: [...] }
   * Fresh cards for the accounts this device remembers; null where a token
   * no longer works (account removed from the device elsewhere).
   */
  async deviceAccounts(req, res) {
    try {
      const tokens = Array.isArray(req.body?.tokens) ? req.body.tokens.slice(0, 12) : [];
      const accounts = await Promise.all(tokens.map(async (token) => {
        const credential = await access.findDeviceCredential(token);
        if (!credential) return null;
        const user = await User.findByPk(credential.user_id);
        if (!user || user.account_status !== 'active') return null;
        return access.accountCard(user, await loadProfile(user));
      }));
      return res.json({ success: true, data: { accounts } });
    } catch (error) {
      return fail(res, error);
    }
  }

  /**
   * POST /access/devices/unlock { device_token, pin?, new_pin? }
   * Tap-your-photo sign-in. Class 4+ need their PIN; a learner promoted into
   * Class 4 without one sends new_pin to create it.
   */
  async unlock(req, res) {
    try {
      const credential = await access.findDeviceCredential(req.body?.device_token);
      if (!credential) throw httpError(401, 'This account is no longer on this device. Sign in again.', 'DEVICE_FORGOTTEN');
      const user = await User.findByPk(credential.user_id);
      if (!user || user.account_status !== 'active') throw httpError(403, 'This account cannot sign in right now.', 'ACCOUNT_INACTIVE');

      const card = access.accountCard(user, await loadProfile(user));
      if (card.pin_required) {
        if (card.needs_pin_setup) {
          if (!req.body?.new_pin) throw httpError(400, 'Create a 4-number PIN to protect your account.', 'PIN_SETUP_REQUIRED');
          await access.setPin(user, req.body.new_pin);
        } else {
          if (!req.body?.pin) throw httpError(400, 'Enter your PIN.', 'PIN_REQUIRED');
          await access.verifyPin(user, req.body.pin);
        }
      }
      return res.json(await deviceSession(req, user, credential, req.body.device_token));
    } catch (error) {
      return fail(res, error);
    }
  }

  /** POST /access/sign-in { learner_id, pin, device_id, device_label } — a new device, Class 4+. */
  async signIn(req, res) {
    try {
      const learnerId = access.normalizeLearnerId(req.body?.learner_id);
      // The same reply for an unknown ID and a wrong PIN, so IDs cannot be probed.
      const notFound = httpError(401, 'That Learnda username or PIN is not right.', 'SIGN_IN_FAILED');
      if (!access.isLearnerId(learnerId)) throw notFound;
      const user = await User.findOne({ where: { learner_id: learnerId, sign_in_method: 'device' } });
      if (!user || !user.pin_hash) throw notFound;
      if (user.account_status !== 'active') throw httpError(403, 'This account cannot sign in right now.', 'ACCOUNT_INACTIVE');
      if (user.role !== 'admin' && !access.classNeedsPin((await loadProfile(user))?.class_level)) throw notFound;

      try {
        await access.verifyPin(user, req.body?.pin);
      } catch (error) {
        // No "attempts left" here: it would reveal that the ID exists.
        if (error.code === 'PIN_INCORRECT') throw notFound;
        throw error;
      }
      const { token, credential } = await access.rememberDevice(user, deviceInfo(req.body));
      return res.json(await deviceSession(req, user, credential, token));
    } catch (error) {
      return fail(res, error);
    }
  }

  /**
   * POST /access/recover { proof, user_id, pin?, new_pin?, device_id, device_label }
   * After the parent's phone is verified: open one of their children on this
   * device. Class 4+ enter their PIN, or the parent sets a new one.
   */
  async recover(req, res) {
    try {
      const phone = await access.phoneFromProof(req.body?.proof, req.body?.new_pin ? 'reset_pin' : 'recover');
      const user = await User.findOne({ where: { id: String(req.body?.user_id || ''), guardian_phone: phone, sign_in_method: 'device' } });
      if (!user) throw httpError(404, 'That account was not found for this phone.', 'NOT_FOUND');
      if (user.account_status !== 'active') throw httpError(403, 'This account cannot sign in right now.', 'ACCOUNT_INACTIVE');

      const card = access.accountCard(user, await loadProfile(user));
      if (card.pin_required) {
        if (req.body?.new_pin) {
          await access.setPin(user, req.body.new_pin); // the parent's phone authorises a reset
        } else if (req.body?.pin && user.pin_hash) {
          await access.verifyPin(user, req.body.pin);
        } else {
          throw httpError(400, card.needs_pin_setup ? 'Create a 4-number PIN.' : 'Enter the PIN, or make a new one.', card.needs_pin_setup ? 'PIN_SETUP_REQUIRED' : 'PIN_REQUIRED');
        }
      }
      const { token, credential } = await access.rememberDevice(user, deviceInfo(req.body));
      return res.json(await deviceSession(req, user, credential, token));
    } catch (error) {
      return fail(res, error);
    }
  }

  /** POST /access/devices/forget { device_token } — remove the account from this device. */
  async forget(req, res) {
    try {
      const credential = await access.findDeviceCredential(req.body?.device_token);
      if (credential) await credential.update({ revoked_at: new Date() });
      return res.json({ success: true });
    } catch (error) {
      return fail(res, error);
    }
  }
}

module.exports = new LearnerAccessController();
