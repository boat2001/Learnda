const { Op } = require('sequelize');
const { CLASS_LEVEL_CODES, getOrdinal, LEVEL_GROUPS, normalizeClassLevelCode, getLevelGroup } = require('../config/educationStructure');
const { getVisibleLearningUnits, getUnitsTaughtAt } = require('./subjectAccessService');

// Legacy tertiary files have numeric levels and no K–12 subject mapping. Never
// expose them to school learners, even when a caller bypasses the browse UI.
//
// A signed-in learner is scoped to their home class. A guest is scoped to the
// class they are exploring (`guestClassLevel`, from ?class_level=), the same
// free roam that Learn and Practice give guests.
async function getResourceScope(models, user, guestClassLevel = null) {
  if (user?.role === 'admin') return null;
  if (!user?.id) {
    const classLevel = normalizeClassLevelCode(guestClassLevel);
    if (!classLevel) return { levels: [], subjects: [] };
    const units = await getUnitsTaughtAt(models, classLevel);
    return scopeFor({ classLevel, levelGroup: getLevelGroup(classLevel) }, units);
  }
  const profile = await models.AcademicProfile.findOne({ where: { user_id: user.id } });
  const { units, placement } = await getVisibleLearningUnits(models, profile);
  return scopeFor(placement, units);
}

function scopeFor(placement, units) {
  if (!placement || placement.levelGroup === LEVEL_GROUPS.KINDERGARTEN) return { levels: [], subjects: [] };
  return {
    levels: CLASS_LEVEL_CODES.filter((code) => getOrdinal(code) <= getOrdinal(placement.classLevel)),
    subjects: [...new Set(units.flatMap((unit) => [unit.name, unit.slug]).filter(Boolean))]
  };
}

const resourceScopeWhere = (scope) => scope === null ? {} : {
  level: { [Op.in]: scope.levels }, course: { [Op.in]: scope.subjects }
};
const canReadResource = (scope, file) => scope === null
  || (scope.levels.includes(file.level) && scope.subjects.includes(file.course));

module.exports = { getResourceScope, resourceScopeWhere, canReadResource };
