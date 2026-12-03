// Free Learners get a weekly allowance of past papers; contributors do not.
const S = require('../contributionAccessService');

/** A tiny in-memory stand-in for the ContentEngagement model. */
const fakeEngagements = (seed = []) => {
  const rows = [...seed];
  return {
    rows,
    findAll: jest.fn(async ({ where }) => rows
      .filter((r) => r.user_id === where.user_id && r.metadata?.paper_unlock)
      .filter((r) => r.created_at >= where.created_at[Object.getOwnPropertySymbols(where.created_at)[0]])
      .sort((a, b) => a.created_at - b.created_at)),
    create: jest.fn(async (row) => { rows.push({ ...row, created_at: new Date() }); return row; }),
  };
};

const freeUser = { id: 'u1', current_plan: 'Basic Student' };
const helper = { id: 'u2', subscription: { plan: { name: 'Serious Student' } } };

describe('contributionAccessService', () => {
  const OLD_ENV = process.env.FREE_PAPERS_PER_WEEK;
  beforeEach(() => { process.env.FREE_PAPERS_PER_WEEK = '2'; });
  afterAll(() => { process.env.FREE_PAPERS_PER_WEEK = OLD_ENV; });

  it('treats any non-free plan, and admins, as contributors', () => {
    expect(S.isContributor(freeUser)).toBe(false);
    expect(S.isContributor(helper)).toBe(true);
    expect(S.isContributor({ id: 'a', role: 'admin' })).toBe(true);
    expect(S.isContributor(null)).toBe(false);
  });

  it('lets a free learner open papers up to the limit, then stops them', async () => {
    const model = fakeEngagements();
    expect((await S.claimPaper(model, freeUser, 'p1')).allowed).toBe(true);
    expect((await S.claimPaper(model, freeUser, 'p2')).allowed).toBe(true);
    const third = await S.claimPaper(model, freeUser, 'p3');
    expect(third.allowed).toBe(false);
    expect(third.allowance).toMatchObject({ limit: 2, used: 2, remaining: 0 });
  });

  it('never charges a slot twice for reopening the same paper', async () => {
    const model = fakeEngagements();
    await S.claimPaper(model, freeUser, 'p1');
    await S.claimPaper(model, freeUser, 'p1');
    expect(model.create).toHaveBeenCalledTimes(1);
    await S.claimPaper(model, freeUser, 'p2');
    expect((await S.claimPaper(model, freeUser, 'p1')).allowed).toBe(true);
  });

  it('frees slots once unlocks are older than 7 days', async () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const model = fakeEngagements([
      { user_id: 'u1', content_id: 'old1', metadata: { paper_unlock: true }, created_at: eightDaysAgo },
      { user_id: 'u1', content_id: 'old2', metadata: { paper_unlock: true }, created_at: eightDaysAgo },
    ]);
    expect((await S.claimPaper(model, freeUser, 'p9')).allowed).toBe(true);
  });

  it('does not meter guests or contributors', async () => {
    const model = fakeEngagements();
    expect(await S.claimPaper(model, null, 'p1')).toEqual({ allowed: true, allowance: null });
    expect(await S.claimPaper(model, helper, 'p1')).toEqual({ allowed: true, allowance: null });
    expect(model.create).not.toHaveBeenCalled();
  });

  it('strips questions from a paper listing but keeps the count', () => {
    const summary = S.toPaperSummary({
      id: 'p1', title: 'Paper', questions: [{ q: 1 }, { q: 2 }],
      metadata: { class_level_code: 'JHS3', quiz: { questions: [{ q: 1 }], duration: 60 } },
    });
    expect(summary.questions).toEqual([]);
    expect(summary.question_count).toBe(2);
    expect(summary.metadata.quiz.questions).toBeUndefined();
    expect(summary.metadata.quiz.duration).toBe(60);
    expect(summary.metadata.class_level_code).toBe('JHS3');
  });

  it('builds a paywall body the frontend can key on', () => {
    expect(S.paywallBody('premium')).toMatchObject({ code: 'CONTRIBUTION_REQUIRED', reason: 'premium' });
    expect(S.paywallBody('paper_limit', { limit: 2 }).error).toMatch(/2 free past papers/);
  });
});
