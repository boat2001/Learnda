import { isPaidPlanName } from './contributionPlans';

export const getPlanTierClass = () => 'plan-tier-basic';

// Any paid plan, current (Essential, Plus, Premium) or old (Helper, Hero).
// Anything else, including guests and the free Open plan, counts as "free".
export const isPaidPlan = (planName) => isPaidPlanName(planName);
