jest.mock('../../models', () => ({ AcademicProfile: { findOne: jest.fn() } }));
jest.mock('../../services/subjectAccessService', () => ({ getVisibleLearningUnits: jest.fn(), getUnitsTaughtAt: jest.fn() }));
const models = require('../../models');
const { getVisibleLearningUnits, getUnitsTaughtAt } = require('../../services/subjectAccessService');
const controller = require('../resourceCatalogController');
const catalog = require('../../data/resource_catalog.json');
const { getLibraryFile } = require('../../services/resourceLibraryService');

const response = () => ({ json: jest.fn(), status: jest.fn().mockReturnThis() });
beforeEach(() => jest.clearAllMocks());

it('shows a guest the existing syllabus for their selected class', async () => {
  getUnitsTaughtAt.mockResolvedValue([{ slug: 'mathematics', name: 'Mathematics' }]);
  const res = response();
  await controller.list({ query: { class_level: 'jhs1', category: 'course_outline' } }, res);
  expect(getUnitsTaughtAt).toHaveBeenCalledWith(models, 'JHS1');
  const body = res.json.mock.calls[0][0];
  expect(body.success).toBe(true);
  expect(body.files.length).toBeGreaterThan(0);
  expect(body.files.every((file) => file.subject_slug === 'mathematics' && file.category === 'course_outline')).toBe(true);
});

it('uses the signed-in learner placement and subjects instead of a requested future class', async () => {
  const profile = { class_level: 'B2' };
  models.AcademicProfile.findOne.mockResolvedValue(profile);
  getVisibleLearningUnits.mockResolvedValue({ placement: { classLevel: 'B2' }, units: [{ slug: 'mathematics', name: 'Mathematics' }] });
  const res = response();
  await controller.list({ user: { id: 'learner' }, query: { class_level: 'SHS3', category: 'exam' } }, res);
  expect(getVisibleLearningUnits).toHaveBeenCalledWith(models, profile);
  expect(getUnitsTaughtAt).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith({ success: true, files: [], total: 0 });
});

it('does not expose the entire catalogue when a guest has no class', async () => {
  const res = response();
  await controller.list({ query: {} }, res);
  expect(getUnitsTaughtAt).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith({ success: true, files: [], total: 0 });
});

it('downloads the saved PDF through our backend instead of redirecting to its publisher', async () => {
  const item = catalog.items.find((file) => file.subject_slug === 'mathematics' && file.class_levels.includes('JHS1') && getLibraryFile(file.id));
  expect(item).toBeDefined();
  getUnitsTaughtAt.mockResolvedValue([{ slug: 'mathematics', name: 'Mathematics' }]);
  const res = { ...response(), setHeader: jest.fn(), download: jest.fn() };
  await controller.download({ query: { class_level: 'JHS1' }, params: { id: item.id } }, res);
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  expect(res.download).toHaveBeenCalledWith(getLibraryFile(item.id).absolutePath, expect.stringMatching(/\.pdf$/), expect.any(Function));
});

it('rejects a direct download for a future class even when the PDF exists locally', async () => {
  const item = catalog.items.find((file) => file.subject_slug === 'mathematics' && file.level === 'JHS1');
  getUnitsTaughtAt.mockResolvedValue([{ slug: 'mathematics', name: 'Mathematics' }]);
  const res = { ...response(), download: jest.fn() };
  await controller.download({ query: { class_level: 'B2' }, params: { id: item.id } }, res);
  expect(res.status).toHaveBeenCalledWith(404);
  expect(res.download).not.toHaveBeenCalled();
});
