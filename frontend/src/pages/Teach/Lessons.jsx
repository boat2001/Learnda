// Teacher Lessons: every subject's lessons for the class being taught.
// Each subject opens the same lesson pages learners use; inside a lesson,
// the menu has the lesson plan (objectives, timings and activities).
import { useCallback, useEffect, useState } from 'react';
import { MdRefresh } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import SubjectTile from '../../components/learning/SubjectTile';
import { getClassLabel } from '../../constants/education';
import TeacherClassBar, { useTeacherClass } from './TeacherClassBar';
import './Teach.css';

export default function TeacherLessons() {
  usePageTitle('Lessons');
  const { classLevel, subjects: taught } = useTeacherClass();
  const [state, setState] = useState({ loading: true, error: '', subjects: [] });

  const load = useCallback(async () => {
    if (!classLevel) { setState({ loading: false, error: '', subjects: [] }); return; }
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const res = await api.subjects.getAll({ classLevel });
      setState({ loading: false, error: '', subjects: res?.data?.subjects || [] });
    } catch (err) {
      setState({ loading: false, error: err?.message || 'We could not load the subjects.', subjects: [] });
    }
  }, [classLevel]);

  useEffect(() => { load(); }, [load]);

  // The subjects this teacher teaches come first.
  const ordered = [...state.subjects].sort((a, b) => Number(taught.includes(b.slug)) - Number(taught.includes(a.slug)));

  return (
    <section className="teach-page">
      <TeacherClassBar emoji="📖" title="Lessons" subtitle="Open any lesson to teach from it. Each lesson has a lesson plan in its menu." />

      {state.loading ? (
        <div className="teach-grid" aria-busy="true">{[1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="teach-skeleton" />)}</div>
      ) : state.error ? (
        <div className="teach-note" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={load}><MdRefresh aria-hidden="true" /> Try again</button>
        </div>
      ) : !ordered.length ? (
        <div className="teach-note"><p>No subjects for {getClassLabel(classLevel) || 'this class'} yet.</p></div>
      ) : (
        <div className="teach-grid">
          {ordered.map((subject) => (
            <SubjectTile
              key={subject.slug}
              subject={subject}
              mode="playful"
              showProgress={false}
              badge={taught.includes(subject.slug) ? 'You teach this' : null}
              to={`/learn/${encodeURIComponent(subject.slug)}?class=${encodeURIComponent(classLevel)}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
