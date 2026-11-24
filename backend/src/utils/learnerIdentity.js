// Account credentials belong to the account holder. A managed learner never
// needs a separate email, phone number, password, or authentication role.
const readLearnerIdentity = (user) => ({
  account_type: user?.preferences?.learner_identity?.account_type === 'guardian' ? 'guardian' : 'learner',
  learner_name: user?.preferences?.learner_identity?.learner_name || null
});

const validateLearnerIdentity = (body, current = {}) => {
  const accountType = body.account_type ?? current.account_type ?? 'learner';
  if (!['guardian', 'learner'].includes(accountType)) {
    throw Object.assign(new Error('Choose a parent / guardian or independent learner account.'), { statusCode: 400 });
  }
  const learnerName = String(body.learner_name ?? current.learner_name ?? '').trim();
  if (learnerName.length > 80 || (accountType === 'guardian' && !learnerName)) {
    throw Object.assign(new Error('Enter a learner name of 1 to 80 characters. A first name is enough.'), { statusCode: 400 });
  }
  return { account_type: accountType, learner_name: accountType === 'guardian' ? learnerName : null };
};

module.exports = { readLearnerIdentity, validateLearnerIdentity };
