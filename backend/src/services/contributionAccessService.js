// services/contributionAccessService.js
//
// What a Free Learner gets, and where the contribution paywall starts.
//
// Learnda stays free to learn: every lesson and every topic quiz is open to
// everyone, guests included. Two things sit behind contribution plans:
//
//   1. Content an admin marks premium (`is_premium`).
//   2. Past-question papers beyond a weekly allowance. A Free Learner can open
//      FREE_PAPERS_PER_WEEK different papers in any rolling 7 days. Reopening a
//      paper they already unlocked this week never counts again.
//
// Helper and Hero plans (any plan that is not "Basic Student") lift both.
// Guests are not metered here; the frontend asks them to make a free account
// before their second paper, which then brings them under this meter.
const { Op } = require('sequelize');

const FREE_PLAN_NAME = 'Basic Student';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const readPaperLimit = () => {
  const parsed = Number.parseInt(process.env.FREE_PAPERS_PER_WEEK, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 3;
};

const resolvePlanName = (user) => {
  if (!user) return FREE_PLAN_NAME;
  return user.subscription?.plan?.name || user.current_plan || FREE_PLAN_NAME;
};

/** True for Helper / Hero contributors (and admins, who see everything). */
const isContributor = (user) => {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return resolvePlanName(user) !== FREE_PLAN_NAME;
};

const isPaper = (contentType) => contentType === 'past_question';

/** Question payloads a practice item can carry. Stripped from paper listings. */
const QUESTION_METADATA_KEYS = ['questions', 'quiz_questions', 'practice_questions'];

const countQuestions = (item = {}) => {
  const meta = item.metadata || {};
  const groups = [
    item.questions,
    ...QUESTION_METADATA_KEYS.map((key) => meta[key]),
    meta.quiz?.questions,
    meta.mock_exam?.questions,
  ];
  const found = groups.find((group) => Array.isArray(group) && group.length > 0);
  return found ? found.length : 0;
};

/**
 * A paper as it appears in a listing: everything but the questions, plus a
 * count. The questions are served by GET /content/:id, where the meter runs.
 */
const toPaperSummary = (item) => {
  const plain = typeof item?.toJSON === 'function' ? item.toJSON() : { ...item };
  const metadata = { ...(plain.metadata || {}) };
  QUESTION_METADATA_KEYS.forEach((key) => { delete metadata[key]; });
  if (metadata.quiz) metadata.quiz = { ...metadata.quiz, questions: undefined };
  if (metadata.mock_exam) metadata.mock_exam = { ...metadata.mock_exam, questions: undefined };
  return {
    ...plain,
    questions: [],
    metadata,
    question_count: countQuestions(plain),
  };
};

/** Paper ids this user has unlocked in the last 7 days. */
const listUnlockedPapers = async (ContentEngagement, userId, now = new Date()) => {
  const rows = await ContentEngagement.findAll({
    where: {
      user_id: userId,
      action: 'view',
      metadata: { paper_unlock: true },
      created_at: { [Op.gte]: new Date(now.getTime() - WEEK_MS) },
    },
    order: [['created_at', 'ASC']],
  });
  const ids = [];
  rows.forEach((row) => {
    const id = String(row.content_id);
    if (!ids.includes(id)) ids.push(id);
  });
  const first = rows[0];
  return { ids, oldest: first ? (first.created_at || first.createdAt || null) : null };
};

/** The weekly allowance as the UI shows it. Null for guests and contributors. */
const getPaperAllowance = async (ContentEngagement, user, now = new Date()) => {
  if (!user?.id || isContributor(user)) return null;
  const limit = readPaperLimit();
  const { ids, oldest } = await listUnlockedPapers(ContentEngagement, user.id, now);
  return {
    limit,
    used: Math.min(ids.length, limit),
    remaining: Math.max(0, limit - ids.length),
    unlocked_ids: ids,
    // When the oldest unlock leaves the 7-day window and a slot frees up.
    resets_at: oldest ? new Date(new Date(oldest).getTime() + WEEK_MS).toISOString() : null,
  };
};

/**
 * Decide whether `user` may open paper `contentId`, recording the unlock when
 * it uses up a slot. Returns { allowed, allowance }.
 */
const claimPaper = async (ContentEngagement, user, contentId, now = new Date()) => {
  if (!user?.id || isContributor(user)) return { allowed: true, allowance: null };

  const allowance = await getPaperAllowance(ContentEngagement, user, now);
  if (allowance.unlocked_ids.includes(String(contentId))) {
    return { allowed: true, allowance };
  }
  if (allowance.unlocked_ids.length >= allowance.limit) {
    return { allowed: false, allowance };
  }

  await ContentEngagement.create({
    content_id: contentId,
    user_id: user.id,
    type: 'view',
    action: 'view',
    metadata: { paper_unlock: true },
  });
  const unlocked = [...allowance.unlocked_ids, String(contentId)];
  return {
    allowed: true,
    allowance: {
      ...allowance,
      used: Math.min(unlocked.length, allowance.limit),
      remaining: Math.max(0, allowance.limit - unlocked.length),
      unlocked_ids: unlocked,
      resets_at: allowance.resets_at || new Date(now.getTime() + WEEK_MS).toISOString(),
    },
  };
};

/** The body sent when a paywall stops a request. The frontend keys on `code`. */
const paywallBody = (reason, allowance = null) => ({
  success: false,
  code: 'CONTRIBUTION_REQUIRED',
  reason,
  error: reason === 'paper_limit'
    ? `You have used this week's ${allowance?.limit ?? readPaperLimit()} free past papers.`
    : 'This content is part of the Helper and Hero plans.',
  allowance,
});

module.exports = {
  FREE_PLAN_NAME,
  readPaperLimit,
  resolvePlanName,
  isContributor,
  isPaper,
  countQuestions,
  toPaperSummary,
  getPaperAllowance,
  claimPaper,
  paywallBody,
};
