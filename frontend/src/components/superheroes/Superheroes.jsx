// Superheroes: people who bring their friends to Learnda. A friend counts once
// they register through your invite link and finish a lesson.
//
// HeroCard   your own level, friends brought in and the way to the next level
// HeroWall   everyone, grouped by level, Legends first (the Team page)
import { useEffect, useState } from 'react';
import api, { resolveUploadUrl } from '../../services/api';
import UserAvatar from '../common/UserAvatar';
import { HERO_LEVELS, heroLevel } from '../../constants/ladders';
import './Superheroes.css';

/** The five levels in a row, with the reached ones lit up. */
function HeroLadder({ friends = 0 }) {
  return (
    <ol className="hero-ladder" aria-label="Superhero levels">
      {HERO_LEVELS.map((level) => {
        const reached = friends >= level.min;
        return (
          <li key={level.key} className={reached ? 'is-reached' : ''} style={{ '--hero-color': level.color }} title={`${level.name}: ${level.min} friend${level.min === 1 ? '' : 's'}. ${level.line}`}>
            <span className="hero-ladder__emoji" aria-hidden="true">{level.emoji}</span>
            <strong>{level.name}</strong>
            <small>{level.min} friend{level.min === 1 ? '' : 's'}</small>
          </li>
        );
      })}
    </ol>
  );
}

export function HeroCard({ friends = 0, waiting = 0 }) {
  const { current, next, percent, toNext } = heroLevel(friends);
  return (
    <section className="hero-card" style={{ '--hero-color': (current || HERO_LEVELS[0]).color }} aria-labelledby="hero-card-title">
      <div className="hero-card__top">
        <span className="hero-card__emoji" aria-hidden="true">{current ? current.emoji : '🦸'}</span>
        <div>
          <p className="hero-card__eyebrow">{current ? 'Your superhero level' : 'Become a superhero'}</p>
          <h2 id="hero-card-title" className="hero-card__title">{current ? current.name : 'Bring your first friend'}</h2>
          <p className="hero-card__line">{current ? current.line : 'Share your link. When a friend signs up and finishes a lesson, you join our superheroes.'}</p>
        </div>
        <div className="hero-card__count">
          <strong>{friends}</strong>
          <small>friend{friends === 1 ? '' : 's'} brought in</small>
        </div>
      </div>
      {next && (
        <div className="hero-card__progress">
          <span className="hero-card__track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress to ${next.name}`}>
            <span style={{ width: `${percent}%` }} />
          </span>
          <p><strong>{toNext}</strong> more friend{toNext === 1 ? '' : 's'} to {next.emoji} {next.name}</p>
        </div>
      )}
      {waiting > 0 && (
        <p className="hero-card__waiting">⏳ {waiting} friend{waiting === 1 ? ' has' : 's have'} signed up and will count once they finish a lesson.</p>
      )}
      <HeroLadder friends={friends} />
    </section>
  );
}

export function HeroWall() {
  const [heroes, setHeroes] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.rewards.getSuperheroes()
      .then((result) => { if (!cancelled) setHeroes(Array.isArray(result?.superheroes) ? result.superheroes : []); })
      .catch(() => { if (!cancelled) setHeroes([]); });
    return () => { cancelled = true; };
  }, []);

  if (heroes === null) return <p className="hero-wall__empty">Gathering our superheroes…</p>;
  if (heroes.length === 0) {
    return <p className="hero-wall__empty">No superheroes yet. Bring a friend to Learnda and be the very first! 🦸</p>;
  }

  // Strongest level first; within a level, most friends first (the server's order).
  const groups = [...HERO_LEVELS].reverse()
    .map((level) => ({ level, people: heroes.filter((h) => heroLevel(h.friends).current?.key === level.key) }))
    .filter((group) => group.people.length > 0);

  return (
    <div className="hero-wall">
      {groups.map(({ level, people }) => (
        <section key={level.key} className="hero-wall__group" style={{ '--hero-color': level.color }} aria-labelledby={`hero-wall-${level.key}`}>
          <h3 id={`hero-wall-${level.key}`} className="hero-wall__title">
            <span aria-hidden="true">{level.emoji}</span> {level.name}s
            <small>{level.min}+ friend{level.min === 1 ? '' : 's'} each</small>
          </h3>
          <ul className="hero-wall__people">
            {people.map((person) => (
              <li key={person.id} className="hero-wall__person">
                <span className="hero-wall__avatar"><UserAvatar src={person.avatar_url ? resolveUploadUrl(person.avatar_url) : ''} name={person.full_name || 'Superhero'} /></span>
                <span className="hero-wall__name">{person.full_name || 'Superhero'}</span>
                <span className="hero-wall__friends">{person.friends} friend{person.friends === 1 ? '' : 's'}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
