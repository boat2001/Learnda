// Free roam: any published lesson, quiz or past question opens for anyone,
// signed in or not, at any class level. A learner's home class only shapes
// what their feed puts first; it never decides what they may open.
const db = require('../models');
const { findById } = require('../utils/contentLookup');
const { getVisibleLearningUnits } = require('../services/subjectAccessService');

/**
 * Narrows a signed-in learner's feed to their home subjects, so it stays
 * relevant. Guests, unplaced learners and admins get the whole catalogue.
 */
async function buildFeedScope(user) {
  if (!user?.id || user.role === 'admin') return { where: '', replacements: {} };
  const profile = await db.AcademicProfile.findOne({ where: { user_id: user.id } });
  const { units, placement } = await getVisibleLearningUnits(db, profile);
  if (!placement || !units.length) return { where: '', replacements: {} };
  return {
    where: `AND ((ac.content_type = 'text_item' AND COALESCE(ac.subtype, '') NOT IN ('quiz', 'past_question')) OR (
      EXISTS (SELECT 1 FROM lessons l WHERE l.id = ac.id AND l.learning_unit_id IN (:_visibleUnits))
      OR ac.metadata->>'learning_unit_id' IN (:_visibleUnitStrings)
      OR ac.metadata->>'subject_slug' IN (:_visibleSlugs)
    ))`,
    replacements: { _visibleUnits: units.map(unit => unit.id), _visibleUnitStrings: units.map(unit => String(unit.id)), _visibleSlugs: units.map(unit => unit.slug) },
  };
}

/** Loads the content row for :id. Only unpublished or missing content is refused. */
async function academicContentAccess(req, res, next) {
  if (req.user?.role === 'admin') return next();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid content ID' });
  const row = await findById(db, req.params.id);
  if (!row || row.status !== 'published') return res.status(404).json({ success: false, error: 'Content not found' });
  req.contentRow = row;
  return next();
}

module.exports = { academicContentAccess, buildFeedScope };
