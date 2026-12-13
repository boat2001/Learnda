// The Practice page: practice sets for the learner's own class.
//
// Mirrors Learn (§8 presentation modes, §6.3 class ladder). KG1–B3 know it
// as "Quiz" (their navigation has Quiz and Games); from B4 it is Practice,
// with Exercise, CAT, Project and Exams on each subject's page.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MdRefresh, MdEditNote, MdQuiz } from 'react-icons/md';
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
} from '../../constants/education';
import ClassPlacementPrompt from '../learn/ClassPlacementPrompt';
import GuestClassGate from '../learn/GuestClassGate';
import ClassTermModal from '../learn/ClassTermModal';
import ClassHeader from '../../components/learning/ClassHeader';
import { navBand } from '../../components/layout/navItems';
import SubjectTile from '../../components/learning/SubjectTile';
import { ClassPageSkeleton } from '../../components/common/Skeletons';
import './Practice.css';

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
  // KG1–B3 call this page Quiz.
  const isQuiz = navBand(data?.class_level) === 'early';

  usePageTitle(isQuiz ? 'Quiz' : 'Practice');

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
      <ClassPageSkeleton variant="rows" label="Opening Practice" />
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

  // Signed in with no class yet. (Changing it later opens a modal instead.)
  if (data?.needs_class_placement) {
    return <ClassPlacementPrompt mode="class" onPlaced={handlePlaced} />;
  }

  // Guest with no class yet.
  if (!isAuthenticated && !data?.class_level) {
    return <GuestClassGate onDone={handleGuestPicked} />;
  }

  if (data?.needs_pathway) {
    return <ClassPlacementPrompt mode="pathway" classLevel={data.class_level} onPlaced={load} />;
  }

  const header = (
    <>
    <ClassTermModal
      isOpen={editing}
      isAuthenticated={isAuthenticated}
      classLevel={data?.class_level}
      onPlaced={handlePlaced}
      onGuestDone={handleGuestPicked}
      onClose={() => setEditing(false)}
    />
    <ClassHeader
      pageName={isQuiz ? 'Quiz' : 'Practice'}
      Icon={isQuiz ? MdQuiz : MdEditNote}
      classLabel={data?.class_label}
      term={isAuthenticated ? data?.term : readGuestTerm() || 'Term 1'}
      schoolName={isAuthenticated ? data?.school_name : readGuestSchool()}
      addSchoolTo={isAuthenticated && data ? '/settings?tab=school' : null}
      onEdit={() => setEditing(true)}
    />
    </>
  );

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
        <h2 className="practice-title">{isQuiz ? 'Pick a quiz! 🧩' : 'What shall we practise?'}</h2>
      </div>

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
