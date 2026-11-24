jest.mock('../subjectAccessService', () => ({ getVisibleLearningUnits: jest.fn() }));
const { getVisibleLearningUnits } = require('../subjectAccessService');
const { getResourceScope, canReadResource, resourceScopeWhere } = require('../resourceAccessService');
const { Op } = require('sequelize');

describe('school resource access', () => {
  const models = { AcademicProfile: { findOne: jest.fn().mockResolvedValue({ class_level: 'B3' }) } };
  beforeEach(() => jest.clearAllMocks());
  it('rejects guests and learners without class placement', async () => {
    getVisibleLearningUnits.mockResolvedValue({ units: [], placement: null });
    const scope = await getResourceScope(models, null);
    expect(models.AcademicProfile.findOne).not.toHaveBeenCalled();
    expect(canReadResource(scope, { level: 'B3', course: 'Mathematics' })).toBe(false);
  });
  it('never offers exams or papers to Kindergarten', async () => {
    getVisibleLearningUnits.mockResolvedValue({ units: [{ name: 'Numeracy' }], placement: { classLevel: 'KG2', levelGroup: 'KINDERGARTEN' } });
    expect(await getResourceScope(models, { id: 'learner' })).toEqual({ levels: [], subjects: [] });
  });
  it('allows current and earlier classes, rejects numeric tertiary and future levels', async () => {
    getVisibleLearningUnits.mockResolvedValue({ units: [{ name: 'Mathematics', slug: 'mathematics' }], placement: { classLevel: 'B3', levelGroup: 'PRIMARY' } });
    const scope = await getResourceScope(models, { id: 'learner' });
    expect(models.AcademicProfile.findOne).toHaveBeenCalledWith({ where: { user_id: 'learner' } });
    expect(canReadResource(scope, { level: 'B3', course: 'Mathematics' })).toBe(true);
    expect(canReadResource(scope, { level: 'B1', course: 'mathematics' })).toBe(true);
    for (const level of ['B4', 'JHS1', '100', null]) expect(canReadResource(scope, { level, course: 'Mathematics' })).toBe(false);
    expect(canReadResource(scope, { level: 'B3', course: 'Accounting' })).toBe(false);
    expect(resourceScopeWhere(scope).level[Op.in]).toEqual(['KG1', 'KG2', 'B1', 'B2', 'B3']);
  });
  it('leaves administrative resource management available', async () => {
    expect(await getResourceScope(models, { role: 'admin' })).toBeNull();
    expect(resourceScopeWhere(null)).toEqual({});
  });
});
