// services/subjectAccessService.js
//
// Decides which learning units (KG Learning Areas, or Primary/JHS/SHS Subjects)
// make up a learner's home class, and which units any class teaches when
// someone explores it. See learnda-dev-guide.md §4.4, §5, §6.3.
//
// Free roam: every class is open to everyone, guests included. The learner's
// placement only decides their *home* subjects -- for an SHS learner, the ones
// their pathway gives them -- not what they are allowed to open.
const {
  LEVEL_GROUPS,
  PATHWAY_RULE_GROUPS,
  getAccessMode,
  getAccessibleClassLevels,
  getClassLevel,
  getLevelGroup,
  getOrdinal,
  isValidClassLevel,
  normalizeClassLevelCode,
} = require('../config/educationStructure');

/**
 * Normalizes whatever the caller has (a user, an AcademicProfile row, a plain
 * object) into the placement facts this service needs. Returns null when the
 * learner has no usable placement -- callers must then show nothing.
 */
const resolvePlacement = (source) => {
  if (!source) return null;

  const raw = source.academic_profile || source.academicProfile || source;
  const profile = typeof raw?.get === 'function' ? raw.get({ plain: true }) : raw;
  if (!profile) return null;

  const classLevel = profile.class_level || null;
  if (!isValidClassLevel(classLevel)) return null;

  return {
    classLevel,
    levelGroup: getLevelGroup(classLevel),
    pathwayId: profile.pathway_id || null,
    isStemSchool: Boolean(profile.is_stem_school),
  };
};

/**
 * A learner's home subjects: the units of their own class.
 *
 * KG / Primary / JHS: every active unit of the learner's level group whose
 * class band covers their class (§4.2 -- all Primary subjects are available to
 * all Primary learners; it is the CONTENT that is class-scoped, not the subject
 * list).
 *
 * SHS: only units reachable through the learner's pathway, and only those whose
 * pathway rule applies at their class year -- which is how Business shows
 * business_studies in SHS1 but business_management + accounting in SHS2-3 (§4.4.3).
 */
const getVisibleLearningUnits = async (models, placementSource) => {
  const placement = resolvePlacement(placementSource);
  if (!placement) {
    return { units: [], placement: null, reason: 'no_class_placement' };
  }

  const { LearningUnit, PathwaySubjectRule, LearningPathway } = models;
  const { classLevel, levelGroup, pathwayId, isStemSchool } = placement;
  const classOrdinal = getOrdinal(classLevel);

  // Below SHS the subject list is simply the level group's active units whose
  // band covers this class.
  if (levelGroup !== LEVEL_GROUPS.SHS) {
    const units = await LearningUnit.findAll({
      where: { level_group: levelGroup, is_active: true },
      order: [['sort_order', 'ASC'], ['name', 'ASC']],
    });
    return {
      units: units.filter((u) => u.isTaughtAt(classLevel)),
      placement,
      reason: null,
    };
  }

  // SHS without a pathway: show nothing rather than everything. §4.4 is
  // explicit that the app must not show every SHS subject to every learner.
  if (!pathwayId) {
    return { units: [], placement, reason: 'no_pathway_selected' };
  }

  const pathway = await LearningPathway.findByPk(pathwayId);
  if (!pathway || !pathway.is_active) {
    return { units: [], placement, reason: 'pathway_unavailable' };
  }

  // §4.4.9: the STEM pathway belongs to designated STEM schools only.
  if (pathway.is_stem_only && !isStemSchool) {
    return { units: [], placement, reason: 'stem_pathway_not_available' };
  }

  const rules = await PathwaySubjectRule.findAll({
    where: { pathway_id: pathwayId, is_active: true },
    include: [{ model: LearningUnit, as: 'learning_unit', required: true }],
    order: [['sort_order', 'ASC']],
  });

  const seen = new Set();
  const units = [];
  for (const rule of rules) {
    // Year-sensitive: skip rules whose band does not cover this class.
    if (!rule.appliesAt(classLevel)) continue;

    const unit = rule.learning_unit;
    if (!unit || !unit.is_active) continue;
    if (getOrdinal(unit.from_class) > classOrdinal) continue;
    if (seen.has(unit.id)) continue;

    seen.add(unit.id);
    units.push(Object.assign(unit, {
      rule_group: rule.rule_group,
      required: rule.required,
      min_select: rule.min_select,
      max_select: rule.max_select,
    }));
  }

  return { units, placement, reason: null };
};

/**
 * Groups SHS units by their rule group, with the selection bounds each group
 * carries, so the UI can render "choose 3 of these" without re-deriving it.
 */
const groupUnitsByRuleGroup = (units) => {
  const groups = {};
  for (const group of Object.values(PATHWAY_RULE_GROUPS)) groups[group] = [];

  units.forEach((unit) => {
    const key = unit.rule_group || PATHWAY_RULE_GROUPS.CORE;
    (groups[key] = groups[key] || []).push(unit);
  });

  return groups;
};

/**
 * Every class level, tagged with where it sits relative to the learner's home
 * class (§6.3): CURRENT, REVISION, AHEAD, or OPEN for a guest. Nothing is locked.
 */
const getClassLevelAccessMap = (homeClassLevel = null) => getAccessibleClassLevels()
  .map((code) => {
    const level = getClassLevel(code);
    return {
      code,
      label: level.label,
      level_group: level.levelGroup,
      ordinal: level.ordinal,
      access: getAccessMode(homeClassLevel, code),
    };
  });

/**
 * The units any class teaches, for exploring a class that is not the learner's
 * home class. Below SHS this matches the home view; for SHS it is every active
 * unit taught in that year, across all pathways.
 */
const getUnitsTaughtAt = async (models, classLevelCode) => {
  const classLevel = normalizeClassLevelCode(classLevelCode);
  if (!classLevel) return [];
  const units = await models.LearningUnit.findAll({
    where: { level_group: getLevelGroup(classLevel), is_active: true },
    order: [['sort_order', 'ASC'], ['name', 'ASC']],
  });
  return units.filter((u) => u.isTaughtAt(classLevel));
};

/** An active learning unit by slug, at any level. */
const findLearningUnitBySlug = (models, slug, classLevel = null) => models.LearningUnit.findOne({
  where: { slug: String(slug || ''), is_active: true, ...(classLevel ? { level_group: getLevelGroup(classLevel) } : {}) },
});

/** Whether content tagged `contentClassLevel` can be opened: any real class can. */
const canOpenContent = (_classLevel, contentClassLevel) => isValidClassLevel(contentClassLevel);

module.exports = {
  resolvePlacement,
  getVisibleLearningUnits,
  groupUnitsByRuleGroup,
  getClassLevelAccessMap,
  getUnitsTaughtAt,
  findLearningUnitBySlug,
  canOpenContent,
};
