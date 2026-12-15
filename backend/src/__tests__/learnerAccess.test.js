// Learner access end to end: register (parent phone + SMS), remembered
// devices, PINs from Class 4, Learnda ID sign-in, recovery through the
// parent's phone, and several devices signed in at once. The models run
// against in-memory tables so no database is touched.
const request = require('supertest');
const { Op } = require('sequelize');

jest.mock('../models', () => ({ ...jest.requireActual('../models'), connectAndSync: jest.fn() }));

const db = require('../models');
const app = require('../app');
const logger = require('../config/logger');
const authController = require('../controllers/authController');
const smsService = require('../services/smsService');

// ---------------------------------------------------------------- in-memory models

let tables;
let nextId;

function matches(row, where = {}) {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (Array.isArray(cond)) return cond.map(String).includes(String(value));
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if (Op.gt in cond) return value != null && new Date(value) > new Date(cond[Op.gt]);
      return false;
    }
    if (cond === null) return value === null || value === undefined;
    return String(value) === String(cond);
  });
}

function wrap(name, row) {
  Object.defineProperty(row, 'update', {
    enumerable: false,
    value: async (patch) => { Object.assign(row, patch); return row; },
  });
  Object.defineProperty(row, 'get', { enumerable: false, value: () => ({ ...row }) });
  return row;
}

function fakeModel(name, defaults = {}) {
  const model = db[name];
  const rows = () => tables[name];
  jest.spyOn(model, 'create').mockImplementation(async (values) => {
    const row = wrap(name, { id: `${name}-${nextId += 1}`, created_at: new Date(Date.now() + nextId), ...defaults, ...values });
    if (name === 'User' && row.password_hash) row.password_hash = `hashed:${row.password_hash}`;
    rows().push(row);
    return row;
  });
  jest.spyOn(model, 'findOne').mockImplementation(async ({ where, order } = {}) => {
    const found = rows().filter((r) => matches(r, where));
    if (order) found.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return found[0] || null;
  });
  jest.spyOn(model, 'findAll').mockImplementation(async ({ where } = {}) => rows().filter((r) => matches(r, where)));
  jest.spyOn(model, 'findByPk').mockImplementation(async (id) => rows().find((r) => String(r.id) === String(id)) || null);
  jest.spyOn(model, 'count').mockImplementation(async ({ where } = {}) => rows().filter((r) => matches(r, where)).length);
}

beforeEach(() => {
  tables = { User: [], AcademicProfile: [], UserProgress: [], DeviceCredential: [], PhoneVerification: [] };
  nextId = 0;
  jest.spyOn(app, 'init').mockResolvedValue();
  jest.spyOn(logger, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  fakeModel('User', { account_status: 'active', sign_in_method: 'password', pin_failed_attempts: 0, pin_locked_until: null, pin_hash: null });
  fakeModel('AcademicProfile');
  fakeModel('UserProgress');
  fakeModel('DeviceCredential', { revoked_at: null });
  fakeModel('PhoneVerification', { attempts: 0, verified_at: null });
  // Subscription lookups etc. in the real middleware: none for these users.
  jest.spyOn(db.sequelize, 'transaction').mockImplementation(async (fn) => fn({}));
  jest.spyOn(authController, 'assignDefaultFreePlan').mockResolvedValue(null);
  jest.spyOn(authController, 'loadAuthContext').mockResolvedValue({
    onboarding: { profile_complete: true, password_set: true, onboarding_step: 'DONE', next_step: 'DONE' },
    subscription: null, progress: null, billingIntent: null,
  });
  jest.spyOn(authController, 'recordAuthSession').mockResolvedValue(null);
  jest.spyOn(smsService, 'isConfigured').mockReturnValue(true);
  jest.spyOn(smsService, 'sendOtpSms').mockImplementation(async (phone, code) => { sentCodes.push({ phone, code }); return { success: true }; });
  sentCodes = [];
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => db.sequelize.close());

let sentCodes = [];

// Each test comes from its own network, so the per-IP rate limits (which
// these tests also exercise) do not carry over between tests.
let testIp = 0;
beforeEach(() => { testIp += 1; });
const api = {
  post: (url) => request(app).post(url).set('X-Forwarded-For', `10.0.0.${testIp}`),
  get: (url) => request(app).get(url).set('X-Forwarded-For', `10.0.0.${testIp}`),
};
const lastCode = () => sentCodes[sentCodes.length - 1].code;
const age = (ms) => tables.PhoneVerification.forEach((r) => { r.created_at = new Date(Date.now() - ms); });

// The SMS bypass is on outside production; these tests exercise real codes.
const config = require('../config/env');

beforeEach(() => { jest.replaceProperty(config.features, 'disableRegistrationOtpVerification', false); });

async function verifiedPhone(purpose, phone = '024 123 4567') {
  const sent = await api.post('/access/phone/send').send({ phone, purpose });
  expect(sent.status).toBe(200);
  const verified = await api.post('/access/phone/verify').send({ phone, purpose, code: lastCode() });
  expect(verified.status).toBe(200);
  age(60000); // let the next code be sent without waiting
  return verified.body.data;
}

const registerChild = (proof, fields = {}) => api.post('/access/register')
  .field('proof', proof)
  .field('student_name', fields.student_name || 'Ama Mensah')
  .field('school_name', 'Morning Star Basic')
  .field('class_level', fields.class_level || 'B5')
  .field('interests', JSON.stringify(['Football', 'Drawing']))
  .field('guardian_name', 'Akosua Mensah')
  .field('registered_by', 'parent')
  .field('device_id', 'phone-1')
  .field('pin', fields.pin ?? '2580');

describe('registration', () => {
  const usernames = (body) => api.post('/access/usernames').send(body);

  it('suggests three short, easy usernames made from the name, and new ones on request', async () => {
    const first = await usernames({ student_name: 'Kwame Asante Boateng' });
    expect(first.status).toBe(200);
    const ideas = first.body.data.usernames;
    expect(new Set(ideas).size).toBe(3);
    ideas.forEach((id) => expect(id).toMatch(/^kwa(?=.{1,3}$)[a-z]*[2-9]{0,2}$/));
    expect(ideas[0]).toBe('kwame');

    const more = (await usernames({ student_name: 'Kwame Asante Boateng', exclude: ideas })).body.data.usernames;
    expect(more).toHaveLength(3);
    expect(more.some((id) => ideas.includes(id))).toBe(false);
    expect((await usernames({ student_name: ' ' })).body.code).toBe('NAME_REQUIRED');
  });

  it('registers with the chosen username, and refuses a taken or unsuitable one', async () => {
    const { proof } = await verifiedPhone('register');
    const first = await registerChild(proof, { student_name: 'Kwame Boateng' }).field('username', 'Kwabo');
    expect(first.status).toBe(201);
    expect(first.body.learner_id).toBe('kwabo');

    const taken = await registerChild(proof, { student_name: 'Kwame Boateng' }).field('username', 'kwabo');
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('USERNAME_TAKEN');
    expect((await usernames({ student_name: 'Kwame Boateng' })).body.data.usernames).not.toContain('kwabo');
    const invented = await registerChild(proof, { student_name: 'Kwame Boateng' }).field('username', 'teacher');
    expect(invented.body.code).toBe('USERNAME_INVALID');
    expect(tables.User).toHaveLength(1);

    const signedIn = await api.post('/access/sign-in').send({ learner_id: ' KWABO ', pin: '2580' });
    expect(signedIn.status).toBe(200);
  });

  it('answers "taken" when two learners pick the same username at the same moment', async () => {
    const { proof } = await verifiedPhone('register');
    db.User.create.mockRejectedValueOnce(Object.assign(new Error('dup'), { name: 'SequelizeUniqueConstraintError', fields: { learner_id: 'kwabo' } }));
    const res = await registerChild(proof, { student_name: 'Kwame Boateng' }).field('username', 'kwabo');
    expect(res.body.code).toBe('USERNAME_TAKEN');
  });

  it('keeps finding usernames for a name that is nearly used up', async () => {
    const access = require('../services/learnerAccess');
    const ideas = require('../services/usernames').usernameIdeas('Ama Mensah');
    [...ideas.names, ...ideas.words, ...ideas.numbers].forEach((id) => tables.User.push({ learner_id: id }));
    expect(await access.createLearnerId('Ama Mensah')).toMatch(/^ama[2-9]{3}$/);
    ideas.spare.forEach((id) => tables.User.push({ learner_id: id }));
    await expect(access.createLearnerId('Ama Mensah')).rejects.toMatchObject({ status: 409, code: 'LEARNER_ID_FULL' });
  });

  it('accepts new usernames and every older Learnda ID shape', () => {
    const access = require('../services/learnerAccess');
    ['kwabo', 'AMA27', 'KA42', 'kab427', 'ama4821'].forEach((id) => expect(access.isLearnerId(id)).toBe(true));
    ['', 'AM0', '1234', 'ama@home', 'a'.repeat(20)].forEach((id) => expect(access.isLearnerId(id)).toBe(false));
  });

  it('never suggests something unkind, whatever the name', () => {
    const { usernameIdeas } = require('../services/usernames');
    const ideas = usernameIdeas('Shitu Assan');
    [...ideas.names, ...ideas.words].forEach((id) => expect(id).not.toMatch(/shi|ass/));
    expect(ideas.numbers.length).toBeGreaterThan(50);
  });

  it('verifies the parent phone by SMS, then creates a Class 4+ learner with an ID and PIN', async () => {
    const { proof } = await verifiedPhone('register');
    expect(sentCodes[0].phone).toBe('+233241234567');

    const res = await registerChild(proof);
    expect(res.status).toBe(201);
    expect(res.body.learner_id).toMatch(/^ama[a-z2-9]{2,3}$/);
    expect(res.body.device_account).toMatchObject({ name: 'Ama Mensah', class_level: 'B5', pin_required: true, needs_pin_setup: false });
    expect(res.body.token).toBeTruthy();

    const user = tables.User[0];
    expect(user).toMatchObject({ sign_in_method: 'device', guardian_phone: '+233241234567', guardian_name: 'Akosua Mensah', interests: ['Football', 'Drawing'] });
    expect(user.pin_hash).not.toBe('2580');
    expect(tables.AcademicProfile[0].metadata.school_name).toBe('Morning Star Basic');
    expect(JSON.stringify(res.body)).not.toContain(user.pin_hash);
  });

  it("lets a student give their own phone, with no parent's name, and asks who will pay", async () => {
    const res = await api.post('/access/register')
      .field('guardian_phone', '024 765 4321')
      .field('student_name', 'Yaw Darko')
      .field('school_name', 'Morning Star Basic')
      .field('class_level', 'JHS2')
      .field('interests', JSON.stringify(['Football']))
      .field('registered_by', 'student')
      .field('contact', 'own')
      .field('payer', 'self')
      .field('device_id', 'phone-1')
      .field('pin', '2580');
    expect(res.status).toBe(201);
    const user = tables.User[0];
    expect(user).toMatchObject({ guardian_phone: '+233247654321', guardian_name: null });
    expect(user.preferences.registration_identity).toMatchObject({ registered_by: 'student', contact: 'own' });
    expect(user.preferences.billing).toEqual({ payer: 'self' });
  });

  it("still needs the parent's name when a student gives a parent's phone", async () => {
    const res = await api.post('/access/register')
      .field('guardian_phone', '024 765 4321')
      .field('student_name', 'Yaw Darko')
      .field('school_name', 'Morning Star Basic')
      .field('class_level', 'JHS2')
      .field('registered_by', 'student')
      .field('contact', 'parent')
      .field('device_id', 'phone-1')
      .field('pin', '2580');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('GUARDIAN_REQUIRED');
  });

  it('records the parent as the payer when a parent registers, whatever else is sent', async () => {
    const { proof } = await verifiedPhone('register');
    const res = await registerChild(proof).field('payer', 'school').field('contact', 'own');
    expect(res.status).toBe(201);
    expect(tables.User[0].guardian_name).toBe('Akosua Mensah');
    expect(tables.User[0].preferences.billing).toEqual({ payer: 'parent' });
  });

  it('gives younger classes no PIN and no ID on screen', async () => {
    const { proof } = await verifiedPhone('register');
    const res = await registerChild(proof, { student_name: 'Kofi', class_level: 'B2', pin: '' });
    expect(res.status).toBe(201);
    expect(res.body.learner_id).toBeNull();
    expect(res.body.device_account).toMatchObject({ pin_required: false });
    expect(tables.User[0].pin_hash).toBeNull();
  });

  it('refuses weak PINs, unverified phones and landlines', async () => {
    const { proof } = await verifiedPhone('register');
    expect((await registerChild(proof, { pin: '1234' })).body.code).toBe('PIN_INVALID');
    expect((await registerChild('not-a-proof')).status).toBe(401);
    expect((await api.post('/access/phone/send').send({ phone: '030 123 4567', purpose: 'register' })).body.code).toBe('PHONE_INVALID');
  });

  it('rejects a wrong SMS code and locks after five tries', async () => {
    await api.post('/access/phone/send').send({ phone: '0241234567', purpose: 'register' });
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const bad = await api.post('/access/phone/verify').send({ phone: '0241234567', purpose: 'register', code: '999999' === lastCode() ? '111111' : '999999' });
      expect(bad.body.code).toBe('CODE_INCORRECT');
    }
    const locked = await api.post('/access/phone/verify').send({ phone: '0241234567', purpose: 'register', code: lastCode() });
    expect(locked.body.code).toBe('CODE_LOCKED');
  });
});

describe('signing in', () => {
  async function registered(fields) {
    const { proof } = await verifiedPhone('register');
    const res = await registerChild(proof, fields);
    return res.body;
  }

  it('unlocks a remembered Class 4+ account only with the right PIN, without locking after repeated misses', async () => {
    const { device_account: account } = await registered();
    expect((await api.post('/access/devices/unlock').send({ device_token: account.token })).body.code).toBe('PIN_REQUIRED');

    const wrong = await api.post('/access/devices/unlock').send({ device_token: account.token, pin: '1111' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.attempts_left).toBeUndefined();

    const ok = await api.post('/access/devices/unlock').send({ device_token: account.token, pin: '2580' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.name).toBe('Ama Mensah');

    for (let i = 0; i < 4; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await api.post('/access/devices/unlock').send({ device_token: account.token, pin: '1111' });
    }
    const locked = await api.post('/access/devices/unlock').send({ device_token: account.token, pin: '1111' });
    expect(locked.status).toBe(401);
    expect((await api.post('/access/devices/unlock').send({ device_token: account.token, pin: '2580' })).status).toBe(200);
  });

  it('opens a remembered younger account with a tap', async () => {
    const { device_account: account } = await registered({ student_name: 'Kofi', class_level: 'B1', pin: '' });
    const res = await api.post('/access/devices/unlock').send({ device_token: account.token });
    expect(res.status).toBe(200);
  });

  it('still signs in with an existing longer Learnda ID', async () => {
    await registered();
    await tables.User[0].update({ learner_id: 'ama4821' });
    const signedIn = await api.post('/access/sign-in').send({ learner_id: 'AMA4821', pin: '2580' });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.device_account.learner_id).toBe('ama4821');
  });

  it('keeps a promoted admin PIN-protected even while viewing a younger class', async () => {
    const { device_account: account, learner_id: id } = await registered();
    await tables.User[0].update({ role: 'admin', is_superadmin: true });
    await tables.AcademicProfile[0].update({ class_level: 'KG1' });
    const cards = await api.post('/access/devices/accounts').send({ tokens: [account.token] });
    expect(cards.body.data.accounts[0]).toMatchObject({ kind: 'admin', pin_required: true, learner_id: id });
    expect((await api.post('/access/devices/unlock').send({ device_token: account.token })).body.code).toBe('PIN_REQUIRED');
    expect((await api.post('/access/sign-in').send({ learner_id: id, pin: '2580' })).status).toBe(200);
  });

  it('asks a learner promoted into Class 4 to create a PIN', async () => {
    const { device_account: account } = await registered({ student_name: 'Kofi', class_level: 'B3', pin: '' });
    tables.AcademicProfile[0].class_level = 'B4';
    expect((await api.post('/access/devices/unlock').send({ device_token: account.token })).body.code).toBe('PIN_SETUP_REQUIRED');
    expect((await api.post('/access/devices/unlock').send({ device_token: account.token, new_pin: '7391' })).status).toBe(200);
  });

  it('signs in on a new device with the Learnda ID and PIN, with one answer for every failure', async () => {
    const { learner_id: id } = await registered();
    const ok = await api.post('/access/sign-in').send({ learner_id: id.toUpperCase(), pin: '2580', device_id: 'school-pc' });
    expect(ok.status).toBe(200);
    expect(tables.DeviceCredential).toHaveLength(2);

    const wrongPin = await api.post('/access/sign-in').send({ learner_id: id, pin: '9999' });
    const unknownId = await api.post('/access/sign-in').send({ learner_id: 'nobody1234', pin: '9999' });
    expect(wrongPin.body).toEqual(unknownId.body);
  });

  it('keeps several devices signed in, and a removed device stops working', async () => {
    const { device_account: first, token: firstSession, learner_id: id } = await registered();
    const second = await api.post('/access/sign-in').send({ learner_id: id, pin: '2580' });

    const me = (bearer) => api.get('/auth/profile').set('Authorization', `Bearer ${bearer}`);
    jest.spyOn(authController, 'getProfile').mockImplementation(async (req, res) => res.json({ ok: req.user.id }));
    expect((await me(firstSession)).status).toBe(200);
    expect((await me(second.body.token)).status).toBe(200);

    await api.post('/access/devices/forget').send({ device_token: first.token });
    const revoked = await me(firstSession);
    expect(revoked.status).toBe(401);
    expect(revoked.body.error).toBe('Session expired');
    expect((await me(second.body.token)).status).toBe(200);
    expect((await api.post('/access/devices/accounts').send({ tokens: [first.token, second.body.device_account.token] })).body.data.accounts[0]).toBeNull();
  });
});

describe('typing a username', () => {
  const check = async (username, name = 'Ama Mensah') => (await api.post('/access/usernames/check').send({ username, student_name: name })).body.data;

  it('says if it is free, taken or not allowed', async () => {
    tables.User.push({ learner_id: 'kwame' });
    expect(await check('Lioness')).toEqual({ available: true });
    expect(await check('KWAME')).toMatchObject({ available: false, reason: 'taken' });
    for (const bad of ['abc', 'averyverylongone', '1234', 'a1b2c', 'admin', 'teacher1', 'fuckyou']) {
      // eslint-disable-next-line no-await-in-loop
      expect(await check(bad)).toMatchObject({ available: false, reason: 'invalid' });
    }
  });

  it("does not block a child's own name", async () => {
    expect(await check('dickson', 'Dickson Mensah')).toEqual({ available: true });
    expect(await check('fatima', 'Fatima Issah')).toEqual({ available: true });
    expect(await check('shitu', 'Shitu Issah')).toEqual({ available: true });
  });

  it('registers with a username the learner typed', async () => {
    const { proof } = await verifiedPhone('register');
    const res = await registerChild(proof).field('username', 'lioness');
    expect(res.body.learner_id).toBe('lioness');
    expect((await api.post('/access/sign-in').send({ learner_id: 'lioness', pin: '2580' })).status).toBe(200);
  });
});

describe('changing to a username', () => {
  it('swaps an older Learnda ID for a suggested username', async () => {
    const { proof } = await verifiedPhone('register');
    const { token } = (await registerChild(proof, { student_name: 'Kwame Boateng' })).body;
    await tables.User[0].update({ learner_id: 'kb42' });
    const change = (username) => request(app).patch('/me/username').set('Authorization', `Bearer ${token}`).send({ username });
    expect((await change('admin')).body.code).toBe('USERNAME_INVALID');
    const ok = await change('kwabo');
    expect(ok.status).toBe(200);
    expect(ok.body.data.learner_id).toBe('kwabo');
    expect((await api.post('/access/sign-in').send({ learner_id: 'kwabo', pin: '2580' })).status).toBe(200);
    expect((await api.post('/access/sign-in').send({ learner_id: 'kb42', pin: '2580' })).status).toBe(401);
  });
});

describe("recovery through the parent's phone", () => {
  afterEach(() => { delete process.env.PHONE_SIGNIN_CODE; });

  it('with the code on: lists the children on the phone and lets a parent reset a forgotten PIN', async () => {
    process.env.PHONE_SIGNIN_CODE = 'true';
    const reg = await verifiedPhone('register');
    await registerChild(reg.proof, { student_name: 'Ama', class_level: 'JHS1' });
    await registerChild(reg.proof, { student_name: 'Kofi', class_level: 'KG2', pin: '' });

    const found = await verifiedPhone('recover');
    expect(found.accounts.map((a) => a.name)).toEqual(['Ama', 'Kofi']);
    const [ama, kofi] = found.accounts;

    expect((await api.post('/access/recover').send({ proof: found.proof, user_id: kofi.user_id })).status).toBe(200);
    expect((await api.post('/access/recover').send({ proof: found.proof, user_id: ama.user_id })).body.code).toBe('PIN_REQUIRED');

    const unverifiedReset = await api.post('/access/recover').send({ proof: found.proof, user_id: ama.user_id, new_pin: '4826' });
    expect(unverifiedReset.status).toBe(401);
    const resetPhone = await verifiedPhone('reset_pin');
    const reset = await api.post('/access/recover').send({ proof: resetPhone.proof, user_id: ama.user_id, new_pin: '4826' });
    expect(reset.status).toBe(200);
    const unlock = await api.post('/access/devices/unlock').send({ device_token: reset.body.device_account.token, pin: '4826' });
    expect(unlock.status).toBe(200);
  });

  it('with no code (the default for now): lists the children straight away, and PINs still work', async () => {
    const reg = await verifiedPhone('register');
    await registerChild(reg.proof, { student_name: 'Ama', class_level: 'JHS1' });
    await registerChild(reg.proof, { student_name: 'Kofi', class_level: 'KG2', pin: '' });
    const textsBefore = sentCodes.length;

    const sent = await api.post('/access/phone/send').send({ phone: '024 123 4567', purpose: 'recover' });
    expect(sent.status).toBe(200);
    expect(sent.body.data.code_required).toBe(false);
    expect(sentCodes.length).toBe(textsBefore); // no text message
    const found = (await api.post('/access/phone/verify').send({ phone: '024 123 4567', purpose: 'recover' })).body.data;
    expect(found.code_free).toBe(true);
    expect(found.accounts.map((a) => a.name)).toEqual(['Ama', 'Kofi']);
    const [ama, kofi] = found.accounts;

    expect((await api.post('/access/recover').send({ proof: found.proof, user_id: kofi.user_id })).status).toBe(200);
    expect((await api.post('/access/recover').send({ proof: found.proof, user_id: ama.user_id })).body.code).toBe('PIN_REQUIRED');
    expect((await api.post('/access/recover').send({ proof: found.proof, user_id: ama.user_id, pin: '9999' })).body.code).toBe('PIN_INCORRECT');
    const unverifiedReset = await api.post('/access/recover').send({ proof: found.proof, user_id: ama.user_id, new_pin: '4826' });
    expect(unverifiedReset.status).toBe(401);
    const resetPhone = await verifiedPhone('reset_pin');
    const reset = await api.post('/access/recover').send({ proof: resetPhone.proof, user_id: ama.user_id, new_pin: '4826' });
    expect(reset.status).toBe(200);
    const unlock = await api.post('/access/devices/unlock').send({ device_token: reset.body.device_account.token, pin: '4826' });
    expect(unlock.status).toBe(200);
  });

  it('requires a reset code from the associated phone, even when registration verification is bypassed', async () => {
    const reg = await verifiedPhone('register');
    const child = await registerChild(reg.proof, { student_name: 'Kwame Asante Boateng' });
    expect(child.body.learner_id).toMatch(/^kwa[a-z2-9]{2,3}$/);
    jest.replaceProperty(config.features, 'disableRegistrationOtpVerification', true);
    const textsBefore = sentCodes.length;
    const other = await verifiedPhone('reset_pin', '0541234567');
    expect(sentCodes.length).toBe(textsBefore + 1);
    const rejected = await api.post('/access/recover').send({ proof: other.proof, user_id: child.body.user.id, new_pin: '4826' });
    expect(rejected.status).toBe(404);
    const expired = await verifiedPhone('reset_pin');
    tables.PhoneVerification.find((row) => row.phone === '+233241234567' && row.purpose === 'reset_pin').proof_expires_at = new Date(0);
    expect((await api.post('/access/recover').send({ proof: expired.proof, user_id: child.body.user.id, new_pin: '4826' })).status).toBe(401);
  });

  it('says when the number belongs to a teacher, without naming them', async () => {
    await db.User.create({ phone_number: '+233241234567', sign_in_method: 'teacher', role: 'lecturer', pin_hash: 'x', full_name: 'Akosua Mensah' });
    const found = (await api.post('/access/phone/verify').send({ phone: '024 123 4567', purpose: 'recover' })).body.data;
    expect(found.has_teacher).toBe(true);
    expect(JSON.stringify(found)).not.toContain('Akosua');
    const none = (await api.post('/access/phone/verify').send({ phone: '054 123 4567', purpose: 'recover' })).body.data;
    expect(none).toMatchObject({ has_teacher: false, accounts: [] });
  });

  it('does not open a child registered to a different phone', async () => {
    const reg = await verifiedPhone('register', '0201112222');
    await registerChild(reg.proof);
    const other = await verifiedPhone('recover', '0541234567');
    expect(other.accounts).toEqual([]);
    const res = await api.post('/access/recover').send({ proof: other.proof, user_id: tables.User[0].id });
    expect(res.status).toBe(404);
  });
});
