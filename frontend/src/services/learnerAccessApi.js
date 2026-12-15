// Learner access endpoints (backend routes/access.js): how students get in
// without email or Google. Teachers' phone + PIN endpoints (/auth/teacher/*)
// go through the same helper, so every sign-in screen gets the same errors. Errors are thrown with the server's `code` so
// screens can react (PIN_INCORRECT, PIN_LOCKED, CODE_INCORRECT, ...).
import { API_BASE_URL } from './api';
import { getDeviceId, deviceLabel } from '../utils/deviceAccounts';
import { readReferralCode } from '../utils/referral';
import { haptic } from '../platform';

export class AccessError extends Error {
  constructor(body, status) {
    super(body?.error || 'Something went wrong. Please try again.');
    this.status = status;
    this.code = body?.code || null;
    this.attemptsLeft = body?.attempts_left;
    this.lockedUntil = body?.locked_until || null;
    this.resendIn = body?.resend_in;
  }
}

async function call(path, body, { form = false, base = '/access' } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${base}${path}`, {
      method: 'POST',
      // No Authorization: these endpoints are how a learner gets a session.
      headers: form ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: form ? body : JSON.stringify(body),
    });
  } catch {
    haptic('warning');
    throw new AccessError({ error: 'No internet connection. Check your data or Wi-Fi and try again.', code: 'OFFLINE' }, 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    // A wrong PIN or code buzzes, so it is felt as well as read.
    haptic('error');
    throw new AccessError(data, response.status);
  }
  return data;
}

const device = () => ({ device_id: getDeviceId(), device_label: deviceLabel() });

/** Fields plus an optional "avatar" photo as multipart; lists go as JSON strings. */
function toForm(fields, photo) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    form.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  });
  if (photo) form.append('avatar', photo, photo.name || 'photo.jpg');
  return form;
}

export const learnerAccessApi = {
  sendCode: (phone, purpose) => call('/phone/send', { phone, purpose }).then((r) => r.data),
  verifyCode: (phone, purpose, code) => call('/phone/verify', { phone, purpose, code }).then((r) => r.data),

  /** Three free usernames made from the name; `exclude` holds ones already shown. */
  usernames: (name, exclude = []) => call('/usernames', { student_name: name, exclude }).then((r) => r.data.usernames || []),

  /** { available, reason: 'taken' | 'invalid', message } for a username being typed. */
  checkUsername: (username, name) => call('/usernames/check', { username, student_name: name }).then((r) => r.data),

  /** fields: guardian_phone, student_name, school_name, class_level, interests[], guardian_name, contact, payer, username, pin, registered_by; photo: File */
  register: (fields, photo) => call('/register', toForm({ referral_code: readReferralCode(), ...fields, ...device() }, photo), { form: true }),

  accounts: (tokens) => call('/devices/accounts', { tokens }).then((r) => r.data.accounts),
  unlock: (deviceToken, { pin, newPin } = {}) => call('/devices/unlock', { device_token: deviceToken, pin, new_pin: newPin }),
  forget: (deviceToken) => call('/devices/forget', { device_token: deviceToken }).catch(() => null),
  signIn: (learnerId, pin) => call('/sign-in', { learner_id: learnerId, pin, ...device() }),
  recover: (proof, userId, { pin, newPin } = {}) => call('/recover', { proof, user_id: userId, pin, new_pin: newPin, ...device() }),

  // Teachers: phone + PIN. Each remembers the teacher on this device.
  // JSON, or multipart when there is a photo.
  teacherRegister: (fields, photo) => (photo
    ? call('/register', toForm({ ...fields, ...device() }, photo), { form: true, base: '/auth/teacher' })
    : call('/register', { ...fields, ...device() }, { base: '/auth/teacher' })),
  teacherSignIn: (phone, pin) => call('/login', { phone, pin, ...device() }, { base: '/auth/teacher' }),
  teacherRescue: (phone, rescueCode, newPin) => call('/rescue', { phone, rescue_code: rescueCode, new_pin: newPin, ...device() }, { base: '/auth/teacher' }),
};

export default learnerAccessApi;
