const db = require('../models');
const { findById, normalizeRow } = require('../utils/contentLookup');
const gamification = require('./gamificationService');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const problem = (status, message) => Object.assign(new Error(message), { status });
const bounded = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

async function saveLearning(userId, contentId, body) {
  if (!UUID.test(body.offline_event_id || '') || !['complete', 'progress'].includes(body.action)) throw problem(400, 'Invalid learning update.');
  const content = await findById(db, contentId);
  if (!content || content.status !== 'published') throw problem(404, 'This lesson is no longer available.');
  const metadata = body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata) ? body.metadata : {};
  if (JSON.stringify(metadata).length > 200000) throw problem(413, 'This learning update is too large.');
  const completed = body.action === 'complete';
  return db.sequelize.transaction(async (transaction) => {
    // Serializes retries and different devices for the same learner/content pair.
    await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', { replacements: { key: `learning:${userId}` }, transaction });
    const existing = await db.ContentEngagement.findByPk(body.offline_event_id, { transaction });
    if (existing) {
      if (String(existing.user_id) !== String(userId) || String(existing.content_id) !== String(contentId)) throw problem(409, 'This learning update belongs to another account.');
      return { success: true, duplicate: true };
    }
    const prior = completed ? await db.ContentEngagement.findOne({ where: { user_id: userId, content_id: contentId, action: 'complete' }, transaction }) : null;
    const occurred = new Date(body.occurred_at);
    const now = Date.now();
    const activityDate = Number.isFinite(occurred.getTime()) && occurred.getTime() <= now + 60000 && occurred.getTime() > now - 90 * 86400000 ? occurred : new Date();
    await db.ContentEngagement.create({
      id: body.offline_event_id, content_id: contentId, user_id: userId, type: 'view', action: completed ? 'complete' : 'view',
      duration_seconds: bounded(body.duration ?? body.duration_seconds, 86400),
      progress_percentage: completed ? 100 : bounded(body.progress ?? body.progress_percentage, 100),
      metadata: { ...metadata, lesson_progress: true, completed, offline_event_id: body.offline_event_id, occurred_at: activityDate.toISOString() },
      createdAt: activityDate,
    }, { transaction });
    let awarded = 0;
    if (completed && !prior) {
      const [stats] = await db.ContentStats.findOrCreate({ where: { content_id: contentId }, defaults: { content_id: contentId }, transaction });
      await stats.increment('total_completions', { by: 1, transaction });
      const normalized = normalizeRow(content);
      const practice = ['quiz', 'past_question'].includes(normalized.type);
      const [progress] = await db.UserProgress.findOrCreate({ where: { user_id: userId }, defaults: { user_id: userId, xp: 0, level: 1, streak: 0 }, transaction });
      await progress.reload({ transaction, lock: transaction.LOCK.UPDATE });
      awarded = practice ? 10 : metadata.completion_summary ? bounded(metadata.completion_summary.xp, 200) : 20;
      const xp = Number(progress.xp || 0) + awarded;
      const counter = practice ? 'total_quizzes_completed' : 'total_lessons_completed';
      const previousDay = progress.last_activity_date ? new Date(progress.last_activity_date).toISOString().slice(0, 10) : '';
      const day = activityDate.toISOString().slice(0, 10);
      const gap = previousDay ? Math.round((Date.parse(day) - Date.parse(previousDay)) / 86400000) : null;
      const streak = !previousDay ? 1 : gap === 1 ? Number(progress.streak || 0) + 1 : gap > 1 ? 1 : Number(progress.streak || 1);
      await progress.update({ xp, level: gamification.calculateLevel(xp), [counter]: Number(progress[counter] || 0) + 1,
        ...(day >= previousDay ? { last_activity_date: activityDate, streak } : {}) }, { transaction });
    }
    return { success: true, xp_awarded: awarded, completed };
  });
}

module.exports = { saveLearning };
