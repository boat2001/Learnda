// Checkout for a payment plan, as a page (/upgrade) or a modal: pick how long
// to pay for, see what the plan gives, then pay through Paystack. Kept simple
// and friendly, in the Payment plans page's look: the plan's colour, chunky
// cards, and the Bee cheering the choice on.
//
// Amounts come from utils/billingUpgrade (3 or 6 months save 10%, a year costs
// ten months); the server charges the same. Moving up mid-period shows the
// prorated difference instead of the length picker.
import { useEffect } from 'react';
import {
  FiArrowLeft,
  FiAward,
  FiBookOpen,
  FiCheck,
  FiLock,
  FiStar,
  FiTrendingUp,
  FiX,
} from 'react-icons/fi';
import BeeAvatar from '../bee/BeeAvatar';
import { lockBodyScroll } from '../../utils/bodyScrollLock';
import { formatGhsAmount, getUpgradeBillingPreview } from '../../utils/billingUpgrade';
import { BILLING_DURATIONS, getPlanCopy, priceForMonths } from '../../utils/contributionPlans';
import './UpgradeBillingModal.css';
import './PlanCheckout.css';

const ICONS = { open: FiBookOpen, essential: FiTrendingUp, plus: FiStar, premium: FiAward };

export default function UpgradeBillingModal({
  isOpen,
  currentPlanName,
  currentPlanPrice,
  targetPlan,
  durationMonths,
  onDurationChange,
  subscriptionDetails,
  invoices,
  onClose,
  onConfirm,
  isProcessing = false,
  error = '',
  variant = 'modal',
}) {
  const isPage = variant === 'page';

  useEffect(() => {
    if (!isOpen) return undefined;
    const releaseBodyScroll = isPage ? () => {} : lockBodyScroll();
    const handleEscape = (event) => {
      if (event.key === 'Escape' && !isProcessing) onClose?.();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      releaseBodyScroll();
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, isPage, isProcessing, onClose]);

  if (!isOpen || !targetPlan) return null;

  const activeMonths = durationMonths ?? 1;
  const preview = getUpgradeBillingPreview({
    currentPlanName,
    currentPlanPrice,
    targetPlanName: targetPlan.name,
    targetPlanPrice: targetPlan.price,
    durationMonths: activeMonths,
    subscriptionDetails,
    invoices,
  });
  const plan = getPlanCopy(targetPlan.name);
  const Icon = ICONS[plan.key] || FiStar;
  const chosen = BILLING_DURATIONS.find((option) => option.months === activeMonths) || BILLING_DURATIONS[0];
  const lengthLabel = preview.isProratedUpgrade ? 'the rest of this period' : chosen.label;

  const content = (
    <div
      className="plan-checkout"
      role="dialog"
      aria-modal={isPage ? undefined : 'true'}
      aria-labelledby="plan-checkout-title"
      style={{ '--plan-color': plan.color }}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="plan-checkout__top">
        <button type="button" className="plan-checkout__back" onClick={onClose} disabled={isProcessing}
          aria-label={isPage ? 'Go back' : 'Close'}>
          {isPage ? <FiArrowLeft aria-hidden /> : <FiX aria-hidden />}
        </button>
        <div className="plan-checkout__bee" aria-hidden="true">
          <span className="plan-checkout__bubble">Great pick!</span>
          <BeeAvatar size={52} mood="speaking" />
        </div>
      </div>

      <header className="plan-checkout__head">
        <span className="plan-checkout__icon" aria-hidden="true"><Icon /></span>
        <div>
          <h2 id="plan-checkout-title">Get {plan.displayName}</h2>
          <p>{plan.tagline}</p>
        </div>
      </header>

      {preview.isProratedUpgrade ? (
        <section className="plan-checkout__section" aria-label="Moving up">
          <h3><span className="plan-checkout__step">1</span> Moving up</h3>
          <p className="plan-checkout__note">
            You only pay the difference for the time left on your current plan.
            It still renews on {preview.periodEndLabel || 'the same day'}.
          </p>
        </section>
      ) : (
        <section className="plan-checkout__section" aria-labelledby="plan-checkout-length">
          <h3 id="plan-checkout-length"><span className="plan-checkout__step">1</span> How long?</h3>
          <div className="plan-checkout__lengths" role="radiogroup" aria-labelledby="plan-checkout-length">
            {BILLING_DURATIONS.map(({ months, label, note }) => (
              <button
                key={months}
                type="button"
                role="radio"
                aria-checked={activeMonths === months}
                className={`plan-checkout__length${activeMonths === months ? ' is-on' : ''}`}
                onClick={() => onDurationChange?.(months)}
                disabled={isProcessing}
              >
                {note ? <span className="plan-checkout__save">{note}</span> : null}
                <strong>{label}</strong>
                <span>{formatGhsAmount(priceForMonths(targetPlan.price, months))}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {plan.perks?.length ? (
        <section className="plan-checkout__section" aria-labelledby="plan-checkout-perks">
          <h3 id="plan-checkout-perks"><span className="plan-checkout__step">2</span> What you get</h3>
          <ul className="plan-checkout__perks">
            {plan.perks.map((perk) => <li key={perk}><FiCheck aria-hidden /> {perk}</li>)}
          </ul>
        </section>
      ) : null}

      <footer className="plan-checkout__pay">
        <div className="plan-checkout__total">
          <span>Total today</span>
          <strong>{formatGhsAmount(preview.amountDue)}</strong>
          <small>
            {plan.displayName} for {lengthLabel}
            {preview.savedAmount > 0 && !preview.isProratedUpgrade ? <em> · you save {formatGhsAmount(preview.savedAmount)}</em> : null}
          </small>
        </div>
        {error ? <p className="plan-checkout__error" role="alert">{error}</p> : null}
        <button type="button" className="plan-checkout__cta" onClick={onConfirm} disabled={isProcessing}>
          {isProcessing ? 'Opening payment…' : `Pay ${formatGhsAmount(preview.amountDue)}`}
        </button>
        <p className="plan-checkout__fine">
          <FiLock aria-hidden /> Mobile Money or card, through Paystack. A small provider charge is added there.
        </p>
      </footer>
    </div>
  );

  if (isPage) {
    return <main className="upgrade-billing-page">{content}</main>;
  }

  return (
    <div className="upgrade-billing-modal-overlay" onClick={() => { if (!isProcessing) onClose?.(); }}>
      {content}
    </div>
  );
}
