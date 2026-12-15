// A short note about contribution plans, written to the parent or guardian.
//
// Learnda's learners are children, so this never asks the child for money or
// suggests learning stops without a plan. It explains what running Learnda
// costs, what a plan adds, and leaves the decision with the adult.
// The words live in utils/contributionAppeal.js.
import { Link } from 'react-router-dom';
import { MdFamilyRestroom } from 'react-icons/md';
import { APPEAL } from '../../utils/contributionAppeal';
import './ContributionAppeal.css';

export default function ContributionAppeal({
  className = '',
  showPlansCta = false,
  heading = APPEAL.eyebrow,
  variant = 'short',
}) {
  const full = variant === 'full';
  return (
    <aside className={`contribution-appeal ${full ? 'contribution-appeal--full' : ''} ${className}`.trim()}>
      <span className="contribution-appeal__icon" aria-hidden="true"><MdFamilyRestroom /></span>
      <div className="contribution-appeal__content">
        {heading ? <h2 className="contribution-appeal__heading">{heading}</h2> : null}
        {full ? (
          <>
            {APPEAL.paragraphs.map((text) => <p key={text}>{text}</p>)}
            <ul className="contribution-appeal__costs">
              {APPEAL.costs.map((cost) => (
                <li key={cost.label}><strong>{cost.label}</strong> {cost.detail}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>{APPEAL.paragraphs[1]}</p>
        )}
      </div>
      {showPlansCta && (
        <Link to="/pricing" className="contribution-appeal__button">See payment plans</Link>
      )}
    </aside>
  );
}
