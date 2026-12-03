// Lets a learner change their home class (free roam, §1). The home class is
// where Learn opens and where progress is kept; every other class stays open
// to explore either way. It still moves up automatically each school year,
// and the backend writes each change to the audit log.
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { CLASS_LEVELS, LEVEL_GROUPS, LEVEL_GROUP_LABELS, getLevelGroup } from '../../constants/education';

export default function ClassSwitcher() {
  const { user, checkAuth } = useAuth();
  const [classLevel, setClassLevel] = useState(user?.class_level || '');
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

  const unchanged = classLevel === user?.class_level && (!needsPathway || pathwayId === user?.pathway_id);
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
      });
      await checkAuth(true);
      setMessage('Class changed. Learn now opens on your new class.');
    } catch (err) {
      setError(err?.message || 'We could not change your class.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-form-group">
      <label htmlFor="settings_class_level">Change class</label>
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
        {saving ? 'Saving…' : 'Change class'}
      </button>
      {message && <p className="settings-note settings-note--info" role="status">{message}</p>}
      {error && <p className="settings-note" role="alert">{error}</p>}
    </div>
  );
}
