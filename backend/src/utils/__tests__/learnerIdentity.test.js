const { validateLearnerIdentity, readLearnerIdentity } = require('../learnerIdentity');
const { serializeAuthUser } = require('../onboarding');

describe('account owner and managed learner', () => {
  it('keeps existing learner accounts compatible', () => {
    expect(readLearnerIdentity({ full_name: 'Ama' })).toEqual({ account_type: 'learner', learner_name: null });
    expect(validateLearnerIdentity({})).toEqual({ account_type: 'learner', learner_name: null });
  });
  it('requires only a nickname for a guardian-managed learner', () => {
    expect(validateLearnerIdentity({ account_type: 'guardian', learner_name: '  Kofi  ' }))
      .toEqual({ account_type: 'guardian', learner_name: 'Kofi' });
    for (const learner_name of ['', ' ', 'a'.repeat(81)]) {
      expect(() => validateLearnerIdentity({ account_type: 'guardian', learner_name })).toThrow();
    }
  });
  it('never turns an account type into an administrative role', () => {
    for (const account_type of ['admin', 'child', 'parent', {}, false]) {
      expect(() => validateLearnerIdentity({ account_type })).toThrow();
    }
  });
  it('updates a learner name without losing the guardian account type', () => {
    expect(validateLearnerIdentity({ learner_name: 'Esi' }, { account_type: 'guardian', learner_name: 'Ama' }))
      .toEqual({ account_type: 'guardian', learner_name: 'Esi' });
  });
  it('serializes the account owner and learner separately after sign-in', () => {
    const user = { id: 'owner', role: 'student', full_name: 'Parent Name', email: 'parent@example.test',
      preferences: { learner_identity: { account_type: 'guardian', learner_name: 'Ama' } } };
    const result = serializeAuthUser(user, {});
    expect(result).toMatchObject({ full_name: 'Parent Name', learner_name: 'Ama', account_type: 'guardian', role: 'student' });
    expect(result.preferences).toBeUndefined();
  });
});
