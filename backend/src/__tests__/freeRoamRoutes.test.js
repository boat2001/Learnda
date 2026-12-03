// Free roam (dev guide §1, §6.3): every class is open to guests and learners,
// and a learner can change their own home class.
const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../models', () => ({ ...jest.requireActual('../models'), connectAndSync: jest.fn() }));
jest.mock('../utils/adminAccess', () => ({ ...jest.requireActual('../utils/adminAccess'), createAuditLog: jest.fn() }));

const db = require('../models');
const app = require('../app');
const config = require('../config/env');
const logger = require('../config/logger');
const { createAuditLog } = require('../utils/adminAccess');
const { CLASS_LEVEL_CODES } = require('../config/educationStructure');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const LESSON_ID = '33333333-3333-4333-8333-333333333333';
const token = jwt.sign({ userId: USER_ID, sessionToken: 'session' }, config.jwt.secret);
const auth = (req) => req.set('Authorization', `Bearer ${token}`);

// A LearningUnit stand-in with the real isTaughtAt band check.
const unit = (slug, levelGroup, fromClass, toClass) => {
  const model = db.LearningUnit.build({
    slug, name: slug, level_group: levelGroup, from_class: fromClass, to_class: toClass,
    learning_type: levelGroup === 'KINDERGARTEN' ? 'LEARNING_AREA' : 'SUBJECT', is_active: true,
  });
  model.id = `${slug}-id`;
  return model;
};

const MATHS = unit('mathematics', 'PRIMARY', 'B1', 'B6');
const SCIENCE = unit('science', 'PRIMARY', 'B1', 'B6');
const PROFILE = { user_id: USER_ID, class_level: 'B3', level_group: 'PRIMARY', pathway_id: null };

beforeEach(() => {
  jest.spyOn(app, 'init').mockResolvedValue();
  jest.spyOn(logger, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(db.User, 'findByPk').mockResolvedValue({ id: USER_ID, role: 'user', session_token: 'session', account_status: 'active', last_active_at: new Date() });
  jest.spyOn(db.AcademicProfile, 'findOne').mockResolvedValue(PROFILE);
  jest.spyOn(db.LearningUnit, 'findAll').mockResolvedValue([MATHS, SCIENCE]);
  jest.spyOn(db.LearningUnit, 'findOne').mockImplementation(async ({ where }) => (
    [MATHS, SCIENCE].find((u) => u.slug === where.slug) || null
  ));
  jest.spyOn(db.Lesson, 'findAll').mockResolvedValue([]);
  jest.spyOn(db.Lesson, 'findOne').mockResolvedValue({ id: LESSON_ID });
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => db.sequelize.close());

describe('Subjects for guests', () => {
  it('asks a guest to pick a class instead of refusing', async () => {
    const res = await request(app).get('/subjects');
    expect(res.status).toBe(200);
    expect(res.body.data.needs_class_selection).toBe(true);
    expect(res.body.data.needs_class_placement).toBe(false);
  });

  it('shows a guest any class', async () => {
    const res = await request(app).get('/subjects?class_level=B5');
    expect(res.status).toBe(200);
    expect(res.body.data.class_level).toBe('B5');
    expect(res.body.data.access).toBe('OPEN');
    expect(res.body.data.subjects.map((s) => s.slug)).toEqual(['mathematics', 'science']);
  });

  it('flags a class with no published lessons as not ready (coming soon)', async () => {
    jest.spyOn(db.Lesson, 'findOne').mockResolvedValue(null);
    const res = await request(app).get('/subjects?class_level=B5');
    expect(res.body.data.content_ready).toBe(false);
    expect(db.Lesson.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { class_level_code: 'B5', status: 'published' },
    }));
  });

  it('flags a class with published lessons as ready', async () => {
    jest.spyOn(db.Lesson, 'findOne').mockResolvedValue({ id: LESSON_ID });
    const res = await request(app).get('/subjects?class_level=B5');
    expect(res.body.data.content_ready).toBe(true);
  });

  it('gives a guest every class on the ladder, none locked', async () => {
    const res = await request(app).get('/subjects/class-levels');
    expect(res.status).toBe(200);
    expect(res.body.data.class_levels).toHaveLength(CLASS_LEVEL_CODES.length);
    res.body.data.class_levels.forEach((level) => expect(level.access).toBe('OPEN'));
  });

  it('opens a subject on its first class for a guest', async () => {
    const res = await request(app).get('/subjects/mathematics');
    expect(res.status).toBe(200);
    expect(res.body.data.default_class_level).toBe('B1');
    expect(res.body.data.class_levels.map((l) => l.code)).toEqual(['B1', 'B2', 'B3', 'B4', 'B5', 'B6']);
  });

  it('lists lessons for a guest', async () => {
    const res = await request(app).get('/subjects/mathematics/lessons?class_level=B6');
    expect(res.status).toBe(200);
    expect(db.Lesson.findAll.mock.calls[0][0].where.class_level_code).toBe('B6');
  });

  it('rejects a class code that does not exist', async () => {
    const res = await request(app).get('/subjects/mathematics/lessons?class_level=P3');
    expect(res.status).toBe(400);
  });
});

describe('Subjects for a Basic 3 learner', () => {
  it('opens on their home class', async () => {
    const res = await auth(request(app).get('/subjects'));
    expect(res.status).toBe(200);
    expect(res.body.data.class_level).toBe('B3');
    expect(res.body.data.is_home_class).toBe(true);
  });

  it('lets them explore a class above their own', async () => {
    const res = await auth(request(app).get('/subjects?class_level=B6'));
    expect(res.status).toBe(200);
    expect(res.body.data.access).toBe('AHEAD');
    expect(res.body.data.is_home_class).toBe(false);
  });

  it('serves lessons from a class above their own', async () => {
    const res = await auth(request(app).get('/subjects/science/lessons?class_level=B5'));
    expect(res.status).toBe(200);
    expect(res.body.data.access).toBe('AHEAD');
  });
});

describe('Lesson content', () => {
  it('opens a published lesson for a guest', async () => {
    jest.spyOn(db.sequelize, 'query').mockResolvedValue([]);
    const lookup = require('../utils/contentLookup');
    jest.spyOn(lookup, 'findById').mockResolvedValue(null);
    const res = await request(app).get(`/content/${LESSON_ID}`);
    // Not found (no such row), but never 401: guests are not turned away.
    expect(res.status).not.toBe(401);
  });
});

describe('Changing class', () => {
  it('lets a learner change their own class', async () => {
    const update = jest.fn(async function patch(values) { return { ...PROFILE, id: 'profile-1', ...values }; });
    db.AcademicProfile.findOne.mockResolvedValue({ ...PROFILE, id: 'profile-1', update });

    const res = await auth(request(app).put('/me/class-placement').send({ class_level: 'B5' }));
    expect(res.status).toBe(200);
    expect(res.body.academic_profile.class_level).toBe('B5');
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ class_level: 'B5', level_group: 'PRIMARY' }));
    expect(createAuditLog).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'academic_profile.class_changed',
      metadata: expect.objectContaining({ from_class_level: 'B3', to_class_level: 'B5' }),
    }));
  });
});
