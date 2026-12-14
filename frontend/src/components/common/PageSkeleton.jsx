import './PageSkeleton.css';
import LoadingBuddy from './LoadingBuddy';

export default function PageSkeleton({
  title = 'Loading Learnda',
  cardCount = 6,
  compact = false,
}) {
  const cards = Array.from({ length: Math.max(1, cardCount) }, (_, index) => index);

  return (
    <div className={`page-skeleton ${compact ? 'compact' : ''}`} aria-busy="true" aria-live="polite">
      <div className="page-skeleton-shell">
        <LoadingBuddy label={title} compact={compact} />

        <div className="page-skeleton-toolbar">
          <span className="page-skeleton-input shimmer-block" />
          <span className="page-skeleton-filter shimmer-block" />
          <span className="page-skeleton-filter shimmer-block" />
          <span className="page-skeleton-filter shimmer-block" />
        </div>

        <div className="page-skeleton-grid">
          {cards.map((card) => (
            <article key={card} className="page-skeleton-card">
              <div className="page-skeleton-card-image shimmer-block" />
              <div className="page-skeleton-card-lines">
                <span className="page-skeleton-line long shimmer-block" />
                <span className="page-skeleton-line medium shimmer-block" />
                <span className="page-skeleton-line short shimmer-block" />
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
