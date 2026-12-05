// The Practice page: practice sets for the learner's own class.
//
// Mirrors Learn (§8 presentation modes, §6.3 class ladder) but adds a hard
// gate: §4.1 and §7 give Kindergarten no exams and no quizzes at all, so a KG
// learner does not see a reduced version of this page -- they see a friendly
// explanation that practice starts in Basic 1. Primary gets "gentle"
// assessments; JHS and SHS get the full practice-heavy surface.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MdRefresh, MdAutoAwesome, MdTimer, MdEditNote } from 'react-icons/md';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import {
  readGuestClass, readGuestSchool, readGuestTerm,
  writeGuestClass, writeGuestSchool, writeGuestTerm,
} from '../../utils/guestProgress';
import {
  getPresentation,
  getUnitNoun,
  getFeatureAccess,
} from '../../constants/education';
import ClassPlacementPrompt from '../learn/ClassPlacementPrompt';
import GuestClassPicker from '../learn/GuestClassPicker';
import ClassHeader from '../../components/learning/ClassHeader';
import SubjectTile from '../../components/learning/SubjectTile';
import './Practice.css';

/** §7: what practice looks like at this level, in the learner's own words. */
const practiceCopyFor = (levelGroup) => {
  const quizzes = getFeatureAccess('quizzes', levelGroup);
  const exams = getFeatureAccess('exams', levelGroup);

  if (quizzes === 'off') return null; // Kindergarten -- no practice surface at all.

  if (exams === 'limited') {
    return {
      title: 'Practise what you learnt',
      sub: 'Short, friendly questions. No pressure, just try your best.',
      exam: null,
    };
  }

  const exam = levelGroup === 'SHS' ? 'WASSCE' : 'BECE';
  return {
    title: `Practice and ${exam} prep`,
    sub: `Question sets for your class, then timed papers in the style of the ${exam}.`,
    exam,
  };
};

export default function PracticeIndex() {
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [editing, setEditing] = useState(false);
  // A guest practises in the class they picked (here or on Learn).
  const guestClass = isAuthenticated ? null : readGuestClass();

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const subjectsRes = await api.subjects.getAll(guestClass ? { classLevel: guestClass } : {});
      setState({ loading: false, error: '', data: subjectsRes?.data || null });
    } catch (err) {
      setState({
        loading: false,
        error: err?.message || 'We could not load practice right now. Please try again.',
        data: null,
      });
    }
  }, [guestClass]);

  useEffect(() => { load(); }, [load]);

  const data = state.data;
  const levelGroup = data?.level_group || null;
  const presentation = useMemo(() => getPresentation(levelGroup), [levelGroup]);
  const unitNoun = useMemo(() => data?.unit_noun || getUnitNoun(levelGroup), [data, levelGroup]);
  const copy = useMemo(() => practiceCopyFor(levelGroup), [levelGroup]);

  usePageTitle('Practice');

  const handleGuestPicked = useCallback(({ classLevel, term, schoolName }) => {
    const unchanged = classLevel === readGuestClass();
    writeGuestClass(classLevel);
    writeGuestTerm(term);
    writeGuestSchool(schoolName);
    setEditing(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    // A new class changes guestClass, which reloads; the same class just re-renders.
    if (unchanged) load();
  }, [load]);

  const handlePlaced = useCallback(async () => {
    setEditing(false);
    await load();
  }, [load]);

  if (state.loading) {
    return (
      <div className="practice-page" aria-busy="true">
        <div className="practice-page__skeleton">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="practice-page__skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="practice-page">
        <div className="practice-empty">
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
  if (!isAuthenticated && (!data?.class_level || editing)) {
    return (
      <GuestClassPicker
        initialClass={data?.class_level || null}
        onDone={handleGuestPicked}
        onCancel={data?.class_level ? () => setEditing(false) : undefined}
      />
    );
  }

  if (data?.needs_pathway) {
    return <ClassPlacementPrompt mode="pathway" classLevel={data.class_level} onPlaced={load} />;
  }

  const header = (
    <ClassHeader
      Icon={MdEditNote}
      classLabel={data?.class_label}
      term={isAuthenticated ? data?.term : readGuestTerm() || 'Term 1'}
      schoolName={isAuthenticated ? data?.school_name : readGuestSchool()}
      onEdit={() => setEditing(true)}
    />
  );

  // §4.1 / §7: Kindergarten has no quizzes and no exams. Say so warmly rather
  // than showing an empty list a parent would read as a broken page.
  if (!copy) {
    return (
      <div className="practice-page" data-level-group={levelGroup}>
        {header}
        <div className="practice-kg">
          <span className="practice-kg__icon" aria-hidden="true"><MdAutoAwesome /></span>
          <h2 className="practice-kg__title">No tests in Kindergarten</h2>
          <p className="practice-kg__body">
            Learning at this age is for playing, listening and exploring — not for scores.
            Practice sets begin in Basic 1.
          </p>
          <Link to="/learn" className="btn btn-primary">
            Back to learning
          </Link>
        </div>
      </div>
    );
  }

  const subjects = data?.subjects || [];
  // Same picture tiles as the Learn page, so a subject looks the same everywhere.
  const tileMode = 'playful';

  return (
    <div
      className={`practice-page practice-page--${presentation.mode}`}
      data-level-group={levelGroup}
    >
      {header}

      <div className="practice-intro">
        <h2 className="practice-title">What shall we practise?</h2>
        <p className="practice-intro__sub">{copy.sub}</p>
      </div>

      {copy.exam && (
        <p className="practice-tip">
          <MdTimer aria-hidden="true" />
          Open a subject to choose quick practice or a timed {copy.exam}-style paper.
        </p>
      )}

      {subjects.length === 0 ? (
        <div className="practice-empty">
          <h2>Nothing to practise yet</h2>
          <p>Practice sets for {data?.class_label} are being prepared.</p>
        </div>
      ) : (
        <section aria-label={`Practise by ${unitNoun.singular.toLowerCase()}`}>
          <div className={`practice-list practice-list--${tileMode}`}>
            {subjects.map((subject) => (
              <SubjectTile
                key={subject.id || subject.slug}
                subject={subject}
                mode={tileMode}
                showProgress={false}
                to={guestClass
                  ? `/practice/${subject.slug}?class=${encodeURIComponent(guestClass)}`
                  : `/practice/${subject.slug}`}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
