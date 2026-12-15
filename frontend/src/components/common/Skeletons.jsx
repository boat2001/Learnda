// Loading placeholders shaped like the page that is on its way, so nothing
// jumps when it arrives. The shapes wear Learnda's colours and bounce in a
// wave. Dark mode follows the theme, and everything holds still for reduced
// motion.
//
// The animated Bee belongs to the opening screen only (index.html,
// utils/appSplash.js); skeletons are for pages loading once the app is open.
// Every skeleton carries data-skeleton, so the opening screen stays up until
// the first real page has replaced it.
import { useEffect, useState } from 'react';
import './Skeletons.css';

/** One colourful shape. `w` and `h` take any CSS length. */
export function Sk({ w, h, round, className = '' }) {
  return <span className={`sk${round ? ' sk--round' : ''} ${className}`} style={{ width: w, height: h }} aria-hidden="true" />;
}

const SLOW_MS = 15000;

/** After a long wait, points to lessons already on the device. */
export function SkeletonBee() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(timer); }, []);
  return slow ? <p className="sk-slow">Taking a little longer. <a href="/offline">See what’s ready without internet</a></p> : null;
}

function Loading({ children, className = '', label = 'Loading' }) {
  return (
    <div className={`sk-page ${className}`} role="status" aria-busy="true" data-skeleton="">
      <span className="sk-sr">{label}</span>
      <SkeletonBee />
      {children}
    </div>
  );
}

/** A short list inside a page that is already showing: tournaments, posts, messages. */
export function RowsSkeleton({ count = 4, label = 'Loading' }) {
  return (
    <div className="sk-rows" role="status" aria-busy="true">
      <span className="sk-sr">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="sk-card sk-row" aria-hidden="true">
          <Sk w="2.6rem" h="2.6rem" round />
          <div className="sk-stack"><Sk w="min(16rem, 65%)" h="1rem" /><Sk w="min(10rem, 45%)" h="0.75rem" /></div>
        </div>
      ))}
    </div>
  );
}

/** Home for learners: the hello card, the next lesson, then subject tiles. */
export function LearnerHomeSkeleton() {
  return (
    <Loading className="sk-home" label="Getting your learning ready">
      <div className="sk-card sk-hello">
        <div className="sk-stack">
          <Sk w="min(15rem, 75%)" h="1.6rem" className="sk--pill" />
          <Sk w="min(20rem, 80%)" h="2.2rem" />
          <Sk w="min(24rem, 90%)" h="1rem" />
        </div>
        <div className="sk-chips"><Sk w="8.5rem" h="3.4rem" className="sk--tile" /><Sk w="8.5rem" h="3.4rem" className="sk--tile" /></div>
      </div>
      <div className="sk-card sk-next">
        <Sk w="3.4rem" h="3.4rem" className="sk--tile" />
        <div className="sk-stack"><Sk w="min(6rem, 35%)" h="0.85rem" /><Sk w="min(18rem, 80%)" h="1.3rem" /><Sk w="min(9rem, 45%)" h="0.85rem" /></div>
      </div>
      <Sk w="min(12rem, 50%)" h="1.5rem" />
      <div className="sk-tiles">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="sk-card sk-tile"><Sk w="5rem" h="5rem" round /><Sk w="70%" h="1.05rem" /></div>
        ))}
      </div>
    </Loading>
  );
}

/** Home for guests: the welcome words and buttons beside the big picture. */
export function GuestHomeSkeleton() {
  return (
    <Loading className="sk-guest" label="Welcome to Learnda">
      <div className="sk-welcome">
        <div className="sk-stack">
          <Sk w="7rem" h="2rem" className="sk--pill" />
          <Sk w="min(24rem, 90%)" h="2.8rem" />
          <Sk w="min(18rem, 70%)" h="2.8rem" />
          <Sk w="min(28rem, 100%)" h="1rem" />
          <Sk w="min(22rem, 80%)" h="1rem" />
          <div className="sk-chips"><Sk w="min(16rem, 100%)" h="3.2rem" className="sk--button" /><Sk w="min(14rem, 100%)" h="3.2rem" className="sk--button" /></div>
        </div>
        <Sk w="min(20rem, 70vw)" h="min(20rem, 70vw)" round className="sk-sun" />
      </div>
      <div className="sk-links">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="sk-card sk-stat"><Sk w="4rem" h="1.4rem" className="sk--pill" /><Sk w="60%" h="1.3rem" /><Sk w="90%" h="0.85rem" /><Sk w="75%" h="0.85rem" /></div>
        ))}
      </div>
    </Loading>
  );
}

/** The lesson and practice player: the top bar, a title and some reading. */
export function PlayerSkeleton({ label = 'Opening your lesson' }) {
  return (
    <div className="sk-player" role="status" aria-busy="true" data-skeleton="">
      <span className="sk-sr">{label}</span>
      <div className="sk-playerbar"><Sk w="2.75rem" h="2.75rem" className="sk--tile" /><Sk w="100%" h="0.7rem" className="sk--pill sk-grow" /><Sk w="2.75rem" h="2.75rem" className="sk--tile" /></div>
      <div className="sk-page sk-playerpage">
        <SkeletonBee />
        <Sk w="8rem" h="1.6rem" className="sk--pill" />
        <Sk w="min(30rem, 95%)" h="2.4rem" />
        <div className="sk-card sk-reading">
          <Sk w="96%" h="1.05rem" /><Sk w="88%" h="1.05rem" /><Sk w="92%" h="1.05rem" /><Sk w="55%" h="1.05rem" />
        </div>
        <div className="sk-card sk-row"><Sk w="3.2rem" h="3.2rem" round /><div className="sk-stack"><Sk w="75%" h="1.05rem" /><Sk w="50%" h="0.85rem" /></div></div>
      </div>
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
