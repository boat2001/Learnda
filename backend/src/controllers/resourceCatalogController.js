const models = require('../models');
const { normalizeClassLevelCode } = require('../config/educationStructure');
const { getVisibleLearningUnits, getUnitsTaughtAt } = require('../services/subjectAccessService');
const { listCatalog } = require('../services/resourceCatalogService');
const { getLibraryFile } = require('../services/resourceLibraryService');

async function visibleFiles(req) {
    let classLevel;
    let units = [];
    if (req.user?.id) {
      const profile = await models.AcademicProfile.findOne({ where: { user_id: req.user.id } });
      const visible = await getVisibleLearningUnits(models, profile);
      classLevel = visible.placement?.classLevel;
      units = visible.units;
    } else {
      classLevel = normalizeClassLevelCode(req.query.class_level);
      if (classLevel) units = await getUnitsTaughtAt(models, classLevel);
    }
    return listCatalog({ classLevel, subjects: units.flatMap((unit) => [unit.slug, unit.name]),
      filters: req.query, admin: req.user?.role === 'admin', localOnly: true });
}

async function list(req, res) {
  try {
    const files = await visibleFiles(req);
    res.json({ success: true, files, total: files.length });
  } catch (error) {
    console.error('Resource catalog error:', error);
    res.status(500).json({ success: false, error: 'Failed to load the resource catalogue' });
  }
}

async function download(req, res) {
  try {
    const item = (await visibleFiles(req)).find((file) => file.id === req.params.id);
    if (!item) return res.status(404).json({ success: false, error: 'Resource not available for your class and subjects' });
    const local = getLibraryFile(item.id);
    if (!local) return res.status(404).json({ success: false, error: 'The resource file is not available on this server yet' });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.download(local.absolutePath, item.file_name, (error) => {
      if (error && !res.headersSent) res.status(500).json({ success: false, error: 'Download interrupted. Please try again.' });
    });
  } catch (error) {
    console.error('Library download error:', error);
    if (!res.headersSent) res.status(500).json({ success: false, error: 'Failed to download the resource' });
  }
}

module.exports = { list, download };
