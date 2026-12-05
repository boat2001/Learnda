// Free roam (§1, §6.3): every class is open to everyone. The access map only
// labels a class relative to the learner's home class; nothing is ever locked.
const S = require('../subjectAccessService');
const { CLASS_LEVEL_CODES, ACCESS_MODES } = require('../../config/educationStructure');

describe('§6.3 getClassLevelAccessMap', () => {
  const map = S.getClassLevelAccessMap('B3');

  it('returns every class level, in progression order', () => {
    expect(map).toHaveLength(CLASS_LEVEL_CODES.length);
    expect(map.map((m) => m.code)).toEqual([...CLASS_LEVEL_CODES]);
  });

  it('marks the home class CURRENT, earlier REVISION, later AHEAD', () => {
    expect(map.find((m) => m.code === 'B3').access).toBe(ACCESS_MODES.CURRENT);
    expect(map.find((m) => m.code === 'B1').access).toBe(ACCESS_MODES.REVISION);
    expect(map.find((m) => m.code === 'B4').access).toBe(ACCESS_MODES.AHEAD);
    expect(map.find((m) => m.code === 'SHS3').access).toBe(ACCESS_MODES.AHEAD);
  });

  it('gives a guest every class, marked OPEN', () => {
    const guest = S.getClassLevelAccessMap(null);
    expect(guest.map((m) => m.code)).toEqual([...CLASS_LEVEL_CODES]);
    guest.forEach((m) => expect(m.access).toBe(ACCESS_MODES.OPEN));
  });
});

describe('resolvePlacement', () => {
  it('reads a nested academic_profile, a bare profile, or a Sequelize instance', () => {
    expect(S.resolvePlacement({ academic_profile: { class_level: 'JHS2' } }).classLevel).toBe('JHS2');
    expect(S.resolvePlacement({ class_level: 'B5' }).classLevel).toBe('B5');
    expect(S.resolvePlacement({ get: () => ({ class_level: 'SHS1', pathway_id: 'p1' }) }).pathwayId).toBe('p1');
  });

  it('derives the level group from the class', () => {
    expect(S.resolvePlacement({ class_level: 'KG2' }).levelGroup).toBe('KINDERGARTEN');
    expect(S.resolvePlacement({ class_level: 'B4' }).levelGroup).toBe('PRIMARY');
    expect(S.resolvePlacement({ class_level: 'SHS3' }).levelGroup).toBe('SHS');
  });

  it('returns null rather than a partial placement', () => {
    expect(S.resolvePlacement(null)).toBeNull();
    expect(S.resolvePlacement({})).toBeNull();
    expect(S.resolvePlacement({ class_level: null })).toBeNull();
    expect(S.resolvePlacement({ class_level: 'P4' })).toBeNull();
  });
});

describe('canOpenContent', () => {
  it('opens every real class, whatever the home class', () => {
    CLASS_LEVEL_CODES.forEach((home) => {
      CLASS_LEVEL_CODES.forEach((content) => {
        expect(S.canOpenContent(home, content)).toBe(true);
      });
    });
  });

  it('opens content for guests', () => {
    expect(S.canOpenContent(null, 'SHS2')).toBe(true);
  });

  it('refuses codes that are not real classes', () => {
    expect(S.canOpenContent('B3', null)).toBe(false);
    expect(S.canOpenContent('B3', 'P3')).toBe(false);
  });
});

describe('groupUnitsByRuleGroup', () => {
  it('buckets units by their pathway rule group', () => {
    const grouped = S.groupUnitsByRuleGroup([
      { slug: 'mathematics', rule_group: 'CORE' },
      { slug: 'english', rule_group: 'CORE' },
      { slug: 'biology', rule_group: 'SCIENCE_ELECTIVE' },
    ]);
    expect(grouped.CORE.map((u) => u.slug)).toEqual(['mathematics', 'english']);
    expect(grouped.SCIENCE_ELECTIVE.map((u) => u.slug)).toEqual(['biology']);
    expect(grouped.HUMANITIES_ELECTIVE).toEqual([]);
  });

  it('defaults an untagged unit to CORE rather than dropping it', () => {
    const grouped = S.groupUnitsByRuleGroup([{ slug: 'mathematics' }]);
    expect(grouped.CORE.map((u) => u.slug)).toEqual(['mathematics']);
  });
});


describe('subject slug resolution', () => {
  it('selects the JHS record when the same subject slug exists in Primary', async () => {
    const primary = { id: 'primary-english', level_group: 'PRIMARY' };
    const jhs = { id: 'jhs-english', level_group: 'JHS' };
    const models = { LearningUnit: { findOne: jest.fn(({ where }) => Promise.resolve(where.level_group === 'JHS' ? jhs : primary)) } };
    await expect(S.findLearningUnitBySlug(models, 'english', 'JHS1')).resolves.toBe(jhs);
    expect(models.LearningUnit.findOne).toHaveBeenCalledWith({ where: { slug: 'english', is_active: true, level_group: 'JHS' } });
    await expect(S.findLearningUnitBySlug(models, 'english', 'B1')).resolves.toBe(primary);
  });
});
