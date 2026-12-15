// Teachers: instant sign-up and sign-in with phone and a PIN, the classes
// and subjects they teach, and switching the class they are looking at.
// The models run against in-memory tables so no database is touched.
const request = require('supertest');

jest.mock('../models', () => ({ ...jest.requireActual('../models'), connectAndSync: jest.fn() }));

const db = require('../models');
const app = require('../app');
const logger = require('../config/logger');
const authController = require('../controllers/authController');
const { parseClasses, parseSubjects, newRescueCode, normalizeRescueCode } = require('../controllers/teacherController');

let tables;
let nextId;

const matches = (row, where = {}) => Object.entries(where).every(([key, cond]) => String(row[key]) === String(cond));

// Stands in for the model's bcrypt hook: password_hash is stored "hashed:<value>".
const fakeHash = (value) => (value ? `hashed:${value}` : value);

function wrap(row, name) {
  Object.defineProperty(row, 'update', {
    enumerable: false,
    value: async (patch) => {
      const next = { ...patch };
      if (name === 'User' && 'password_hash' in next) next.password_hash = fakeHash(next.password_hash);
      Object.assign(row, next);
      return row;
    },
  });
  Object.defineProperty(row, 'verifyPassword', { enumerable: false, value: async (value) => row.password_hash === fakeHash(value) });
  Object.defineProperty(row, 'get', { enumerable: false, value: () => ({ ...row }) });
  return row;
}

function fakeModel(name, defaults = {}) {
  const model = db[name];
  const rows = () => tables[name];
  jest.spyOn(model, 'create').mockImplementation(async (values) => {
    const row = wrap({ id: `${name}-${nextId += 1}`, ...defaults, ...values }, name);
    if (name === 'User') row.password_hash = fakeHash(row.password_hash);
    rows().push(row);
    return row;
  });
  jest.spyOn(model, 'findOne').mockImplementation(async ({ where } = {}) => rows().find((r) => matches(r, where)) || null);
  jest.spyOn(model, 'findByPk').mockImplementation(async (id) => rows().find((r) => String(r.id) === String(id)) || null);
}

let testIp = 0;
beforeEach(() => {
  testIp += 1;
  tables = { User: [], AcademicProfile: [], UserProgress: [], DeviceCredential: [] };
  nextId = 0;
  jest.spyOn(app, 'init').mockResolvedValue();
  jest.spyOn(logger, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  fakeModel('User', { account_status: 'active' });
  fakeModel('AcademicProfile');
  fakeModel('UserProgress');
  fakeModel('DeviceCredential', { revoked_at: null });
  jest.spyOn(db.sequelize, 'transaction').mockImplementation(async (fn) => fn({}));
  jest.spyOn(authController, 'assignDefaultFreePlan').mockResolvedValue(null);
  jest.spyOn(authController, 'loadAuthContext').mockResolvedValue({
    onboarding: { profile_complete: true, password_set: true, onboarding_step: 'DONE', next_step: 'DONE' },
    subscription: null, progress: null, billingIntent: null,
  });
  jest.spyOn(authController, 'recordAuthSession').mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => db.sequelize.close());

const post = (url) => request(app).post(url).set('X-Forwarded-For', `10.1.0.${testIp}`);

const teacher = (fields = {}) => post('/auth/teacher/register').send({
  full_name: 'Kofi Asante',
  phone: '024 123 4567',
  pin: '4826',
  school_name: 'Morning Star Basic',
  classes: ['B6', 'B4', 'ZZ9'],
  subjects: ['mathematics', 'Science', 'bad slug!'],
  ...fields,
});

describe('teacher sign-up', () => {
  it('takes the form as multipart too, as sent when a photo comes with it', async () => {
    const res = await post('/auth/teacher/register')
      .field('full_name', 'Efua Owusu')
      .field('phone', '055 123 4567')
      .field('pin', '4826')
      .field('school_name', 'Morning Star Basic')
      .field('classes', JSON.stringify(['JHS1', 'B6']))
      .field('subjects', JSON.stringify(['mathematics']));
    expect(res.status).toBe(201);
    expect(tables.User[0].preferences.teacher).toEqual({ classes: ['B6', 'JHS1'], subjects: ['mathematics'] });
    expect(tables.User[0].avatar_url).toBeNull();
  });

  it('creates a teacher straight away, viewing the first class they teach', async () => {
    const res = await teacher();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();

    const user = tables.User[0];
    expect(user).toMatchObject({ role: 'lecturer', sign_in_method: 'teacher', phone_number: '+233241234567' });
    expect(user.pin_hash).toBeTruthy();
    expect(user.pin_hash).not.toBe('4826');
    // Valid classes in school order; subjects as slugs.
    expect(user.preferences.teacher).toEqual({ classes: ['B4', 'B6'], subjects: ['mathematics', 'science'] });
    expect(tables.AcademicProfile[0]).toMatchObject({ class_level: 'B4', level_group: 'PRIMARY', metadata: { school_name: 'Morning Star Basic' } });
    expect(res.body.user.teacher).toEqual({ classes: ['B4', 'B6'], subjects: ['mathematics', 'science'] });

    // Remembered on this device, always behind the PIN.
    expect(tables.DeviceCredential).toHaveLength(1);
    expect(res.body.device_account).toMatchObject({ kind: 'teacher', pin_required: true, needs_pin_setup: false, name: 'Kofi Asante' });
    expect(res.body.device_account.token).toBeTruthy();

    // A rescue code is shown once; only its hash is kept.
    expect(res.body.rescue_code).toMatch(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    expect(user.password_hash).toBe(`hashed:${normalizeRescueCode(res.body.rescue_code)}`);
    expect(JSON.stringify(res.body.user)).not.toContain(normalizeRescueCode(res.body.rescue_code));
  });

  it('unlocks the remembered card with the PIN only', async () => {
    const res = await teacher();
    const token = res.body.device_account.token;
    const noPin = await post('/access/devices/unlock').send({ device_token: token });
    expect(noPin.status).toBe(400);
    expect(noPin.body.code).toBe('PIN_REQUIRED');
    const ok = await post('/access/devices/unlock').send({ device_token: token, pin: '4826' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.teacher.classes).toEqual(['B4', 'B6']);
  });

  it('resets a forgotten PIN with the rescue code, then replaces the code', async () => {
    const { body } = await teacher();
    const code = body.rescue_code.toLowerCase().replace('-', ' ');

    const wrong = await post('/auth/teacher/rescue').send({ phone: '0241234567', rescue_code: 'AAAAA-BBBBB', new_pin: '5937' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe('RESCUE_FAILED');

    const ok = await post('/auth/teacher/rescue').send({ phone: '0241234567', rescue_code: code, new_pin: '5937' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.rescue_code).not.toBe(body.rescue_code);

    // The old code is spent; the new PIN works.
    const again = await post('/auth/teacher/rescue').send({ phone: '0241234567', rescue_code: code, new_pin: '6148' });
    expect(again.status).toBe(401);
    const signIn = await post('/auth/teacher/login').send({ phone: '0241234567', pin: '5937' });
    expect(signIn.status).toBe(200);
  });

  it('retires email/password sign-in in favour of PIN sign-in', async () => {
    const { body } = await teacher();
    const res = await post('/auth/login').send({ email: '0241234567', password: body.rescue_code });
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('EMAIL_SIGN_IN_REMOVED');
    expect(res.body.token).toBeUndefined();
  });

  it('signs in with the phone and PIN, and refuses a wrong PIN', async () => {
    await teacher();
    const ok = await post('/auth/teacher/login').send({ phone: '0241234567', pin: '4826' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.teacher.classes).toEqual(['B4', 'B6']);

    const wrong = await post('/auth/teacher/login').send({ phone: '0241234567', pin: '1357' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe('PIN_INCORRECT');

    const unknown = await post('/auth/teacher/login').send({ phone: '0551234567', pin: '4826' });
    expect(unknown.status).toBe(404);
  });

  it('refuses a phone or email that already has an account', async () => {
    await teacher();
    const again = await teacher();
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('CONTACT_TAKEN');
    expect(tables.User).toHaveLength(1);
  });

  it.each([
    [{ full_name: 'K' }, 'NAME_REQUIRED'],
    [{ phone: 'kofi@school.edu.gh' }, 'PHONE_INVALID'],
    [{ pin: '1234' }, 'PIN_INVALID'],
    [{ pin: '12a4' }, 'PIN_INVALID'],
    [{ school_name: '' }, 'SCHOOL_REQUIRED'],
    [{ classes: ['ZZ9'] }, 'CLASSES_REQUIRED'],
  ])('asks for what is missing (%o)', async (fields, code) => {
    const res = await teacher(fields);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(code);
    expect(tables.User).toHaveLength(0);
  });
});

describe('what a teacher teaches', () => {
  it('lets a promoted PIN account sign in by phone and access teacher tools without changing its admin role', async () => {
    await teacher();
    await tables.User[0].update({ role: 'admin', is_superadmin: true, admin_permissions: null, sign_in_method: 'device' });
    const signedIn = await post('/auth/teacher/login').send({ phone: '0241234567', pin: '4826' });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.user).toMatchObject({ role: 'admin', is_superadmin: true });
    expect(signedIn.body.device_account).toMatchObject({ kind: 'admin', pin_required: true });
    const auth = { Authorization: `Bearer ${signedIn.body.token}` };
    const changed = await request(app).put('/me/teacher').set(auth).send({ classes: ['JHS1', 'JHS2'], subjects: ['mathematics'] });
    expect(changed.status).toBe(200);
    expect((await request(app).put('/me/teacher/class').set(auth).send({ class_level: 'JHS2' })).status).toBe(200);
    expect(tables.User[0].role).toBe('admin');
  });

  it('does not grant teacher tools to a limited admin or accept a client-supplied superadmin flag', async () => {
    const res = await teacher();
    await tables.User[0].update({ role: 'admin', is_superadmin: false, admin_permissions: [] });
    const auth = { Authorization: `Bearer ${res.body.token}` };
    const changed = await request(app).put('/me/teacher').set(auth).send({ classes: ['JHS1'], is_superadmin: true });
    expect(changed.status).toBe(403);
    expect((await request(app).put('/me/teacher/class').set(auth).send({ class_level: 'JHS1', is_superadmin: true })).status).toBe(403);
    expect(tables.User[0].is_superadmin).toBe(false);
  });

  it('makes readable rescue codes', () => {
    const codes = new Set(Array.from({ length: 50 }, newRescueCode));
    expect(codes.size).toBe(50);
    codes.forEach((code) => expect(code).not.toMatch(/[01OIL]/));
  });

  it('cleans classes and subjects', () => {
    expect(parseClasses(['jhs1', 'B2', 'B2', 'nope'])).toEqual(['B2', 'JHS1']);
    expect(parseSubjects('mathematics, English ,x y')).toEqual(['mathematics', 'english']);
  });

  it('updates classes, keeps the viewed class among them, and switches class', async () => {
    const res = await teacher();
    const auth = { Authorization: `Bearer ${res.body.token}` };

    const updated = await request(app).put('/me/teacher').set(auth).set('X-Forwarded-For', `10.1.0.${testIp}`)
      .send({ classes: ['JHS1', 'JHS2'], subjects: ['mathematics'] });
    expect(updated.status).toBe(200);
    expect(tables.User[0].preferences.teacher).toEqual({ classes: ['JHS1', 'JHS2'], subjects: ['mathematics'] });
    expect(tables.AcademicProfile[0]).toMatchObject({ class_level: 'JHS1', level_group: 'JHS' });

    const switched = await request(app).put('/me/teacher/class').set(auth).send({ class_level: 'JHS2' });
    expect(switched.status).toBe(200);
    expect(tables.AcademicProfile[0].class_level).toBe('JHS2');
  });
});
