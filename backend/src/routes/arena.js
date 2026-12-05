// routes/arena.js
//
// The Arena: timed quiz-show rounds scored on the server.
//
//   GET  /arena                          hub: rounds, subjects, Daily Challenge, stats
//   GET  /arena/leaderboard?period=      today (Daily Challenge) | week (all matches)
//   GET  /arena/matches                  the learner's recent matches
//   POST /arena/matches                  start { mode: training|daily, subject_slug?, round? }
//   GET  /arena/matches/:id              state; serves the next question and starts its clock
//   POST /arena/matches/:id/answer       { item_id, answer } -> result for that question
//   POST /arena/matches/:id/forfeit      give up a training or challenge match
//   POST /arena/matches/:id/challenge    share a finished match -> { code }
//   GET  /arena/challenges/:code         who set it, their score, standings
//   POST /arena/challenges/:code/accept  play the same questions
//
// Scope follows subjects.js: a learner plays only their own class and visible
// subjects, which the server derives from their academic profile. There is no
// Arena in Kindergarten (learnda-dev-guide.md §1.3, §7).
const router = require('express').Router();
const { Op, UniqueConstraintError } = require('sequelize');
const { authenticate, optionalAuth } = require('../middleware/auth');
const live = require('../services/arena/live');
const models = require('../models');
const { getVisibleLearningUnits, getUnitsTaughtAt, canOpenContent } = require('../services/subjectAccessService');
const { CLASS_LEVEL_CODES, getClassLevel, getLevelGroup, normalizeClassLevelCode } = require('../config/educationStructure');
const gamificationService = require('../services/gamificationService');
const logger = require('../config/logger');
const engine = require('../services/arena/engine');
const store = require('../services/arena/arenaStore');

const { AcademicProfile, ArenaMatch, sequelize } = models;

const MIN_MATCH_ITEMS = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ArenaError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof ArenaError) {
      return res.status(error.status).json({ success: false, error: error.message, ...error.extra });
    }
    logger.error(`Arena ${req.method} ${req.originalUrl} failed: ${error.message}`);
    return res.status(500).json({ success: false, error: 'The Arena is unavailable right now. Please try again.' });
  }
};

/** The learner's class and visible subjects, or an error the client can act on. */
async function loadScope(req) {
  const profile = await AcademicProfile.findOne({ where: { user_id: req.user.id } });
  const { units, placement } = await getVisibleLearningUnits(models, profile);
  if (!placement) throw new ArenaError(409, 'Set your class to enter the Arena.', { needs_class_placement: true });
  // Kindergarten plays too, the gentle way (stars, no penalties): see engine.isGentleClass.
  return { placement, units, slugs: units.map((unit) => unit.slug) };
}

async function findOwnMatch(req, transaction) {
  if (!UUID.test(req.params.id)) throw new ArenaError(404, 'Match not found.');
  const match = await ArenaMatch.findOne({
    where: { id: req.params.id, user_id: req.user.id },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (!match) throw new ArenaError(404, 'Match not found.');
  return match;
}

async function opponentFor(match) {
  if (!match.parent_match_id) return null;
  const parent = await ArenaMatch.findByPk(match.parent_match_id, {
    include: [{ model: models.User, as: 'user', attributes: ['full_name'] }],
  });
  if (!parent) return null;
  return {
    name: engine.publicName(parent.user?.full_name),
    score: parent.score,
    correct_count: parent.correct_count,
    code: parent.challenge_code,
  };
}

/**
 * Full match state. While a match is live this serves the current question:
 * its clock starts the first time it is served and keeps running across
 * reloads, so refreshing never buys more time.
 */
async function matchState(match, { serve = true } = {}) {
  const base = store.summarize(match);
  const opponent = await opponentFor(match);
  if (match.status !== 'in_progress') {
    const items = await store.loadItems(match.item_ids);
    return { ...base, opponent, review: store.serializeReview(match, items) };
  }
  if (!serve) return { ...base, opponent, question: null };

  return sequelize.transaction(async (transaction) => {
    const live = await ArenaMatch.findByPk(match.id, { transaction, lock: transaction.LOCK.UPDATE });
    // A question removed since the match began is skipped without points.
    for (;;) {
      const index = live.answers.length;
      if (index >= live.item_ids.length) {
        await completeMatch(live, transaction);
        break;
      }
      const items = await store.loadItems([live.item_ids[index]], transaction);
      const item = items.get(live.item_ids[index]);
      if (item) {
        if (!live.served_at) {
          live.served_at = new Date();
          await live.save({ transaction });
        }
        return { ...store.summarize(live), opponent, question: store.serializeQuestion(live, item) };
      }
      live.answers = [...live.answers, { item_id: live.item_ids[index], answer: null, correct: false, timed_out: false, skipped: true, points: 0, elapsed_ms: 0 }];
      live.served_at = null;
      await live.save({ transaction });
    }
    const items = await store.loadItems(live.item_ids, transaction);
    return { ...store.summarize(live), opponent, review: store.serializeReview(live, items) };
  }).then(async (state) => {
    if (state.status === 'completed') await awardXp(match.id);
    return state;
  });
}

async function completeMatch(match, transaction) {
  match.status = 'completed';
  match.completed_at = new Date();
  match.served_at = null;
  await match.save({ transaction });
}

// XP is granted once, after the match row is committed. If the award fails
// the match still counts; xp_awarded stays 0 so nothing claims XP it lacks.
async function awardXp(matchId) {
  const match = await ArenaMatch.findByPk(matchId);
  if (!match || match.status !== 'completed' || match.xp_awarded > 0) return;
  const xp = engine.xpForMatch(match);
  const [claimed] = await ArenaMatch.update({ xp_awarded: xp }, { where: { id: match.id, xp_awarded: 0 } });
  if (!claimed) return;
  try {
    await gamificationService.addXP(match.user_id, xp, 'arena_match', { match_id: match.id, mode: match.mode, score: match.score });
  } catch (error) {
    logger.error(`Arena XP award failed for match ${match.id}: ${error.message}`);
    await ArenaMatch.update({ xp_awarded: 0 }, { where: { id: match.id } });
  }
}

// Starting a new practice match ends any other unfinished practice match, so
// a learner only ever has one to resume. The Daily Challenge is never dropped.
async function abandonOpenMatches(userId, transaction) {
  await ArenaMatch.update(
    { status: 'abandoned', served_at: null },
    { where: { user_id: userId, status: 'in_progress', mode: { [Op.ne]: 'daily' } }, transaction },
  );
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

/** Rounds and subjects that have questions for this class, with counts. */
function describePool(units, counts) {
  const total = counts.reduce((sum, row) => sum + row.count, 0);
  const rounds = engine.ROUND_KEYS
    .map((key) => ({
      key,
      name: engine.ROUNDS[key].name,
      text: engine.ROUNDS[key].text,
      base: engine.ROUNDS[key].base,
      bonus: engine.ROUNDS[key].bonus,
      penalty: engine.ROUNDS[key].penalty,
      count: counts.filter((row) => row.round === key).reduce((sum, row) => sum + row.count, 0),
    }))
    .filter((round) => round.count > 0);
  const subjects = units
    .map((unit) => ({
      slug: unit.slug,
      name: unit.name,
      icon: unit.icon,
      color: unit.color,
      count: counts.filter((row) => row.subject_slug === unit.slug).reduce((sum, row) => sum + row.count, 0),
    }))
    .filter((subject) => subject.count > 0);
  return { total, rounds, subjects };
}

router.get('/', authenticate, handle(async (req, res) => {
  const { placement, units, slugs } = await loadScope(req);
  const classLevel = placement.classLevel;
  const dailyKey = engine.dayKey();
  const [counts, stats, week, daily, open, recent] = await Promise.all([
    store.poolCounts({ classLevel, slugs }),
    store.learnerStats(req.user.id),
    store.leaderboard({ classLevel, period: 'week', userId: req.user.id, limit: 1 }),
    ArenaMatch.findOne({ where: { user_id: req.user.id, mode: 'daily', daily_key: dailyKey } }),
    ArenaMatch.findOne({ where: { user_id: req.user.id, status: 'in_progress' }, order: [['updated_at', 'DESC']] }),
    ArenaMatch.findAll({ where: { user_id: req.user.id, status: 'completed' }, order: [['completed_at', 'DESC']], limit: 5 }),
  ]);

  const { total, rounds, subjects } = describePool(units, counts);
  const tomorrow = engine.startOfDay();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

  res.json({
    success: true,
    data: {
      class_level: classLevel,
      class_label: getClassLevel(classLevel)?.label || classLevel,
      level_group: placement.levelGroup,
      gentle: engine.isGentleClass(classLevel),
      match_length: engine.MATCH_LENGTH,
      total_items: total,
      rounds,
      subjects,
      daily: {
        key: dailyKey,
        available: total >= MIN_MATCH_ITEMS,
        resets_at: tomorrow,
        match: daily ? store.summarize(daily) : null,
      },
      in_progress: open ? store.summarize(open) : null,
      stats: { ...stats, week_points: week.me?.points || 0, week_rank: week.me?.rank || null, week_participants: week.participants },
      recent: recent.map(store.summarize),
    },
  });
}));

/**
 * GET /arena/preview?class_level=B4 – public and read-only, so a guest can see
 * what the Arena offers before making an account. Only the question pool is
 * described: no leaderboard (it names learners), no stats, and no matches.
 */
router.get('/preview', handle(async (req, res) => {
  const classLevel = normalizeClassLevelCode(req.query.class_level);
  if (!classLevel) throw new ArenaError(400, 'Choose a class to preview the Arena.');
  const levelGroup = getLevelGroup(classLevel);
  const units = await getUnitsTaughtAt(models, classLevel);
  const counts = await store.poolCounts({ classLevel, slugs: units.map((unit) => unit.slug) });
  const { total, rounds, subjects } = describePool(units, counts);
  res.json({
    success: true,
    data: {
      class_level: classLevel,
      class_label: getClassLevel(classLevel)?.label || classLevel,
      level_group: levelGroup,
      gentle: engine.isGentleClass(classLevel),
      match_length: engine.MATCH_LENGTH,
      total_items: total,
      rounds,
      subjects,
      preview: true,
    },
  });
}));

router.get('/leaderboard', authenticate, handle(async (req, res) => {
  const { placement } = await loadScope(req);
  const period = req.query.period === 'today' ? 'today' : 'week';
  const board = await store.leaderboard({ classLevel: placement.classLevel, period, userId: req.user.id });
  res.json({ success: true, data: { ...board, class_label: getClassLevel(placement.classLevel)?.label || placement.classLevel } });
}));

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

router.get('/matches', authenticate, handle(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const matches = await ArenaMatch.findAll({
    where: { user_id: req.user.id, status: 'completed' },
    order: [['completed_at', 'DESC']],
    limit,
  });
  res.json({ success: true, data: { matches: matches.map(store.summarize) } });
}));

router.post('/matches', authenticate, handle(async (req, res) => {
  const { placement, slugs } = await loadScope(req);
  const mode = req.body?.mode === 'daily' ? 'daily' : 'training';
  const classLevel = placement.classLevel;

  if (mode === 'daily') {
    const dailyKey = engine.dayKey();
    const existing = await ArenaMatch.findOne({ where: { user_id: req.user.id, mode: 'daily', daily_key: dailyKey } });
    if (existing) return res.json({ success: true, data: { match: store.summarize(existing), resumed: true } });
    const pool = await store.loadPool({ classLevel, slugs });
    // Everyone in a class (and SHS pathway) gets the same questions today.
    const itemIds = engine.pickItems(pool, { seed: `daily:${dailyKey}:${classLevel}:${placement.pathwayId || ''}` });
    if (itemIds.length < MIN_MATCH_ITEMS) throw new ArenaError(404, 'There are not enough Arena questions for your class yet.');
    try {
      const match = await ArenaMatch.create({ user_id: req.user.id, mode, class_level_code: classLevel, item_ids: itemIds, daily_key: dailyKey });
      return res.status(201).json({ success: true, data: { match: store.summarize(match), resumed: false } });
    } catch (error) {
      if (!(error instanceof UniqueConstraintError)) throw error;
      const raced = await ArenaMatch.findOne({ where: { user_id: req.user.id, mode: 'daily', daily_key: dailyKey } });
      return res.json({ success: true, data: { match: store.summarize(raced), resumed: true } });
    }
  }

  const round = req.body?.round && req.body.round !== 'mixed' ? String(req.body.round) : null;
  if (round && !engine.ROUNDS[round]) throw new ArenaError(400, 'Choose a round from the list.');
  const subject = req.body?.subject_slug ? String(req.body.subject_slug) : null;
  if (subject && !slugs.includes(subject)) throw new ArenaError(404, 'That subject is not one of yours.');
  const pool = await store.loadPool({ classLevel, slugs, subject, round });
  const itemIds = engine.pickItems(pool, { round, seed: `${req.user.id}:${Date.now()}:${Math.random()}` });
  if (itemIds.length < MIN_MATCH_ITEMS) {
    throw new ArenaError(404, round || subject
      ? 'There are not enough questions for that choice yet. Try another round or subject.'
      : 'There are not enough Arena questions for your class yet.');
  }
  const match = await sequelize.transaction(async (transaction) => {
    await abandonOpenMatches(req.user.id, transaction);
    return ArenaMatch.create({ user_id: req.user.id, mode, class_level_code: classLevel, subject_slug: subject, round, item_ids: itemIds }, { transaction });
  });
  res.status(201).json({ success: true, data: { match: store.summarize(match), resumed: false } });
}));

router.get('/matches/:id', authenticate, handle(async (req, res) => {
  const match = await findOwnMatch(req);
  res.json({ success: true, data: { match: await matchState(match) } });
}));

router.post('/matches/:id/answer', authenticate, handle(async (req, res) => {
  const itemId = String(req.body?.item_id || '');
  const given = req.body?.answer === null || req.body?.answer === undefined ? null : String(req.body.answer).slice(0, 300);
  const now = new Date();

  const outcome = await sequelize.transaction(async (transaction) => {
    const match = await findOwnMatch(req, transaction);
    if (match.status !== 'in_progress') throw new ArenaError(409, 'This match has finished.', { status: match.status });
    const index = match.answers.length;
    const currentId = match.item_ids[index];
    if (itemId !== currentId) throw new ArenaError(409, 'That question has already been answered.', { stale: true });
    if (!match.served_at) throw new ArenaError(409, 'Open the question before answering it.', { stale: true });
    const item = (await store.loadItems([currentId], transaction)).get(currentId);
    if (!item) throw new ArenaError(409, 'This question is no longer available.', { stale: true });

    const elapsedMs = Math.max(0, now - new Date(match.served_at));
    const scored = engine.scoreAnswer({
      round: item.round,
      correct: engine.isCorrect(item, given),
      answered: given !== null && given.trim() !== '',
      elapsedMs,
      timeLimitSeconds: item.time_limit_seconds,
      streakBefore: match.streak,
      gentle: engine.isGentleClass(match.class_level_code),
    });
    match.answers = [...match.answers, {
      item_id: currentId,
      answer: given,
      correct: scored.correct,
      timed_out: scored.timedOut,
      points: scored.points,
      elapsed_ms: elapsedMs,
    }];
    match.score = Math.max(0, match.score + scored.points);
    match.correct_count += scored.correct ? 1 : 0;
    match.streak = scored.streak;
    match.best_streak = Math.max(match.best_streak, scored.streak);
    match.served_at = null;
    if (match.answers.length >= match.item_ids.length) await completeMatch(match, transaction);
    else await match.save({ transaction });

    return {
      match,
      result: {
        item_id: currentId,
        correct: scored.correct,
        timed_out: scored.timedOut,
        points: scored.points,
        speed_bonus: scored.speedBonus,
        streak_bonus: scored.streakBonus,
        streak: scored.streak,
        answer: item.answer,
        explanation: item.explanation,
        given,
      },
    };
  });

  if (outcome.match.status === 'completed') await awardXp(outcome.match.id);
  const fresh = await ArenaMatch.findByPk(outcome.match.id);
  res.json({ success: true, data: { result: outcome.result, match: store.summarize(fresh), finished: fresh.status === 'completed' } });
}));

router.post('/matches/:id/forfeit', authenticate, handle(async (req, res) => {
  const match = await sequelize.transaction(async (transaction) => {
    const own = await findOwnMatch(req, transaction);
    if (own.status !== 'in_progress') return own;
    if (own.mode === 'daily') throw new ArenaError(409, 'The Daily Challenge can’t be abandoned. You can come back to it any time today.');
    own.status = 'abandoned';
    own.served_at = null;
    await own.save({ transaction });
    return own;
  });
  res.json({ success: true, data: { match: store.summarize(match) } });
}));

router.post('/matches/:id/challenge', authenticate, handle(async (req, res) => {
  const match = await findOwnMatch(req);
  if (match.status !== 'completed') throw new ArenaError(409, 'Finish the match before you challenge a friend.');
  // A replayed challenge shares the original, so everyone plays one table.
  const source = match.parent_match_id ? await ArenaMatch.findByPk(match.parent_match_id) : match;
  if (!source) throw new ArenaError(404, 'The original challenge is no longer available.');
  if (!source.challenge_code) {
    for (let attempt = 0; attempt < 5 && !source.challenge_code; attempt += 1) {
      const code = engine.challengeCode();
      try {
        const [updated] = await ArenaMatch.update({ challenge_code: code }, { where: { id: source.id, challenge_code: null } });
        if (updated) source.challenge_code = code;
        else await source.reload();
      } catch (error) {
        if (!(error instanceof UniqueConstraintError)) throw error;
      }
    }
    if (!source.challenge_code) throw new ArenaError(503, 'Could not create a challenge code. Please try again.');
  }
  res.json({ success: true, data: { code: source.challenge_code, path: `/arena/challenge/${source.challenge_code}` } });
}));

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------

async function findChallenge(req) {
  const code = engine.normalizeChallengeCode(req.params.code);
  if (!engine.isChallengeCode(code)) throw new ArenaError(404, 'That challenge code doesn’t exist. Check it and try again.');
  const parent = await ArenaMatch.findOne({
    where: { challenge_code: code, status: 'completed' },
    include: [{ model: models.User, as: 'user', attributes: ['full_name'] }],
  });
  if (!parent) throw new ArenaError(404, 'That challenge code doesn’t exist. Check it and try again.');
  return parent;
}

/** Whether this learner may play the challenge's questions: a real class, and subjects on their timetable. */
async function challengeAccess(parent, scope) {
  if (!canOpenContent(scope.placement.classLevel, parent.class_level_code)) {
    return { can_play: false, reason: 'This challenge is for a class Learnda doesn’t recognise.' };
  }
  const items = await store.loadItems(parent.item_ids);
  const outside = [...items.values()].some((item) => !scope.slugs.includes(item.subject_slug));
  if (outside) return { can_play: false, reason: 'This challenge uses subjects that aren’t on your timetable.' };
  return { can_play: true, reason: null };
}

router.get('/challenges/:code', authenticate, handle(async (req, res) => {
  const scope = await loadScope(req);
  const parent = await findChallenge(req);
  const isOwner = parent.user_id === req.user.id;
  const [access, attempt, standings] = await Promise.all([
    challengeAccess(parent, scope),
    isOwner ? null : ArenaMatch.findOne({ where: { user_id: req.user.id, parent_match_id: parent.id } }),
    store.challengeStandings(parent),
  ]);
  res.json({
    success: true,
    data: {
      code: parent.challenge_code,
      owner: { name: engine.publicName(parent.user?.full_name), is_you: isOwner },
      class_level_code: parent.class_level_code,
      class_label: getClassLevel(parent.class_level_code)?.label || parent.class_level_code,
      subject_slug: parent.subject_slug,
      round: parent.round,
      round_name: store.roundName(parent.round),
      total: parent.item_ids.length,
      owner_score: parent.score,
      owner_correct: parent.correct_count,
      can_play: isOwner ? false : access.can_play,
      reason: isOwner ? 'This is your challenge. Share the code with a friend.' : access.reason,
      attempt: attempt ? store.summarize(attempt) : null,
      standings,
    },
  });
}));

router.post('/challenges/:code/accept', authenticate, handle(async (req, res) => {
  const scope = await loadScope(req);
  const parent = await findChallenge(req);
  if (parent.user_id === req.user.id) throw new ArenaError(400, 'You can’t accept your own challenge. Share the code with a friend.');
  const existing = await ArenaMatch.findOne({ where: { user_id: req.user.id, parent_match_id: parent.id } });
  if (existing) return res.json({ success: true, data: { match: store.summarize(existing), resumed: true } });
  const access = await challengeAccess(parent, scope);
  if (!access.can_play) throw new ArenaError(403, access.reason);
  try {
    const match = await sequelize.transaction(async (transaction) => {
      await abandonOpenMatches(req.user.id, transaction);
      return ArenaMatch.create({
        user_id: req.user.id,
        mode: 'challenge',
        // Scores count on the player's own class leaderboard.
        class_level_code: scope.placement.classLevel,
        subject_slug: parent.subject_slug,
        round: parent.round,
        item_ids: parent.item_ids,
        parent_match_id: parent.id,
      }, { transaction });
    });
    res.status(201).json({ success: true, data: { match: store.summarize(match), resumed: false } });
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    const raced = await ArenaMatch.findOne({ where: { user_id: req.user.id, parent_match_id: parent.id } });
    res.json({ success: true, data: { match: store.summarize(raced), resumed: true } });
  }
}));

// ---------------------------------------------------------------------------
// Class tournaments: watch any class (public), play your own (signed in).
// See services/arena/live.js.
// ---------------------------------------------------------------------------

const liveHandle = (fn) => handle(async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof live.LiveError) throw new ArenaError(error.status, error.message);
    throw error;
  }
});

function tournamentClass(req) {
  const classLevel = normalizeClassLevelCode(req.params.classLevel);
  if (!classLevel) throw new ArenaError(404, 'That class has no tournament.');
  return classLevel;
}

/** The signed-in learner's own class, or null. */
async function ownClassOf(req) {
  if (!req.user?.id) return null;
  const profile = await AcademicProfile.findOne({ where: { user_id: req.user.id }, attributes: ['class_level'] });
  return profile?.class_level || null;
}

router.get('/tournaments', optionalAuth, liveHandle(async (req, res) => {
  const [classes, ownClass] = await Promise.all([live.tournamentsOverview(CLASS_LEVEL_CODES), ownClassOf(req)]);
  res.json({ success: true, data: { classes, own_class: ownClass } });
}));

router.get('/tournaments/:classLevel', optionalAuth, liveHandle(async (req, res) => {
  const classLevel = tournamentClass(req);
  const [view, ownClass] = await Promise.all([live.tournamentView(classLevel), ownClassOf(req)]);
  let me = null;
  if (req.user?.id && view.final) {
    const session = await models.ArenaLiveSession.findByPk(view.final.session_id);
    if (session) me = await live.myFinal(session, req.user.id);
  }
  res.json({
    success: true,
    data: {
      ...view,
      own_class: ownClass,
      can_play: Boolean(ownClass) && ownClass === classLevel,
      me,
      server_time: new Date(),
    },
  });
}));

async function requireOwnClass(req, classLevel) {
  const ownClass = await ownClassOf(req);
  if (!ownClass) throw new ArenaError(409, 'Set your class to play in its tournament.', { needs_class_placement: true });
  if (ownClass !== classLevel) throw new ArenaError(403, 'You can watch this class, but you can only play in your own class’s tournament.');
}

router.post('/tournaments/:classLevel/final/join', authenticate, liveHandle(async (req, res) => {
  const classLevel = tournamentClass(req);
  await requireOwnClass(req, classLevel);
  const sessionId = String(req.body?.session_id || '');
  if (!UUID.test(sessionId)) throw new ArenaError(404, 'That final was not found.');
  const session = await live.joinFinal({ classLevel, sessionId, userId: req.user.id });
  res.json({ success: true, data: { me: await live.myFinal(session, req.user.id) } });
}));

router.post('/tournaments/:classLevel/final/answer', authenticate, liveHandle(async (req, res) => {
  const classLevel = tournamentClass(req);
  await requireOwnClass(req, classLevel);
  const sessionId = String(req.body?.session_id || '');
  if (!UUID.test(sessionId)) throw new ArenaError(404, 'That final was not found.');
  const result = await live.answerFinal({
    classLevel,
    sessionId,
    userId: req.user.id,
    index: Number(req.body?.index),
    answer: req.body?.answer ?? null,
  });
  res.json({ success: true, data: result });
}));

module.exports = router;
