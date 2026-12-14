jest.mock('../models', () => ({
  sequelize: { transaction: jest.fn(), query: jest.fn() },
  ContentEngagement: { findByPk: jest.fn(), findOne: jest.fn(), create: jest.fn() },
  UserProgress: { findOrCreate: jest.fn() },
  ContentStats: { findOrCreate: jest.fn() },
}));
jest.mock('../utils/contentLookup', () => ({ findById: jest.fn(), normalizeRow: (row) => row }));
jest.mock('../services/gamificationService', () => ({ calculateLevel: (xp) => Math.floor(xp / 100) + 1 }));
const db = require('../models');
const { findById } = require('../utils/contentLookup');
const { saveLearning } = require('../services/learningSyncService');
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const eventId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let engagements;
let progress;
const payload = () => ({ offline_event_id: eventId, action: 'complete', duration: 60, occurred_at: new Date().toISOString(), metadata: { completion_summary: { xp: 24 } } });

beforeEach(() => {
  jest.clearAllMocks();
  engagements = new Map();
  progress = { xp: 0, total_lessons_completed: 0, streak: 0, reload: jest.fn(), update: jest.fn(async (values) => Object.assign(progress, values)) };
  db.sequelize.transaction.mockImplementation(async (work) => work({ LOCK: { UPDATE: 'UPDATE' } }));
  findById.mockResolvedValue({ id, status: 'published', type: 'text_lesson' });
  db.ContentEngagement.findByPk.mockImplementation(async (key) => engagements.get(key));
  db.ContentEngagement.findOne.mockImplementation(async ({ where }) => [...engagements.values()].find((row) => row.user_id === where.user_id && row.content_id === where.content_id && row.action === where.action));
  db.ContentEngagement.create.mockImplementation(async (row) => { engagements.set(row.id, row); return row; });
  db.UserProgress.findOrCreate.mockResolvedValue([progress]);
  db.ContentStats.findOrCreate.mockResolvedValue([{ increment: jest.fn() }]);
});

test('a lost acknowledgement can be retried without duplicate progress or XP', async () => {
  expect(await saveLearning('learner-a', id, payload())).toMatchObject({ success: true, xp_awarded: 24 });
  expect(await saveLearning('learner-a', id, payload())).toMatchObject({ success: true, duplicate: true });
  expect(engagements.size).toBe(1);
  expect(progress.xp).toBe(24);
  expect(progress.total_lessons_completed).toBe(1);
});

test('a repeat completion with a different event ID still awards stars once', async () => {
  await saveLearning('learner-a', id, payload());
  await saveLearning('learner-a', id, { ...payload(), offline_event_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
  expect(progress.xp).toBe(24);
  expect(progress.total_lessons_completed).toBe(1);
});

test('one account cannot claim another account’s event receipt', async () => {
  await saveLearning('learner-a', id, payload());
  await expect(saveLearning('learner-b', id, payload())).rejects.toMatchObject({ status: 409 });
});

test('invalid and unpublished content are rejected before saving learning', async () => {
  await expect(saveLearning('learner-a', id, { ...payload(), offline_event_id: 'wrong' })).rejects.toMatchObject({ status: 400 });
  findById.mockResolvedValue({ id, status: 'draft' });
  await expect(saveLearning('learner-a', id, payload())).rejects.toMatchObject({ status: 404 });
  expect(db.ContentEngagement.create).not.toHaveBeenCalled();
});

test('progress never awards completion stars and duration/progress are bounded', async () => {
  await saveLearning('learner-a', id, { ...payload(), action: 'progress', progress: 900, duration: -20 });
  expect(engagements.get(eventId)).toMatchObject({ action: 'view', progress_percentage: 100, duration_seconds: 0 });
  expect(db.UserProgress.findOrCreate).not.toHaveBeenCalled();
});

test('offline completion dates remain in history and do not move a newer streak backwards', async () => {
  progress.last_activity_date = new Date();
  progress.streak = 5;
  const oldDate = new Date(Date.now() - 3 * 86400000).toISOString();
  await saveLearning('learner-a', id, { ...payload(), occurred_at: oldDate });
  expect(engagements.get(eventId).createdAt.toISOString()).toBe(oldDate);
  expect(progress.streak).toBe(5);
});
