// Lets a learner change their home class and term (free roam, §1). The home class is
// where Learn opens and where progress is kept; every other class stays open
// to explore either way. It still moves up automatically each school year,
// and the backend writes each change to the audit log.
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { ACADEMIC_TERMS, CLASS_LEVELS, LEVEL_GROUPS, LEVEL_GROUP_LABELS, getLevelGroup } from '../../constants/education';
import './ClassSwitcher.css';

export default function ClassSwitcher() {
  const { user, checkAuth } = useAuth();
  const [classLevel, setClassLevel] = useState(user?.class_level || '');
  const savedTerm = user?.academic_profile?.term || user?.term || ACADEMIC_TERMS[0];
  const [term, setTerm] = useState(savedTerm);
  const [pathwayId, setPathwayId] = useState(user?.pathway_id || '');
  const [isStemSchool, setIsStemSchool] = useState(Boolean(user?.is_stem_school));
  const [pathways, setPathways] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const needsPathway = getLevelGroup(classLevel) === LEVEL_GROUPS.SHS;

  // §4.4.9: the STEM pathway is listed only for designated STEM schools.
  useEffect(() => {
    if (!needsPathway) return undefined;
    let cancelled = false;
    api.subjects.getPathways({ isStemSchool })
      .then((res) => {
        if (cancelled) return;
        const list = res?.data || [];
        setPathways(list);
        setPathwayId((current) => (list.some((p) => p.id === current) ? current : ''));
      })
      .catch(() => { if (!cancelled) setError('We couldn’t load the learning areas.'); });
    return () => { cancelled = true; };
  }, [needsPathway, isStemSchool]);

  const classChanged = classLevel !== user?.class_level || (needsPathway && pathwayId !== user?.pathway_id);
  const unchanged = !classChanged && term === savedTerm;
  const canSave = Boolean(classLevel) && (!needsPathway || Boolean(pathwayId)) && !unchanged && !saving;

  const handleSwitch = async () => {
    if (!canSave) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.me.setClassPlacement({
        class_level: classLevel,
        pathway_id: needsPathway ? pathwayId : null,
        is_stem_school: needsPathway && isStemSchool,
        term,
      });
      await checkAuth(true);
      setMessage(classChanged ? `Saved. Learn now opens on your new class, ${term}.` : `Saved. Learn now opens on ${term}.`);
    } catch (err) {
      setError(err?.message || 'We could not save your class and term.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-form-group">
      <label htmlFor="settings_class_level">Class</label>
      <select id="settings_class_level" value={classLevel} disabled={saving}
        onChange={(e) => { setClassLevel(e.target.value); setPathwayId(''); setMessage(''); }}>
        {!classLevel && <option value="">Choose a class</option>}
        {Object.values(LEVEL_GROUPS).map((group) => (
          <optgroup key={group} label={LEVEL_GROUP_LABELS[group]}>
            {CLASS_LEVELS.filter((level) => level.levelGroup === group).map((level) => (
              <option key={level.code} value={level.code}>{level.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <span className="settings-label" id="settings_term_label">Term</span>
      <div className="class-switcher__terms" role="radiogroup" aria-labelledby="settings_term_label">
        {ACADEMIC_TERMS.map((value) => (
          <button key={value} type="button" role="radio" aria-checked={term === value} disabled={saving}
            className={`class-switcher__term${term === value ? ' is-on' : ''}`}
            onClick={() => { setTerm(value); setMessage(''); }}>
            {value}
          </button>
        ))}
      </div>
      {needsPathway && (
        <>
          <label className="settings-checkbox">
            <input type="checkbox" checked={isStemSchool} disabled={saving}
              onChange={(e) => { setIsStemSchool(e.target.checked); setMessage(''); }} />
            {' '}My school is a designated STEM school
          </label>
          <select aria-label="Learning area" value={pathwayId} disabled={saving}
            onChange={(e) => { setPathwayId(e.target.value); setMessage(''); }}>
            <option value="">Choose a learning area</option>
            {pathways.map((pathway) => <option key={pathway.id} value={pathway.id}>{pathway.name}</option>)}
          </select>
        </>
      )}
      <button type="button" className="settings-save-btn" onClick={handleSwitch} disabled={!canSave}>
        {saving ? 'Saving…' : 'Save class and term'}
      </button>
      {message && <p className="settings-note settings-note--info" role="status">{message}</p>}
      {error && <p className="settings-note" role="alert">{error}</p>}
    </div>
  );
}
