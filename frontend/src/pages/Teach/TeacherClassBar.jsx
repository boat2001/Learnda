// The compact heading shared by teacher pages, with class switching kept in
// a separate control below it.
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

  const classOptions = [...new Set([...classes, ...(classLevel ? [classLevel] : [])])];

  return (
    <>
      <header className="tc-head">
        <div className="tc-head__title">
          <span className="tc-head__emoji" aria-hidden="true">{emoji}</span>
          <div>
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
        </div>
      </header>
      <div className="tc-class-control">
        {classOptions.length > 1 ? (
          <label className="tc-class-control__picker">
            <span>Teaching class</span>
            <select value={classLevel || ''} onChange={(event) => choose(event.target.value)} disabled={Boolean(switching)}>
              {classOptions.map((code) => <option key={code} value={code}>{getClassLabel(code)}</option>)}
            </select>
          </label>
        ) : (
          <span className="tc-class-control__current">Teaching {getClassLabel(classLevel) || 'class not set'}</span>
        )}
        <button type="button" className="tc-class-control__edit" onClick={() => setEditing(true)}>
          <MdEdit aria-hidden="true" /> My classes
        </button>
      </div>
      {error ? <p className="tc-error" role="alert">{error}</p> : null}
      <TeachingModal isOpen={editing} onClose={() => setEditing(false)} />
    </>
  );
}
