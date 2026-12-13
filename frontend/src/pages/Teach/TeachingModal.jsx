// "My classes": change the classes and subjects a teacher teaches. The form
// sits in a modal on teacher pages and inline in Settings ("What I teach").
import { useEffect, useState } from 'react';
import FormModal from '../../components/common/FormModal';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { CLASS_LEVELS, LEVEL_GROUP_LABELS } from '../../constants/education';
import '../../components/auth/learner/LearnerAccess.css';
import '../../components/auth/teacher/TeacherAccess.css';

const GROUPS = ['KINDERGARTEN', 'PRIMARY', 'JHS', 'SHS'];

export function TeachingForm({ isOpen = true, onSaved }) {
  const { user, checkAuth } = useAuth();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [options, setOptions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setClasses(user?.teacher?.classes || []);
    setSubjects(user?.teacher?.subjects || []);
    setError('');
  }, [isOpen, user?.teacher]);

  const classKey = classes.join(',');
  useEffect(() => {
    const codes = classKey ? classKey.split(',') : [];
    if (!isOpen || !codes.length) { setOptions([]); return undefined; }
    let cancelled = false;
    Promise.allSettled(codes.map((code) => api.subjects.getAll({ classLevel: code }))).then((results) => {
      if (cancelled) return;
      const bySlug = new Map();
      results.forEach((result) => (result.status === 'fulfilled' ? result.value?.data?.subjects || [] : [])
        .forEach((subject) => { if (!bySlug.has(subject.slug)) bySlug.set(subject.slug, subject.name); }));
      setOptions([...bySlug].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name)));
    });
    return () => { cancelled = true; };
  }, [isOpen, classKey]);

  const toggle = (list, setList, value) => setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const save = async (event) => {
    event.preventDefault();
    if (!classes.length) return;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const known = new Set(options.map((option) => option.slug));
      await api.me.updateTeaching({ classes, subjects: options.length ? subjects.filter((slug) => known.has(slug)) : subjects });
      await checkAuth(true);
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setError(err?.message || 'We could not save that. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="la-screen ta-root" onSubmit={save}>
        <fieldset className="la-field">
          <legend>Classes you teach</legend>
          {GROUPS.map((group) => (
            <div key={group} className="ta-group">
              <span className="ta-group__label">{LEVEL_GROUP_LABELS[group] || group}</span>
              <div className="la-chips">
                {CLASS_LEVELS.filter((level) => level.levelGroup === group).map((level) => (
                  <button key={level.code} type="button" className={`la-chip ${classes.includes(level.code) ? 'is-on' : ''}`}
                    aria-pressed={classes.includes(level.code)} onClick={() => toggle(classes, setClasses, level.code)}>
                    {level.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
        {options.length > 0 && (
          <fieldset className="la-field">
            <legend>Subjects you teach</legend>
            <div className="la-chips">
              {options.map((subject) => (
                <button key={subject.slug} type="button" className={`la-chip ${subjects.includes(subject.slug) ? 'is-on' : ''}`}
                  aria-pressed={subjects.includes(subject.slug)} onClick={() => toggle(subjects, setSubjects, subject.slug)}>
                  {subject.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        {saved && !onSaved ? <p className="st-success" role="status">✓ Saved</p> : null}
        <button type="submit" className="la-btn la-btn--primary" disabled={saving || !classes.length}>{saving ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

export default function TeachingModal({ isOpen, onClose }) {
  return (
    <FormModal isOpen={isOpen} onClose={onClose} title="🍎 What you teach" subtitle="Your classes and subjects shape Lessons, Assessment and TLRs." modalClassName="ct-modal">
      <TeachingForm isOpen={isOpen} onSaved={onClose} />
    </FormModal>
  );
}
