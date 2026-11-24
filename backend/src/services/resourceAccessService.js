const { Op } = require('sequelize');
const { CLASS_LEVEL_CODES, getOrdinal, LEVEL_GROUPS } = require('../config/educationStructure');
const { getVisibleLearningUnits } = require('./subjectAccessService');

// Legacy tertiary files have numeric levels and no K–12 subject mapping. Never
// expose them to school learners, even when a caller bypasses the browse UI.
async function getResourceScope(models, user) {
  if (user?.role === 'admin') return null;
  const profile = user?.id ? await models.AcademicProfile.findOne({ where: { user_id: user.id } }) : null;
  const { units, placement } = await getVisibleLearningUnits(models, profile);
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
