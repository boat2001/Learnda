// One subject for one class: its lessons, in teaching order.
//
// Replaces the tertiary CourseDetail page. Free roam: it opens on the
// learner's home class when the subject is taught there (otherwise the
// subject's first class), and every class that teaches the subject is one tap
// away, from the header picker or from ?class=B5. Guests can use it too.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  MdArrowBack,
  MdCheck,
  MdEdit,
  MdPlayArrow,
  MdRefresh,
  MdSchedule,
  MdVolumeUp,
} from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import {
  ACCESS_MODES,
  getClassLabel,
  getLevelGroup,
  getPresentation,
  getUnitNoun,
  isFeatureEnabled,
} from '../../constants/education';
import { getSubjectVisual, subjectColorVars } from '../../constants/subjectVisuals';
import { recordLastActivity, ACTIVITY_TYPES } from '../../utils/lastActivity';
import { downloadAhead } from '../../services/offlineAhead';
import { speak } from '../../utils/speech';
import { lessonSchedule, weekLabel } from './lessonSchedule';
import ClassTermModal from './ClassTermModal';
import { readGuestClass, readGuestTerm, writeGuestClass, writeGuestTerm } from '../../utils/guestProgress';
import { LessonPathSkeleton } from '../../components/common/Skeletons';
import './SubjectPage.css';

const minutesOf = (lesson) => {
  const n = Number(lesson.duration_minutes || lesson.reading_time || String(lesson.duration || '').match(/\d+/)?.[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const isDone = (lesson) => Boolean(lesson.completed || lesson.is_completed || Number(lesson.progress) >= 100);

/** Groups lessons by strand when the content has strands, keeping lesson order. */
const groupByStrand = (lessons) => {
  const groups = [];
  const index = new Map();
  lessons.forEach((lesson) => {
    const strand = [weekLabel(lesson), lesson.strand || lesson.metadata?.strand || 'Lessons'].filter(Boolean).join(' / ');
    if (!index.has(strand)) {
      index.set(strand, groups.length);
      groups.push({ strand, lessons: [] });
    }
    groups[index.get(strand)].lessons.push(lesson);
  });
  return groups;
};

export default function SubjectPage() {
  const { courseSlug: slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [subjectState, setSubjectState] = useState({
    loading: true, error: '', subject: null, classLevels: [], defaultClass: null, homeClass: null,
  });
  const [editing, setEditing] = useState(false);
  const subjectRequest = useRef(0);
  const lessonRequest = useRef(0);
  const [lessonState, setLessonState] = useState({ loading: true, error: '', lessons: [] });

  // homeClass: the learner's own class (null for guests). defaultClass: where
  // this subject opens without ?class= -- the home class if it teaches it.
  const homeClass = user?.academic_profile?.class_level || user?.class_level || subjectState.homeClass || null;
  const defaultClass = subjectState.defaultClass;
  const requestedClass = searchParams.get('class') || homeClass || readGuestClass();
  const viewingClass = requestedClass || defaultClass;
  const selectedTerm = user?.academic_profile?.term || user?.term || subjectState.term || readGuestTerm() || 'Term 1';
  const isHomeClass = Boolean(homeClass && viewingClass === homeClass);
  const viewingAccess = subjectState.classLevels.find((l) => l.code === viewingClass)?.access || null;
  const isRevision = viewingAccess === ACCESS_MODES.REVISION;

  const loadSubject = useCallback(async () => {
    const request = ++subjectRequest.current;
    setSubjectState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const res = await api.subjects.getBySlug(slug, { classLevel: requestedClass });
      if (request !== subjectRequest.current) return;
      setSubjectState({
        loading: false,
        error: '',
        subject: res?.data?.subject || null,
        classLevels: res?.data?.class_levels || [],
        defaultClass: res?.data?.default_class_level || null,
        homeClass: res?.data?.home_class_level || null,
        term: res?.data?.term || null,
      });
    } catch (err) {
      if (request !== subjectRequest.current) return;
      setSubjectState({
        loading: false,
        error: err?.status === 404 ? 'not_found' : (err?.message || 'Could not load this subject.'),
        subject: null,
        classLevels: [],
        defaultClass: null,
        homeClass: null,
      });
    }
  }, [slug, requestedClass]);

  const loadLessons = useCallback(async () => {
    if (!viewingClass) return;
    const request = ++lessonRequest.current;
    setLessonState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const res = await api.subjects.getLessons(slug, { classLevel: viewingClass });
      if (request !== lessonRequest.current) return;
      setLessonState({ loading: false, error: '', lessons: res?.data?.lessons || [] });
    } catch (err) {
      if (request !== lessonRequest.current) return;
      setLessonState({ loading: false, error: err?.message || 'Could not load lessons.', lessons: [] });
    }
  }, [slug, viewingClass]);

  useEffect(() => { loadSubject(); return () => { subjectRequest.current += 1; }; }, [loadSubject]);
  useEffect(() => { loadLessons(); return () => { lessonRequest.current += 1; }; }, [loadLessons]);

  const subject = subjectState.subject;
  const levelGroup = getLevelGroup(viewingClass) || subject?.level_group;
  const presentation = getPresentation(levelGroup);
  const unitNoun = getUnitNoun(levelGroup);
  const { icon: Icon } = getSubjectVisual(slug);
  const lessons = useMemo(() => lessonState.lessons.filter((lesson) => (!lesson.class_level_code || lesson.class_level_code === viewingClass) && lessonSchedule(lesson).term === selectedTerm), [lessonState.lessons, viewingClass, selectedTerm]);
  const doneCount = lessons.filter(isDone).length;
  const nextLesson = lessons.find((l) => !isDone(l)) || lessons[0] || null;
  const strandGroups = useMemo(() => groupByStrand(lessons).sort((a, b) => a.strand.localeCompare(b.strand, undefined, { numeric: true })), [lessons, selectedTerm]);
  // Practice records scores against the learner's own class, so it is offered there only.
  const showPractice = Boolean(user) && isHomeClass && isFeatureEnabled('quizzes', levelGroup);
  const classPath = (code) => `/learn/${slug}${code ? `?class=${encodeURIComponent(code)}` : ''}`;

  // Offline, automatically: in the learner's own class, quietly download the
  // lesson they are up to and the next few, so they are ready with no signal.
  useEffect(() => {
    if (!user || !isHomeClass || lessonState.loading || !nextLesson) return;
    const from = lessons.indexOf(nextLesson);
    downloadAhead(lessons.slice(Math.max(0, from)).filter((l) => !isDone(l)).map((l) => l.id));
  }, [user, isHomeClass, lessonState.loading, nextLesson, lessons]);

  usePageTitle(subject ? `${subject.name} · ${getClassLabel(viewingClass)}` : unitNoun.singular);

  const openLesson = (lesson) => {
    recordLastActivity({
      userId: user?.id,
      classLevel: lesson.class_level_code || viewingClass,
      type: ACTIVITY_TYPES.LEARNING,
      title: lesson.title,
      subtitle: `${subject?.name || ''} · ${getClassLabel(lesson.class_level_code || viewingClass)}`,
      subject: subject?.name || '',
      strand: lesson.strand || lesson.metadata?.strand || '',
      subStrand: lesson.sub_strand || lesson.metadata?.sub_strand || lesson.metadata?.substrand || '',
      path: `/learn/lesson/${lesson.id}`,
    });
    navigate(`/learn/lesson/${lesson.id}`, {
      state: {
        coursePath: classPath(viewingClass),
        course: subject ? { id: subject.id, title: subject.name, name: subject.name, slug } : null,
        courseId: subject?.id,
        lessonSequence: lessons.map((l) => ({ id: l.id, title: l.title, lesson_number: l.lesson_number })),
        lessonEntryMode: isRevision ? 'revision' : 'learn',
      },
    });
  };


  if (subjectState.error === 'not_found') {
    return (
      <div className="subject-page">
        <div className="subject-missing">
          <h1>We can’t find that {unitNoun.singular.toLowerCase()}</h1>
          <p>It may have been renamed or removed. Every {unitNoun.singular.toLowerCase()} is on the Learn page.</p>
          <Link to="/learn" className="btn btn-primary">Go to Learn</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="subject-page subject-page--playful" style={subjectColorVars(slug)}>
      <ClassTermModal
          isOpen={editing}
          isAuthenticated={Boolean(user)}
          classLevel={user ? homeClass || viewingClass : viewingClass}
          onPlaced={() => { setEditing(false); setSearchParams({}, { replace: true }); loadSubject(); loadLessons(); }}
          onGuestDone={({ classLevel, term }) => { writeGuestClass(classLevel); writeGuestTerm(term); setEditing(false); setSearchParams({ class: classLevel }, { replace: true }); }}
          onClose={() => setEditing(false)}
        />
      <Link
        to={viewingClass && !isHomeClass ? `/learn?class=${encodeURIComponent(viewingClass)}` : '/learn'}
        className="subject-back"
      >
        <MdArrowBack aria-hidden="true" /> All {unitNoun.plural.toLowerCase()}
      </Link>

      <header className="subject-hero">
        <span className="subject-hero__art" aria-hidden="true"><Icon /></span>
        <div className="subject-hero__copy">
          <div className="subject-hero__class-row">
          <span className="subject-hero__class">
            {getClassLabel(viewingClass)} · {selectedTerm}{isRevision ? ' · Revision' : ''}
          </span>
          <button type="button" className="subject-hero__change" aria-label="Change class or term" onClick={() => setEditing(true)}><MdEdit aria-hidden="true" /> Change class</button>
          </div>
          <h1 className="subject-hero__title">
            {subject?.name || (subjectState.loading ? '…' : unitNoun.singular)}
            {subject && (
              <button type="button" className="subject-hero__listen" onClick={() => speak(subject.name)} aria-label={`Hear "${subject.name}"`}>
                <MdVolumeUp aria-hidden="true" />
              </button>
            )}
          </h1>

        </div>
        {nextLesson && !lessonState.loading && !subjectState.loading && (
          <div className="subject-hero__actions">
            {presentation.showProgressPercent && <div className="subject-hero__ring" role="progressbar" aria-label="Lesson completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(doneCount / lessons.length * 100)} aria-valuetext={`${doneCount} of ${lessons.length} lessons done`}>
              <svg viewBox="0 0 80 80" aria-hidden="true"><circle className="subject-hero__ring-track" cx="40" cy="40" r="35" /><circle className="subject-hero__ring-fill" cx="40" cy="40" r="35" pathLength="100" strokeDasharray={`${doneCount / lessons.length * 100} 100`} /></svg>
              <span aria-hidden="true"><strong>{doneCount}/{lessons.length}</strong><small>done</small></span>
            </div>}
            <button type="button" className="btn btn-accent btn-lg subject-hero__cta" onClick={() => openLesson(nextLesson)}>
              <MdPlayArrow aria-hidden="true" /> {doneCount > 0 ? 'Continue' : 'Start'}
            </button>
          </div>
        )}
      </header>

      {subjectState.loading || lessonState.loading ? (
        <div role="status" aria-busy="true"><span className="sk-sr">Loading lessons…</span><LessonPathSkeleton /></div>
      ) : subjectState.error || lessonState.error ? (
        <div className="subject-note is-error">
          <p>{subjectState.error || lessonState.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => { loadSubject(); loadLessons(); }}>
            <MdRefresh aria-hidden="true" /> Try again
          </button>
        </div>
      ) : lessons.length === 0 ? (
        <div className="subject-note">
          <h2>Lessons are on the way</h2>
          <p>
            {subject?.name || 'This subject'} lessons for {getClassLabel(viewingClass)}, {selectedTerm}, are being prepared.
            Check back soon.
          </p>
        </div>
      ) : (
        <div className="subject-lessons">{strandGroups.map((group, gi) => (
          <section key={group.strand || gi} className="lesson-group">
            {group.strand && <h2 className="lesson-group__title">{group.strand}</h2>}
            <ol className="lesson-path">
              {group.lessons.map((lesson, i) => {
                const done = isDone(lesson);
                const isNext = lesson === nextLesson && !done;
                const minutes = minutesOf(lesson);
                return (
                  <li key={lesson.id} className={`lesson-step${done ? ' is-done' : ''}${isNext ? ' is-next' : ''}`}>
                    {isNext && <span className="lesson-step__tag">Up next</span>}
                    <button type="button" className="lesson-step__button" onClick={() => openLesson(lesson)}>
                      <span className="lesson-step__num" aria-hidden="true">
                        {done ? <MdCheck /> : (lesson.lesson_number || i + 1)}
                      </span>
                      <span className="lesson-step__body">
                        <span className="lesson-step__title-row">
                          <span className="lesson-step__title">{lesson.title}</span>
                          {presentation.showReadingTime && minutes && (
                            <span className="lesson-step__duration"><MdSchedule aria-hidden="true" /> {minutes} min</span>
                          )}
                        </span>
                        <span className="lesson-step__meta">
                          {done && <span>Done</span>}<span>{[weekLabel(lesson), lessonSchedule(lesson).day ? `Day ${lessonSchedule(lesson).day}` : ''].filter(Boolean).join(' / ')}</span>
                        </span>
                      </span>
                      <MdPlayArrow className="lesson-step__go" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}</div>
      )}

      {showPractice && lessons.length > 0 && (
        <Link to={`/practice/${slug}`} className="subject-practice">
          <strong>Practise {subject?.name}</strong>
          <span>Questions on the {getClassLabel(homeClass)} topics you have covered.</span>
        </Link>
      )}
    </div>
  );
}
