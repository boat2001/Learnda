// Shown in place of content that is behind the contribution wall, or (for a
// guest's second past paper) behind a free account. The full plans live in the
// contribution modal; this panel explains why and links to it.
import { Link } from 'react-router-dom';
import { MdLock, MdPersonAdd } from 'react-icons/md';
import { getWallCopy, openContributionWall } from '../../utils/contributionAppeal';
import { openAuth } from '../../utils/guestProgress';
import './ContributionWallPanel.css';

/** True for an API error raised by a contribution paywall (see contributionAccessService). */
export const isContributionRequired = (error) => error?.data?.code === 'CONTRIBUTION_REQUIRED';

export default function ContributionWallPanel({ reason, allowance = null, source = 'content_wall' }) {
  const copy = getWallCopy(reason, allowance);

  return (
    <section className="contribution-wall" aria-labelledby="contribution-wall-panel-title">
      <span className="contribution-wall__icon" aria-hidden="true">
        {copy.needsAccountOnly ? <MdPersonAdd /> : <MdLock />}
      </span>
      <h1 id="contribution-wall-panel-title" className="contribution-wall__title">{copy.title}</h1>
      <p className="contribution-wall__sub">{copy.sub}</p>

      <div className="contribution-wall__actions">
        {copy.needsAccountOnly ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => openAuth('register')}>
              Create a free account
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => openAuth('login')}>
              Sign in
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openContributionWall({ reason, allowance, source })}
            >
              See contribution plans
            </button>
            <Link to="/learn" className="btn btn-secondary">Keep learning for free</Link>
          </>
        )}
      </div>
    </section>
  );
}
