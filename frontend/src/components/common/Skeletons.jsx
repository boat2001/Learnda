// Loading placeholders shaped like the page that is on its way, so nothing
// jumps when it arrives. They use the theme colours (dark mode follows) and a
// soft shimmer that stops for reduced motion.
import './Skeletons.css';
import LoadingBuddy from './LoadingBuddy';

/** One grey shape. `w` and `h` take any CSS length. */
export function Sk({ w, h, round, className = '' }) {
  return <span className={`sk${round ? ' sk--round' : ''} ${className}`} style={{ width: w, height: h }} aria-hidden="true" />;
}

function Loading({ children, className, label = 'Loading' }) {
  return (
    <div className={`sk-page ${className}`} role="status" aria-busy="true" aria-live="polite">
      <LoadingBuddy label={label} compact />
      {children}
    </div>
  );
}

/** The class header used by Learn, Practice and Arena. */
function ClassHeadSkeleton() {
  return (
    <div className="sk-card sk-classhead">
      <Sk w="3.5rem" h="3.5rem" className="sk--tile" />
      <div className="sk-stack">
        <Sk w="min(16rem, 70%)" h="1.5rem" />
        <Sk w="min(10rem, 45%)" h="0.9rem" />
      </div>
    </div>
  );
}

/**
 * Learn, Practice and Arena: class header, the page question, then
 * subject tiles (Learn), subject rows (Practice) or the Arena's cards.
 */
export function ClassPageSkeleton({ variant = 'tiles', label, withHeader = true }) {
  return (
    <Loading className="sk-class" label={label}>
      {withHeader && <ClassHeadSkeleton />}
      {withHeader && <Sk w="min(18rem, 65%)" h="1.75rem" />}
      {variant === 'tiles' && (
        <div className="sk-tiles">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="sk-card sk-tile">
              <Sk w="5rem" h="5rem" round />
              <Sk w="70%" h="1.05rem" />
            </div>
          ))}
        </div>
      )}
      {variant === 'rows' && (
        <div className="sk-rows">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="sk-card sk-row">
              <Sk w="2.9rem" h="2.9rem" className="sk--tile" />
              <div className="sk-stack"><Sk w="min(14rem, 60%)" h="1.05rem" /><Sk w="min(9rem, 40%)" h="0.8rem" /></div>
              <Sk w="2rem" h="2rem" round />
            </div>
          ))}
        </div>
      )}
      {variant === 'arena' && (
        <>
          <div className="sk-card sk-hero">
            <div className="sk-stack"><Sk w="min(20rem, 70%)" h="1.5rem" /><Sk w="min(26rem, 85%)" h="0.95rem" /><Sk w="9rem" h="2.75rem" className="sk--button" /></div>
            <Sk w="6rem" h="6rem" round className="sk-hide-sm" />
          </div>
          <div className="sk-rows">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="sk-card sk-row">
                <Sk w="2.9rem" h="2.9rem" className="sk--tile" />
                <div className="sk-stack"><Sk w="min(14rem, 60%)" h="1.05rem" /><Sk w="min(9rem, 40%)" h="0.8rem" /></div>
              </div>
            ))}
          </div>
        </>
      )}
    </Loading>
  );
}

/** The lesson path's placeholder steps (used inside the subject page too). */
export function LessonPathSkeleton({ count = 5 }) {
  return (
    <ol className="sk-path" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="sk-card sk-step">
          <Sk w="2.75rem" h="2.75rem" round />
          <div className="sk-stack"><Sk w="min(18rem, 70%)" h="1rem" /><Sk w="min(8rem, 35%)" h="0.75rem" /></div>
        </li>
      ))}
    </ol>
  );
}

/** A subject's page: back link, the subject banner, then its lessons. */
export function SubjectPageSkeleton({ label = 'Opening lessons' }) {
  return (
    <Loading className="sk-subject" label={label}>
      <Sk w="8rem" h="1rem" />
      <div className="sk-card sk-subjecthero">
        <Sk w="4.5rem" h="4.5rem" round />
        <div className="sk-stack"><Sk w="min(9rem, 40%)" h="0.85rem" /><Sk w="min(16rem, 70%)" h="1.8rem" /></div>
        <Sk w="8rem" h="3rem" className="sk--button sk-hide-sm" />
      </div>
      <LessonPathSkeleton />
    </Loading>
  );
}

/** Footer and info pages: the playful page header, a few cards, then links. */
export function InfoPageSkeleton({ label }) {
  return (
    <Loading className="sk-info" label={label}>
      <div className="sk-card sk-pagehead">
        <Sk w="3.6rem" h="3.6rem" className="sk--tile" />
        <div className="sk-stack"><Sk w="min(15rem, 65%)" h="1.75rem" /><Sk w="min(24rem, 85%)" h="0.95rem" /></div>
        <Sk w="3.6rem" h="3.6rem" round className="sk-hide-sm" />
      </div>
      <div className="sk-card sk-bubble">
        <Sk w="min(12rem, 50%)" h="1.15rem" />
        <Sk w="92%" h="0.9rem" />
        <Sk w="80%" h="0.9rem" />
      </div>
      <div className="sk-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="sk-card sk-infocard">
            <Sk w="2.4rem" h="2.4rem" round />
            <div className="sk-stack"><Sk w="65%" h="1.05rem" /><Sk w="95%" h="0.8rem" /><Sk w="75%" h="0.8rem" /></div>
          </div>
        ))}
      </div>
      <div className="sk-links">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="sk-card sk-row">
            <Sk w="2.6rem" h="2.6rem" className="sk--tile" />
            <div className="sk-stack"><Sk w="70%" h="0.95rem" /><Sk w="50%" h="0.75rem" /></div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Progress: the Bee's hero, the rank road, the streak, number stickers. */
export function ProgressPageSkeleton({ label = 'Opening your progress' }) {
  return (
    <Loading className="sk-progress" label={label}>
      <div className="sk-card sk-pagehead">
        <Sk w="5.5rem" h="5.5rem" round />
        <div className="sk-stack"><Sk w="min(10rem, 45%)" h="0.9rem" /><Sk w="min(14rem, 65%)" h="2rem" /><Sk w="min(20rem, 80%)" h="1.8rem" className="sk--button" /></div>
        <Sk w="9rem" h="3.6rem" className="sk--button sk-hide-sm" />
      </div>
      <div className="sk-card sk-journey">
        <Sk w="min(12rem, 50%)" h="1.3rem" />
        <div className="sk-stones">{Array.from({ length: 10 }, (_, i) => <Sk key={i} w="2.25rem" h="2.25rem" round />)}</div>
        <Sk w="100%" h="1.6rem" className="sk--button" />
      </div>
      <div className="sk-card"><Sk w="5rem" h="5rem" round /><div className="sk-stack"><Sk w="min(16rem, 70%)" h="1.1rem" /><Sk w="min(22rem, 85%)" h="0.85rem" /></div></div>
      <div className="sk-stats sk-stats--4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="sk-card sk-stat sk-stat--center"><Sk w="2.2rem" h="2.2rem" round /><Sk w="50%" h="1.5rem" /><Sk w="70%" h="0.75rem" /></div>
        ))}
      </div>
    </Loading>
  );
}

/** Account pages (My Space, Settings, Notifications): header, stats, list. */
export function ListPageSkeleton({ label }) {
  return (
    <Loading className="sk-list" label={label}>
      <div className="sk-card sk-pagehead">
        <Sk w="2.9rem" h="2.9rem" className="sk--tile" />
        <div className="sk-stack"><Sk w="min(13rem, 60%)" h="1.35rem" /><Sk w="min(20rem, 80%)" h="0.85rem" /></div>
      </div>
      <div className="sk-stats">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="sk-card sk-stat"><Sk w="2.2rem" h="2.2rem" round /><Sk w="60%" h="1.4rem" /><Sk w="40%" h="0.75rem" /></div>
        ))}
      </div>
      <div className="sk-rows">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="sk-card sk-row">
            <Sk w="2.6rem" h="2.6rem" round />
            <div className="sk-stack"><Sk w="min(16rem, 65%)" h="1rem" /><Sk w="min(10rem, 45%)" h="0.75rem" /></div>
          </div>
        ))}
      </div>
    </Loading>
  );
}
