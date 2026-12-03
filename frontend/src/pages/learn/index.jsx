// The Learn page: the subjects of one class.
//
// Free roam: every class from KG1 to SHS3 is open to everyone, guests
// included. A signed-in learner opens on their home class and can wander to
// any other from the class ladder; a guest picks a class to explore. What
// changes between levels is HOW subjects are presented (§8): Kindergarten gets
// big tappable pictures, Primary gets visual cards, and JHS/SHS get a
// structured, practice-oriented list.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MdExplore, MdHome, MdRefresh, MdCheck } from 'react-icons/md';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import {
  ACCESS_MODES,
  getClassLevel,
  getPresentation,
  getUnitNoun,
  LEVEL_GROUPS,
} from '../../constants/education';
import ClassPlacementPrompt from './ClassPlacementPrompt';
import { readGuestClass, writeGuestClass } from '../../utils/guestProgress';
import SubjectTile from '../../components/learning/SubjectTile';
import './Learn.css';

/**
 * The §6.3 class ladder. Every class is open: the learner's home class is
 * marked, earlier classes carry a tick, and later ones are there to explore.
 */
function ClassLadder({ levels, activeCode, onSelect }) {
  if (!levels.length) return null;
  const hasHome = levels.some((level) => level.access === ACCESS_MODES.CURRENT);

  return (
    <nav className="class-ladder" aria-label="Classes">
      <ul className="class-ladder__list">
        {levels.map((level) => {
          const isActive = level.code === activeCode;
          const isHome = level.access === ACCESS_MODES.CURRENT;
          return (
            <li key={level.code}>
              <button
                type="button"
                className={[
                  'class-ladder__item',
                  isActive ? 'is-active' : '',
                  isHome ? 'is-home' : '',
                  level.access === ACCESS_MODES.REVISION ? 'is-revision' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => onSelect(level.code)}
                aria-current={isActive ? 'true' : undefined}
                title={isHome ? 'Your class' : undefined}
              >
                <span className="class-ladder__label">{level.label}</span>
                {isHome && <MdHome className="class-ladder__icon" aria-label="Your class" />}
                {level.access === ACCESS_MODES.REVISION && !isActive && (
                  <MdCheck className="class-ladder__icon" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="class-ladder__hint">
        <MdExplore aria-hidden="true" /> Every class is open. Tap any class to explore it.
        {hasHome && <span><MdHome aria-hidden="true" /> marks your class.</span>}
      </p>
    </nav>
  );
}

const RULE_GROUP_LABELS = {
  CORE: 'Core subjects',
  PATHWAY_ELECTIVE: 'Learning area electives',
  ADDITIONAL_ELECTIVE: 'Additional electives',
  SCIENCE_ELECTIVE: 'Science electives',
  HUMANITIES_ELECTIVE: 'Humanities electives',
  INTERVENTION: 'Support subjects',
};

export default function LearnIndex() {
  const { isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [classLevels, setClassLevels] = useState([]);

  // The class being viewed: ?class= wins, then a guest's last pick. Signed-in
  // learners otherwise get their home class from the server.
  const requestedClass = searchParams.get('class') || (isAuthenticated ? null : readGuestClass());

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const [subjectsRes, levelsRes] = await Promise.all([
        api.subjects.getAll({ classLevel: requestedClass }),
        api.subjects.getClassLevels().catch(() => null),
      ]);
      setState({ loading: false, error: '', data: subjectsRes?.data || null });
      setClassLevels(levelsRes?.data?.class_levels || []);
    } catch (err) {
      setState({
        loading: false,
        error: err?.message || 'We could not load these subjects. Please try again.',
        data: null,
      });
    }
  }, [requestedClass]);

  useEffect(() => { load(); }, [load]);

  const data = state.data;
  const levelGroup = data?.level_group || null;
  const presentation = useMemo(() => getPresentation(levelGroup), [levelGroup]);
  const unitNoun = useMemo(
    () => data?.unit_noun || getUnitNoun(levelGroup),
    [data, levelGroup]
  );

  usePageTitle(data?.class_label ? `${unitNoun.plural} · ${data.class_label}` : unitNoun.plural);

  const handleSelectClass = useCallback((code) => {
    if (!isAuthenticated) writeGuestClass(code);
    if (code === data?.home_class_level) setSearchParams({}, { replace: true });
    else setSearchParams({ class: code }, { replace: true });
  }, [isAuthenticated, data?.home_class_level, setSearchParams]);

  if (state.loading) {
    return (
      <div className="learn-page" aria-busy="true">
        <div className="learn-page__skeleton">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="learn-page__skeleton-card" />
          ))}
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="learn-page">
        <div className="learn-empty">
          <h2>Something went wrong</h2>
          <p>{state.error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            <MdRefresh aria-hidden="true" /> Try again
          </button>
        </div>
      </div>
    );
  }

  // A signed-in learner without a class sets their home class first: it is
  // where their progress is kept. They can still explore every class after.
  if (data?.needs_class_placement) {
    return <ClassPlacementPrompt onPlaced={load} />;
  }

  // A guest with no class yet: the ladder is the whole page.
  if (data?.needs_class_selection) {
    return (
      <div className="learn-page">
        <header className="learn-header">
          <h1 className="learn-header__title">Pick a class to explore</h1>
          <p className="learn-header__sub">
            Every class from Kindergarten to SHS 3 is open. No account needed.
          </p>
        </header>
        <ClassLadder levels={classLevels} activeCode={null} onSelect={handleSelectClass} />
      </div>
    );
  }

  // The learner's own SHS class without a pathway: ask, so their electives are right (§4.4).
  if (data?.needs_pathway) {
    return (
      <ClassPlacementPrompt
        mode="pathway"
        classLevel={data.class_level}
        onPlaced={load}
      />
    );
  }

  const subjects = data?.subjects || [];
  const groups = data?.groups || null;
  const homeClass = data?.home_class_level || null;
  const isExploring = Boolean(homeClass && !data?.is_home_class);
  const homeLabel = getClassLevel(homeClass)?.label || homeClass;
  const linkFor = (subject) => (data?.is_home_class
    ? `/learn/${subject.slug}`
    : `/learn/${subject.slug}?class=${encodeURIComponent(data.class_level)}`);

  const renderGrid = (units) => (
    <div className={`subject-grid subject-grid--${presentation.mode}`}>
      {units.map((subject) => (
        <SubjectTile
          key={subject.id || subject.slug}
          subject={subject}
          mode={presentation.mode}
          showProgress={Boolean(data?.is_home_class) && presentation.showProgressPercent}
          badge={subject.required && groups ? 'Core' : null}
          to={linkFor(subject)}
        />
      ))}
    </div>
  );

  // KG learners in their own class get no ladder: a 4-year-old does not
  // navigate a class timeline, and §8 asks for the simplest possible flow.
  const showLadder = !(levelGroup === LEVEL_GROUPS.KINDERGARTEN && data?.is_home_class);

  return (
    <div
      className={`learn-page learn-page--${presentation.mode}`}
      data-level-group={levelGroup}
    >
      <header className="learn-header">
        <span className="learn-header__class">{data?.class_label}</span>
        <h1 className="learn-header__title">
          {levelGroup === LEVEL_GROUPS.KINDERGARTEN
            ? 'What shall we learn?'
            : data?.is_home_class ? `Your ${unitNoun.plural.toLowerCase()}` : unitNoun.plural}
        </h1>
        {presentation.textDensity !== 'minimal' && (
          <p className="learn-header__sub">
            {subjects.length} {subjects.length === 1 ? unitNoun.singular.toLowerCase() : unitNoun.plural.toLowerCase()}
            {' '}for {data?.class_label}.
          </p>
        )}
      </header>

      {showLadder && (
        <ClassLadder levels={classLevels} activeCode={data?.class_level} onSelect={handleSelectClass} />
      )}

      {isExploring && (
        <div className="revision-banner" role="status">
          <MdExplore aria-hidden="true" />
          <span>
            Exploring <strong>{data.class_label}</strong>.
            {data.access === ACCESS_MODES.REVISION ? ' A good way to revise.' : ' Have a look ahead.'}
          </span>
          <button type="button" onClick={() => handleSelectClass(homeClass)}>
            Back to {homeLabel}
          </button>
        </div>
      )}

      {subjects.length > 0 && data?.content_ready === false && (
        <div className="learn-coming-soon" role="status">
          <h2>{data?.class_label} lessons are coming soon</h2>
          <p>
            We are still writing lessons for {data?.class_label}. You can look around its {unitNoun.plural.toLowerCase()} now,
            and lessons will appear here as soon as they are ready.
          </p>
        </div>
      )}

      {subjects.length === 0 ? (
        <div className="learn-empty">
          <h2>No {unitNoun.plural.toLowerCase()} yet</h2>
          <p>{unitNoun.plural} for {data?.class_label} are being prepared.</p>
        </div>
      ) : groups ? (
        // SHS home class: grouped by pathway rule, so "choose 3 of these" is legible (§4.4).
        <div className="subject-groups">
          {Object.entries(groups)
            .filter(([, units]) => units.length > 0)
            .map(([groupKey, units]) => (
              <section key={groupKey} className="subject-group">
                <h2 className="subject-group__title">{RULE_GROUP_LABELS[groupKey] || groupKey.replace(/_/g, ' ').toLowerCase()}</h2>
                {renderGrid(units)}
              </section>
            ))}
        </div>
      ) : (
        renderGrid(subjects)
      )}
    </div>
  );
}
