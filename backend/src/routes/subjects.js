// routes/subjects.js
//
// Replaces the tertiary /courses surface. A "subject" here is a LearningUnit:
// a Learning Area in KG, a Subject in Primary/JHS/SHS (§3.1).
//
// Free roam: every endpoint is open to guests, and any class can be explored
// with ?class_level=. A signed-in learner's placement is their *home* class --
// it is the default view, and the only one shaped by an SHS pathway.
const router = require('express').Router();
const { Op, Sequelize } = require('sequelize');
const { optionalAuth } = require('../middleware/auth');
const models = require('../models');
const {
  resolvePlacement,
  getVisibleLearningUnits,
  getUnitsTaughtAt,
  findLearningUnitBySlug,
  groupUnitsByRuleGroup,
  getClassLevelAccessMap,
} = require('../services/subjectAccessService');
const { toPaperSummary, getPaperAllowance } = require('../services/contributionAccessService');
const {
  LEVEL_GROUPS,
  LEVEL_GROUP_LABELS,
  CLASS_LEVEL_CODES,
  getClassLevel,
  getLevelGroup,
  getLearningType,
  getAccessMode,
  normalizeClassLevelCode,
} = require('../config/educationStructure');

const { LearningUnit, LearningPathway, AcademicProfile, Lesson } = models;
const { loadClassProgress, summarizeLessonProgress } = require('../services/lessonProgress');

/**
 * What a level group calls its teachable units, for UI copy (§9).
 * KG teaches Learning Areas; everyone else teaches Subjects.
 */
const unitNounFor = (levelGroup) => (
  levelGroup === LEVEL_GROUPS.KINDERGARTEN
    ? { singular: 'Learning Area', plural: 'Learning Areas' }
    : { singular: 'Subject', plural: 'Subjects' }
);

/**
 * Best score (0-100) and number of finished goes for each practice set, for a
 * signed-in learner: { best_score, attempts, last_completed_at } by set id.
 * Guests get an empty map (their scores live on their device).
 */
const practiceScores = async (ContentEngagement, user, items) => {
  const scores = new Map();
  if (!user?.id || !items.length) return scores;
  const rows = await ContentEngagement.findAll({
    where: { user_id: user.id, action: 'complete', content_id: items.map((item) => item.id) },
    attributes: ['content_id', 'metadata', 'created_at'],
    raw: true,
  });
  rows.forEach((row) => {
    const id = String(row.content_id);
    const percent = Number(row.metadata?.practice_summary?.percent_score);
    const entry = scores.get(id) || { best_score: null, attempts: 0, last_completed_at: null };
    entry.attempts += 1;
    if (Number.isFinite(percent)) entry.best_score = Math.max(entry.best_score ?? 0, Math.round(percent));
    const at = row.created_at ? new Date(row.created_at).toISOString() : null;
    if (at && (!entry.last_completed_at || at > entry.last_completed_at)) entry.last_completed_at = at;
    scores.set(id, entry);
  });
  return scores;
};

const serializeUnit = (unit, classLevel) => ({
  id: unit.id,
  slug: unit.slug,
  name: unit.name,
  learning_type: unit.learning_type,
  level_group: unit.level_group,
  category: unit.category,
  description: unit.description,
  icon: unit.icon,
  color: unit.color,
  from_class: unit.from_class,
  to_class: unit.to_class,
  // SHS pathway context, present only when the unit came through a pathway rule.
  rule_group: unit.rule_group || null,
  required: unit.required ?? null,
  min_select: unit.min_select ?? null,
  max_select: unit.max_select ?? null,
  class_level: classLevel,
});

/** The caller's academic profile, or null for guests and unplaced learners. */
const loadPlacement = async (req) => {
  if (!req.user?.id) return null;
  const profile = await AcademicProfile.findOne({ where: { user_id: req.user.id } });
  return profile || null;
};

/**
 * Reads ?class_level=. Absent means "use the default"; a code that is not a
 * real class is rejected rather than silently ignored.
 */
const readRequestedClass = (req) => {
  const raw = req.query.class_level;
  if (raw === undefined || raw === null || raw === '') return { classLevel: null };
  const classLevel = normalizeClassLevelCode(raw);
  return classLevel
    ? { classLevel }
    : { error: `class_level must be one of: ${CLASS_LEVEL_CODES.join(', ')}` };
};

/** Which class a subject opens on: the learner's home class if it teaches it, else its first class. */
const defaultClassFor = (unit, homeClassLevel) => (
  homeClassLevel && unit.isTaughtAt(homeClassLevel) ? homeClassLevel : unit.from_class
);

/** Loads the subject named by :slug and the caller's home class, or sends the error. */
const loadSubjectRequest = async (req, res) => {
  const requested = readRequestedClass(req);
  if (requested.error) {
    res.status(400).json({ success: false, error: requested.error });
    return null;
  }
  const profile = await loadPlacement(req);
  const home = resolvePlacement(profile);
  const homeClassLevel = home?.classLevel || null;
  const targetClass = requested.classLevel || homeClassLevel;
  const unit = await findLearningUnitBySlug(models, req.params.slug, targetClass);
  if (!unit) {
    res.status(404).json({ success: false, error: 'Subject not found' });
    return null;
  }
  if (targetClass && !unit.isTaughtAt(targetClass)) {
    res.status(404).json({ success: false, error: 'Subject is not taught in this class' });
    return null;
  }
  return {
    unit,
    homeClassLevel,
    term: profile?.term || null,
    classLevel: requested.classLevel || defaultClassFor(unit, homeClassLevel),
  };
};

/**
 * GET /subjects?class_level=B4
 * The subjects of one class. Without class_level it is the learner's home
 * class; a guest (or unplaced learner) gets an empty list and is asked to pick
 * a class.
 */
router.get('/', optionalAuth, async (req, res) => {
  try {
    const requested = readRequestedClass(req);
    if (requested.error) return res.status(400).json({ success: false, error: requested.error });

    const profile = await loadPlacement(req);
    const home = resolvePlacement(profile);
    const target = requested.classLevel || home?.classLevel || null;

    if (!target) {
      return res.json({
        success: true,
        data: {
          subjects: [],
          class_level: null,
          home_class_level: null,
          // Signed in without a class: ask for a home class. Guests just pick one to explore.
          needs_class_placement: Boolean(req.user?.id),
          needs_class_selection: true,
          reason: 'no_class_selected',
        },
      });
    }

    const isHome = target === home?.classLevel;
    const { units, reason } = isHome
      ? await getVisibleLearningUnits(models, profile)
      : { units: await getUnitsTaughtAt(models, target), reason: null };
    const levelGroup = getLevelGroup(target);
    // A class whose lessons are still being written (e.g. SHS at launch) is
    // shown with a "coming soon" notice rather than looking broken.
    const publishedLesson = await Lesson.findOne({
      where: { class_level_code: target, status: 'published' },
      attributes: ['id'],
    });

    const progress = req.user?.id && isHome
      ? await loadClassProgress(models, req.user.id, target, units.map((u) => u.id)) : null;
    return res.json({
      success: true,
      data: {
        subjects: units.map((u) => ({ ...serializeUnit(u, target), ...(progress ? { progress: progress.subjects.get(u.id)?.percentage || 0 } : {}) })),
        learning_progress: progress?.overall || null,
        content_ready: Boolean(publishedLesson),
        // SHS pathway groups ("choose 3 of these"): only for the learner's own SHS class.
        groups: isHome && levelGroup === LEVEL_GROUPS.SHS ? groupUnitsByRuleGroup(units) : null,
        class_level: target,
        class_label: getClassLevel(target).label,
        home_class_level: home?.classLevel || null,
        is_home_class: isHome,
        access: getAccessMode(home?.classLevel, target),
        level_group: levelGroup,
        level_group_label: LEVEL_GROUP_LABELS[levelGroup],
        learning_type: getLearningType(target),
        unit_noun: unitNounFor(levelGroup),
        pathway_id: isHome ? home.pathwayId : null,
        // The learner's own term and school, for the Learn header.
        term: profile?.term || null,
        school_name: profile?.metadata?.school_name || null,
        needs_class_placement: false,
        needs_class_selection: false,
        needs_pathway: isHome && reason === 'no_pathway_selected',
        reason: isHome ? reason || null : null,
      },
    });
  } catch (error) {
    console.error('GET /subjects error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load subjects' });
  }
});

/**
 * GET /subjects/class-levels
 * The §6.3 ladder: every class, tagged relative to the learner's home class.
 */
router.get('/class-levels', optionalAuth, async (req, res) => {
  try {
    const home = resolvePlacement(await loadPlacement(req));
    return res.json({
      success: true,
      data: {
        class_level: home?.classLevel || null,
        class_levels: getClassLevelAccessMap(home?.classLevel || null),
      },
    });
  } catch (error) {
    console.error('GET /subjects/class-levels error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load class levels' });
  }
});

/**
 * GET /subjects/pathways
 * SHS learning areas a learner may choose during onboarding. STEM is filtered
 * out unless the learner is at a designated STEM school (§4.4.9).
 */
router.get('/pathways', optionalAuth, async (req, res) => {
  try {
    const isStemSchool = String(req.query.is_stem_school || '').toLowerCase() === 'true';
    const pathways = await LearningPathway.findAll({
      where: { is_active: true },
      order: [['sort_order', 'ASC'], ['name', 'ASC']],
    });

    return res.json({
      success: true,
      data: pathways
        .filter((p) => !p.is_stem_only || isStemSchool)
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          is_stem_only: Boolean(p.is_stem_only),
        })),
    });
  } catch (error) {
    console.error('GET /subjects/pathways error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load pathways' });
  }
});

/**
 * GET /subjects/:slug
 * One subject at any level, plus every class that teaches it.
 */
router.get('/:slug', optionalAuth, async (req, res) => {
  try {
    const ctx = await loadSubjectRequest(req, res);
    if (!ctx) return undefined;
    const { unit, homeClassLevel, classLevel } = ctx;

    return res.json({
      success: true,
      data: {
        subject: serializeUnit(unit, classLevel),
        home_class_level: homeClassLevel,
        default_class_level: defaultClassFor(unit, homeClassLevel),
        term: ctx.term,
        class_levels: getClassLevelAccessMap(homeClassLevel)
          .filter((l) => unit.isTaughtAt(l.code)),
      },
    });
  } catch (error) {
    console.error('GET /subjects/:slug error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load subject' });
  }
});

/**
 * GET /subjects/:slug/lessons?class_level=B2
 * A subject's lessons for one class. Defaults to the learner's home class when
 * the subject is taught there, otherwise the subject's first class.
 */
router.get('/:slug/lessons', optionalAuth, async (req, res) => {
  try {
    const ctx = await loadSubjectRequest(req, res);
    if (!ctx) return undefined;
    const { unit, homeClassLevel, classLevel } = ctx;

    const lessons = await Lesson.findAll({
      where: {
        learning_unit_id: unit.id,
        status: 'published',
        class_level_code: classLevel,
      },
      order: [['lesson_number', 'ASC']],
    });
    const engagements = req.user?.id && lessons.length ? await models.ContentEngagement.findAll({
      where: { user_id: req.user.id, content_id: lessons.map((lesson) => lesson.id) },
      attributes: ['content_id', 'action', 'progress_percentage', 'metadata'], raw: true,
    }) : [];

    return res.json({
      success: true,
      data: {
        subject: serializeUnit(unit, classLevel),
        lessons: lessons.map((lesson) => {
          const progress = summarizeLessonProgress([lesson], engagements);
          return { ...lesson.toJSON(), progress: progress.percentage, completed: progress.completed === 1 };
        }),
        class_level: classLevel,
        access: getAccessMode(homeClassLevel, classLevel),
      },
    });
  } catch (error) {
    console.error('GET /subjects/:slug/lessons error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load lessons' });
  }
});

/**
 * GET /subjects/:slug/practice?class_level=B2
 * Quizzes and past questions for one class of a subject. KG has none (§1.3).
 */
router.get('/:slug/practice', optionalAuth, async (req, res) => {
  try {
    const ctx = await loadSubjectRequest(req, res);
    if (!ctx) return undefined;
    const { unit, classLevel } = ctx;
    if (getLevelGroup(classLevel) === LEVEL_GROUPS.KINDERGARTEN) {
      return res.status(403).json({ success: false, error: 'Quizzes and exams are not available in Kindergarten.' });
    }

    const items = await models.TextItem.findAll({
      where: {
        status: 'published', subtype: { [Op.in]: ['quiz', 'past_question'] },
        [Op.and]: [
          Sequelize.where(Sequelize.json('metadata.class_level_code'), classLevel),
          { [Op.or]: [
            Sequelize.where(Sequelize.json('metadata.learning_unit_id'), unit.id),
            Sequelize.where(Sequelize.json('metadata.subject_slug'), unit.slug),
          ] },
        ],
      },
      order: [['created_at', 'ASC']],
    });

    // Paper questions are served one at a time by GET /content/:id, where the
    // Free Learner weekly allowance is applied; the list only carries counts.
    const paperAllowance = await getPaperAllowance(models.ContentEngagement, req.user);

    // A signed-in learner's best score and number of goes on each set, so the
    // list can show what they have done and what is still to try.
    const scores = await practiceScores(models.ContentEngagement, req.user, items);
    const withScore = (item) => ({ ...(item.toJSON ? item.toJSON() : item), ...(scores.get(String(item.id)) || {}) });

    return res.json({ success: true, data: {
      subject: serializeUnit(unit, classLevel),
      class_level: classLevel,
      quizzes: items.filter((item) => item.subtype === 'quiz').map(withScore),
      papers: items.filter((item) => item.subtype === 'past_question').map((item) => ({ ...toPaperSummary(item), ...(scores.get(String(item.id)) || {}) })),
      paper_allowance: paperAllowance,
    } });
  } catch (error) {
    console.error('GET /subjects/:slug/practice error:', error);
    return res.status(500).json({ success: false, error: 'Failed to load practice' });
  }
});

module.exports = router;
