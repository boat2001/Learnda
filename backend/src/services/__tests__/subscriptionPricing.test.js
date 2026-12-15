// Paying ahead: 3 or 6 months cost 90%, a year costs ten months. The Payment
// plans page and the checkout screen promise these amounts.
const db = require('../../models');
const subscriptionService = require('../subscriptionService');

afterAll(() => db.sequelize.close());

describe('priceForMonths', () => {
  it.each([
    [10, 1, 10], [10, 2, 20], [10, 3, 27], [10, 6, 54], [10, 12, 100],
    [50, 3, 135], [50, 12, 500], [100, 6, 540], [100, 12, 1000],
  ])('GH₵%p a month for %p months costs GH₵%p', (monthly, months, total) => {
    expect(subscriptionService.priceForMonths(monthly, months)).toBe(total);
  });

  it('charges a new paid plan with the discount', async () => {
    jest.spyOn(subscriptionService, 'getActiveSubscriptionForBilling').mockResolvedValue(null);
    const context = await subscriptionService.resolveBillingContext({
      userId: 'u1', targetPlan: { id: 'plus', name: 'Plus', price: 50 }, durationMonths: 12,
    });
    expect(context).toMatchObject({ billingKind: 'new_subscription', baseAmount: 500, chargedDurationMonths: 12 });
  });

  it('charges a move up from the free plan with the discount', async () => {
    jest.spyOn(subscriptionService, 'getActiveSubscriptionForBilling').mockResolvedValue({ plan_id: 'free', plan: { id: 'free', price: 0 } });
    const context = await subscriptionService.resolveBillingContext({
      userId: 'u1', targetPlan: { id: 'essential', name: 'Essential', price: 10 }, durationMonths: 6,
    });
    expect(context.baseAmount).toBe(54);
  });
});
