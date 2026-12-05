const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../models', () => ({ ...jest.requireActual('../models'), connectAndSync: jest.fn() }));
jest.mock('../services/subjectAccessService', () => ({
  ...jest.requireActual('../services/subjectAccessService'),
  getVisibleLearningUnits: jest.fn(),
}));

const db = require('../models');
const app = require('../app');
const config = require('../config/env');
const logger = require('../config/logger');
const access = require('../services/subjectAccessService');
const store = require('../services/arena/arenaStore');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const MATCH_ID = '22222222-2222-4222-8222-222222222222';
const token = jwt.sign({ userId: USER_ID, sessionToken: 'session' }, config.jwt.secret);
const auth = (req) => req.set('Authorization', `Bearer ${token}`);

const placement = (classLevel, levelGroup) => ({
  placement: { classLevel, levelGroup, pathwayId: null, isStemSchool: false },
  units: [{ id: 'unit-rme', slug: 'rme', name: 'Religious & Moral Education' }],
});

const item = {
  id: 'item-1', round: 'true_false', type: 'true_false', prompt: 'Gye Nyame means “except God”.',
  options: ['True', 'False'], answer: 'True', explanation: 'Yes.', subject_slug: 'rme', time_limit_seconds: 10,
};

function fakeMatch(overrides = {}) {
  const match = {
    id: MATCH_ID, user_id: USER_ID, mode: 'training', status: 'in_progress', class_level_code: 'B6',
    item_ids: ['item-1', 'item-2'], answers: [], served_at: new Date(Date.now() - 3000),
    score: 0, correct_count: 0, streak: 0, best_streak: 0, xp_awarded: 0, created_at: new Date(),
    ...overrides,
  };
  match.save = jest.fn().mockResolvedValue(match);
  return match;
}

beforeEach(() => {
  jest.spyOn(app, 'init').mockResolvedValue();
  jest.spyOn(logger, 'error').mockImplementation(() => {});
  jest.spyOn(db.User, 'findByPk').mockResolvedValue({ id: USER_ID, session_token: 'session', account_status: 'active', last_active_at: new Date() });
  jest.spyOn(db.AcademicProfile, 'findOne').mockResolvedValue(null);
  jest.spyOn(db.sequelize, 'transaction').mockImplementation(async (fn) => fn({ LOCK: { UPDATE: 'UPDATE' } }));
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => db.sequelize.close());

describe('Arena access', () => {
  it('requires sign-in', async () => {
    expect((await request(app).get('/arena')).status).toBe(401);
  });

  it('asks learners without a class to set one', async () => {
    access.getVisibleLearningUnits.mockResolvedValue({ units: [], placement: null });
    const res = await auth(request(app).get('/arena'));
    expect(res.status).toBe(409);
    expect(res.body.needs_class_placement).toBe(true);
  });

  it('lets Kindergarten play (the gentle way)', async () => {
    access.getVisibleLearningUnits.mockResolvedValue(placement('KG1', 'KINDERGARTEN'));
    // No KG questions in the pool here, so the match cannot start – but it is
    // refused for lack of questions, not because the learner is in KG.
    jest.spyOn(store, 'loadPool').mockResolvedValue([]);
    const res = await auth(request(app).post('/arena/matches').send({ mode: 'training' }));
    expect(res.status).toBe(404);
    expect(res.body.kindergarten).toBeUndefined();
  });

  it('rejects subjects outside the learner’s timetable and unknown rounds', async () => {
    access.getVisibleLearningUnits.mockResolvedValue(placement('B6', 'PRIMARY'));
    expect((await auth(request(app).post('/arena/matches').send({ subject_slug: 'chemistry' }))).status).toBe(404);
    expect((await auth(request(app).post('/arena/matches').send({ round: 'boss_fight' }))).status).toBe(400);
  });

  it('refuses to start a match without enough questions', async () => {
    access.getVisibleLearningUnits.mockResolvedValue(placement('B6', 'PRIMARY'));
    jest.spyOn(store, 'loadPool').mockResolvedValue([{ id: 'a', round: 'general', k12_topic_id: 't' }]);
    const res = await auth(request(app).post('/arena/matches').send({ mode: 'training' }));
    expect(res.status).toBe(404);
  });

  it('treats a malformed challenge code as not found', async () => {
    access.getVisibleLearningUnits.mockResolvedValue(placement('B6', 'PRIMARY'));
    expect((await auth(request(app).get('/arena/challenges/nope!'))).status).toBe(404);
  });
});

describe('answering', () => {
  beforeEach(() => {
    jest.spyOn(store, 'loadItems').mockResolvedValue(new Map([[item.id, item]]));
  });

  it('scores on the server from the server’s own clock', async () => {
    const match = fakeMatch();
    jest.spyOn(db.ArenaMatch, 'findOne').mockResolvedValue(match);
    jest.spyOn(db.ArenaMatch, 'findByPk').mockResolvedValue(match);
    const res = await auth(request(app).post(`/arena/matches/${MATCH_ID}/answer`).send({ item_id: 'item-1', answer: 'True', elapsed_ms: 1 }));
    expect(res.status).toBe(200);
    expect(res.body.data.result).toMatchObject({ correct: true, points: 100, answer: 'True' });
    expect(match.answers[0].elapsed_ms).toBeGreaterThanOrEqual(3000);
    expect(match.score).toBe(100);
    expect(match.served_at).toBeNull();
    expect(res.body.data.finished).toBe(false);
  });

  it('takes points off for a wrong true/false call but never below zero', async () => {
    const match = fakeMatch({ score: 20 });
    jest.spyOn(db.ArenaMatch, 'findOne').mockResolvedValue(match);
    jest.spyOn(db.ArenaMatch, 'findByPk').mockResolvedValue(match);
    const res = await auth(request(app).post(`/arena/matches/${MATCH_ID}/answer`).send({ item_id: 'item-1', answer: 'False' }));
    expect(res.body.data.result).toMatchObject({ correct: false, points: -50 });
    expect(match.score).toBe(0);
  });

  it('rejects a second answer to the same question', async () => {
    const match = fakeMatch({ answers: [{ item_id: 'item-1', points: 100 }] });
    jest.spyOn(db.ArenaMatch, 'findOne').mockResolvedValue(match);
    const res = await auth(request(app).post(`/arena/matches/${MATCH_ID}/answer`).send({ item_id: 'item-1', answer: 'True' }));
    expect(res.status).toBe(409);
    expect(res.body.stale).toBe(true);
    expect(match.save).not.toHaveBeenCalled();
  });

  it('rejects an answer to a question that was never served', async () => {
    const match = fakeMatch({ served_at: null });
    jest.spyOn(db.ArenaMatch, 'findOne').mockResolvedValue(match);
    expect((await auth(request(app).post(`/arena/matches/${MATCH_ID}/answer`).send({ item_id: 'item-1', answer: 'True' }))).status).toBe(409);
  });

  it('cannot open another learner’s match', async () => {
    jest.spyOn(db.ArenaMatch, 'findOne').mockResolvedValue(null);
    expect((await auth(request(app).get(`/arena/matches/${MATCH_ID}`))).status).toBe(404);
    expect((await auth(request(app).get('/arena/matches/not-a-uuid'))).status).toBe(404);
  });
});

describe('Class tournaments', () => {
  const SESSION_ID = '33333333-3333-4333-8333-333333333333';

  it('is 404 for a class that does not exist', async () => {
    const res = await request(app).get('/arena/tournaments/P3');
    expect(res.status).toBe(404);
  });

  it('needs an account to join or answer a final', async () => {
    expect((await request(app).post('/arena/tournaments/B4/final/join').send({ session_id: SESSION_ID })).status).toBe(401);
    expect((await request(app).post('/arena/tournaments/B4/final/answer').send({ session_id: SESSION_ID, index: 0, answer: 'x' })).status).toBe(401);
  });

  it('lets learners play only in their own class', async () => {
    jest.spyOn(db.AcademicProfile, 'findOne').mockResolvedValue({ class_level: 'B2' });
    const res = await auth(request(app).post('/arena/tournaments/B4/final/join').send({ session_id: SESSION_ID }));
    expect(res.status).toBe(403);
  });
});
