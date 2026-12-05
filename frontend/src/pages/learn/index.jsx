// The Learn page: the subjects of one class.
//
// The first visit asks for a class (and term and school): a guest picks one
// to explore, a signed-in learner sets their home class. After that, Learn
// opens straight on the subjects, under the shared ClassHeader (class, term
// and school, with an edit button to change them). Every level uses the
// Kindergarten picture-card layout for its subjects.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MdMenuBook, MdRefresh } from 'react-icons/md';
import ClassHeader from '../../components/learning/ClassHeader';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getClassLevel, getPresentation, getUnitNoun } from '../../constants/education';
import ClassPlacementPrompt from './ClassPlacementPrompt';
import GuestClassPicker from './GuestClassPicker';
import {
  readGuestClass, readGuestSchool, readGuestTerm,
  writeGuestClass, writeGuestSchool, writeGuestTerm,
} from '../../utils/guestProgress';
import SubjectTile from '../../components/learning/SubjectTile';
import './Learn.css';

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
  const [editing, setEditing] = useState(false);

  // The class being viewed: ?class= wins (links into another class), then a
  // guest's saved pick. Signed-in learners otherwise get their home class.
  const requestedClass = searchParams.get('class') || (isAuthenticated ? null : readGuestClass());

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const subjectsRes = await api.subjects.getAll({ classLevel: requestedClass });
      setState({ loading: false, error: '', data: subjectsRes?.data || null });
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

  const handleGuestPicked = useCallback(({ classLevel, term, schoolName }) => {
    writeGuestClass(classLevel);
    writeGuestTerm(term);
    writeGuestSchool(schoolName);
    setEditing(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    // Drop any ?class= so the saved pick takes over.
    if (searchParams.get('class')) setSearchParams({}, { replace: true });
    else load();
  }, [load, searchParams, setSearchParams]);

  const handlePlaced = useCallback(async () => {
    setEditing(false);
    if (searchParams.get('class')) setSearchParams({}, { replace: true });
    else await load();
  }, [load, searchParams, setSearchParams]);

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

  // Signed in: no class yet, or changing it from the header.
  if (data?.needs_class_placement || (isAuthenticated && editing)) {
    return (
      <ClassPlacementPrompt
        mode={data?.needs_class_placement ? 'class' : 'edit'}
        onPlaced={handlePlaced}
        onCancel={data?.needs_class_placement ? undefined : () => setEditing(false)}
      />
    );
  }

  // Guest: no class yet, or changing it from the header.
  if (data?.needs_class_selection || (!isAuthenticated && editing)) {
    return (
      <GuestClassPicker
        initialClass={data?.needs_class_selection ? null : data?.class_level}
        onDone={handleGuestPicked}
        onCancel={data?.needs_class_selection ? undefined : () => setEditing(false)}
      />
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
  const linkFor = (subject) => `/learn/${subject.slug}?class=${encodeURIComponent(data.class_level)}`;

  const term = isAuthenticated ? data?.term : readGuestTerm() || 'Term 1';
  const schoolName = isAuthenticated ? data?.school_name : readGuestSchool();

  // Overall progress for the learner's own class: the average across its subjects.
  const classProgress = isAuthenticated && data?.is_home_class && presentation.showProgressPercent && subjects.length
    ? Math.round(subjects.reduce((sum, s) => {
      const value = Number(s.progress ?? s.progress_percent) || 0;
      return sum + Math.min(100, Math.max(0, value));
    }, 0) / subjects.length)
    : null;

  const renderGrid = (units) => (
    <div className="subject-grid subject-grid--playful">
      {units.map((subject) => (
        <SubjectTile
          key={subject.id || subject.slug}
          subject={subject}
          mode="playful"
          showProgress={Boolean(data?.is_home_class) && presentation.showProgressPercent}
          badge={subject.required && groups ? 'Core' : null}
          to={linkFor(subject)}
        />
      ))}
    </div>
  );

  return (
    <div
      className="learn-page learn-page--playful"
      data-level-group={levelGroup}
    >
      <ClassHeader
        Icon={MdMenuBook}
        classLabel={data?.class_label}
        term={isExploring ? null : term}
        schoolName={isExploring ? null : schoolName}
        onEdit={() => setEditing(true)}
        progress={classProgress}
        backTo={isExploring ? { label: homeLabel, onClick: () => setSearchParams({}, { replace: true }) } : null}
      />

      <h2 className="learn-title">What shall we learn?</h2>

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
                <h3 className="subject-group__title">{RULE_GROUP_LABELS[groupKey] || groupKey.replace(/_/g, ' ').toLowerCase()}</h3>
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
