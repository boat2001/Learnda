// The top of every teacher page: the page's name, and the classes the
// teacher teaches as chips. Tapping a chip switches the class the teacher is
// looking at (their AcademicProfile class), so Lessons, Assessment and TLRs
// all follow it. "Edit" changes the classes and subjects they teach.
import { useState } from 'react';
import { MdEdit } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel } from '../../constants/education';
import { playUiSound } from '../../utils/uiSounds';
import TeachingModal from './TeachingModal';
import './Teach.css';

export function useTeacherClass() {
  const { user } = useAuth();
  const classes = user?.teacher?.classes || [];
  return {
    classLevel: user?.class_level || classes[0] || null,
    classes,
    subjects: user?.teacher?.subjects || [],
    schoolName: user?.school_name || null,
  };
}

export default function TeacherClassBar({ emoji, title, subtitle }) {
  const { checkAuth } = useAuth();
  const { classLevel, classes } = useTeacherClass();
  const [switching, setSwitching] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  const choose = async (code) => {
    if (code === classLevel || switching) return;
    setSwitching(code);
    setError('');
    playUiSound('tab');
    try {
      await api.me.viewTeacherClass(code);
      await checkAuth(true);
    } catch (err) {
      setError(err?.message || 'That class did not open. Try again.');
    } finally {
      setSwitching(null);
    }
  };

  return (
    <header className="tc-head">
      <div className="tc-head__title">
        <span className="tc-head__emoji" aria-hidden="true">{emoji}</span>
        <div>
          <h1>{title}</h1>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
      </div>
      <div className="tc-classes" role="group" aria-label="Class">
        {classes.map((code) => (
          <button
            key={code}
            type="button"
            className={`tc-class${code === classLevel ? ' is-on' : ''}`}
            aria-pressed={code === classLevel}
            onClick={() => choose(code)}
            disabled={Boolean(switching)}
          >
            {switching === code ? '…' : getClassLabel(code)}
          </button>
        ))}
        <button type="button" className="tc-class tc-class--edit" onClick={() => setEditing(true)}>
          <MdEdit aria-hidden="true" /> My classes
        </button>
      </div>
      {error ? <p className="tc-error" role="alert">{error}</p> : null}
      <TeachingModal isOpen={editing} onClose={() => setEditing(false)} />
    </header>
  );
}
