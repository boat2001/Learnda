// Public "Payment plans" page, open to visitors. Plans, prices and offers come
// from the founders' Learnda Vision document (the December 8 pricing
// proposal): Open, Essential, Plus and Premium, paid monthly or yearly (the
// document's weekly prices are left out for now).
// A paid plan the server answers without shows "Coming soon" instead of a
// checkout that fails (matched by name against the server's active plans); if
// the server cannot be reached, the buttons stay on.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAward, FiBookOpen, FiCheck, FiChevronDown, FiGift, FiHeart, FiStar, FiTrendingUp, FiUsers, FiCalendar } from 'react-icons/fi';
import BeeAvatar from '../components/bee/BeeAvatar';
import PageHeader from '../components/common/PageHeader';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { PLAN_CATALOG, formatCedis, priceForMonths } from '../utils/contributionPlans';
import './SharedPages.css';
import './Pricing.css';

// The plans and their wording come from the shared plan list; the icons are this page's.
const ICONS = { open: <FiBookOpen />, essential: <FiTrendingUp />, plus: <FiStar />, premium: <FiAward /> };
const PLANS = PLAN_CATALOG.map((plan) => ({
  ...plan,
  icon: ICONS[plan.key],
  prices: { month: plan.price, year: priceForMonths(plan.price, 12) },
}));

const PERIODS = [
  { key: 'month', label: 'Monthly', unit: '/ month' },
  { key: 'year', label: 'Yearly', unit: '/ year', note: '2 months free' },
];

// Ways to save: a big number on a coloured tile, then one short line.
const OFFERS = [
  { big: '30', small: 'days', title: 'Try Plus free', text: 'No payment details. After, you go back to Open and keep all your progress.', tone: 'green', icon: <FiGift /> },
  { big: '20%', small: 'off', title: 'Brothers and sisters', text: 'The highest-priced child pays full. Every other child gets 20% off.', tone: 'blue', icon: <FiUsers /> },
  { big: '10%', small: 'off', title: 'Invite a family', text: 'When they pay their first month, you both get 10% off your next renewal.', tone: 'orange', icon: <FiHeart /> },
  { big: '10%', small: 'off', title: 'Pay ahead', text: 'Pay for 3 or 6 months at once and pay 90% of the monthly total.', tone: 'amber', icon: <FiCalendar /> },
];

const FAQ = [
  ['How do I pay?', 'With Mobile Money or a card. You get a clear receipt, and we remind you before a plan ends.'],
  ['Can a parent pay for a child?', 'Yes. A parent or guardian can pay for their ward and control the plan.'],
  ['Do paid plans help win games or contests?', 'No. Paying never gives an advantage in challenges or championships.'],
  ['What happens if I stop paying?', 'You go back to Open. Your progress stays safe, and you can upgrade again any time.'],
];

export default function Pricing() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [period, setPeriod] = useState('month');
  const [live, setLive] = useState(null); // plan name -> monthly price, for plans on sale

  useEffect(() => {
    let cancelled = false;
    api.subscription.getPlans({ allowFailure: true, silent: true })
      .then((response) => {
        if (!cancelled && Array.isArray(response?.plans)) setLive(new Map(response.plans.map((plan) => [plan.name, Number(plan.price)])));
      })
      .catch(() => {}); // could not reach the server: leave the buttons on; checkout says if it fails
    return () => { cancelled = true; };
  }, []);

  const unit = PERIODS.find((p) => p.key === period);

  const choose = (plan) => {
    if (!isAuthenticated) {
      window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'register' }));
      return;
    }
    if (plan.prices.month > 0) navigate(`/upgrade?plan=${encodeURIComponent(plan.name)}&source=pricing`);
    else navigate('/');
  };

  return (
    <div className="page-shell footer-page pricing-page">
      <PageHeader icon="plans" title="Payment Plans" bee="Try Plus free!"
        description="Learn free with Open. Pay only for more, monthly or yearly." />

      <section className="page-section pricing-body" aria-label="Plans">
        <div className="pricing-periods" role="radiogroup" aria-label="How often to pay">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={period === p.key}
              className={period === p.key ? 'is-on' : ''} onClick={() => setPeriod(p.key)}>
              {p.label}{p.note ? <small>{p.note}</small> : null}
            </button>
          ))}
        </div>

        <div className="pricing-grid">
          {PLANS.map((plan) => {
            const paid = plan.prices.month > 0;
            const serverPrice = live?.get(plan.name);
            // A plan on sale uses the server's price; yearly is ten months of it.
            const monthly = serverPrice ?? plan.prices.month;
            const price = period === 'year' ? priceForMonths(monthly, 12) : monthly;
            // "Coming soon" only when the server answered without this plan.
            const comingSoon = paid && live !== null && serverPrice === undefined;
            const label = !paid ? (isAuthenticated ? 'Keep learning' : 'Start free')
              : comingSoon ? 'Coming soon' : `Choose ${plan.displayName}`;
            return (
              <article key={plan.name} className={`pricing-card${plan.popular ? ' is-popular' : ''}`} style={{ '--plan-color': plan.color }}>
                {plan.popular ? <span className="pricing-card__badge">Free for 30 days</span> : null}
                <div className="pricing-card__head">
                  <span className="pricing-card__icon" aria-hidden="true">{plan.icon}</span>
                  <div>
                    <h2>{plan.displayName}</h2>
                    <p>{plan.tagline}</p>
                  </div>
                </div>
                <p className="pricing-card__price">
                  <strong>{paid ? formatCedis(price) : 'Free'}</strong>
                  <span> {paid ? unit.unit : 'forever'}</span>
                </p>
                <button type="button" className={`btn ${paid ? 'btn-primary' : 'btn-secondary'} pricing-card__cta`}
                  disabled={comingSoon} onClick={() => choose(plan)}>
                  {label}
                </button>
                <p className="pricing-card__lead">{plan.lead}</p>
                <ul className="pricing-card__perks">
                  {plan.perks.map((perk) => <li key={perk}><FiCheck aria-hidden="true" /> {perk}</li>)}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section className="page-section pricing-offers" aria-labelledby="pricing-offers-title">
        <h2 id="pricing-offers-title" className="pricing-heading"><FiGift aria-hidden="true" /> Ways to save</h2>
        <div className="pricing-offers__grid">
          {OFFERS.map((offer) => (
            <article key={offer.title} className={`pricing-offer pricing-offer--${offer.tone}`}>
              <span className="pricing-offer__icon" aria-hidden="true">{offer.icon}</span>
              <p className="pricing-offer__big"><strong>{offer.big}</strong> <span>{offer.small}</span></p>
              <h3>{offer.title}</h3>
              <p>{offer.text}</p>
            </article>
          ))}
        </div>
        <p className="pricing-fineprint">One discount at a time: you always get the best one.</p>
      </section>

      <section className="page-section pricing-extras" aria-label="Help with costs">
        <article className="pricing-access">
          <span className="pricing-access__bee" aria-hidden="true"><BeeAvatar size={64} mood="speaking" /></span>
          <div>
            <h2>Money tight? We can help.</h2>
            <p>Learnda Access gives learners Essential for little or nothing, when funding allows. It is private, and nobody else can tell.</p>
            <button type="button" className="pricing-access__link" onClick={() => navigate('/contact')}>Ask about Learnda Access</button>
          </div>
        </article>
      </section>

      <section className="page-section pricing-faq" aria-labelledby="pricing-faq-title">
        <h2 id="pricing-faq-title" className="pricing-heading"><FiStar aria-hidden="true" /> Good to know</h2>
        <div className="pricing-faq__list">
          {FAQ.map(([q, a], index) => (
            <details key={q} className="pricing-faq__item" open={index === 0}>
              <summary>{q}<FiChevronDown aria-hidden="true" /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
