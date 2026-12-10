// The learner's progress at a glance, at the top of the header profile menu:
// their category (Starter … Genius), stars, how far to the next category,
// streak, and their superhero level once they have brought a friend in.
import { useEffect, useState } from 'react';
import { useGamification } from '../../hooks/useGamification';
import { learnerTier, heroLevel } from '../../constants/ladders';
import api from '../../services/api';
import './AccountProgress.css';

export default function AccountProgress({ onOpen }) {
  const { xp, streak } = useGamification();
  const [friends, setFriends] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.rewards.getMyHero()
      .then((result) => { if (!cancelled && result?.success) setFriends(Number(result.friends) || 0); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const stars = Math.max(0, Number(xp) || 0);
  const { current, next, percent, toNext } = learnerTier(stars);
  const hero = heroLevel(friends).current;

  return (
    <button type="button" className="acct-progress" onClick={onOpen} style={{ '--tier-color': current.color }}>
      <span className="acct-progress__top">
        <span className="acct-progress__badge" aria-hidden="true">{current.emoji}</span>
        <span className="acct-progress__tier">
          <small>You are a</small>
          <strong>{current.name}</strong>
        </span>
        <span className="acct-progress__stars" title="Your stars">⭐ {stars.toLocaleString()}</span>
      </span>
      <span className="acct-progress__track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={next ? `Progress to ${next.name}` : 'Top category reached'}>
        <span style={{ width: `${percent}%` }} />
      </span>
      <span className="acct-progress__foot">
        <span>{next ? <><strong>{toNext.toLocaleString()}</strong> stars to {next.emoji} {next.name}</> : 'Top of the ladder. Genius!'}</span>
        {Number(streak) > 0 && <span className="acct-progress__chip">🔥 {streak}</span>}
        {hero && <span className="acct-progress__chip acct-progress__chip--hero" title={`${friends} friend${friends === 1 ? '' : 's'} brought in`}>{hero.emoji} {hero.name}</span>}
      </span>
    </button>
  );
}
