// Lets an admin move their own class to review lessons and practice at any
// level. Learners never see this: their class is owned by the academic year
// (§1.4, §6.4). The backend records each switch as an audited override (§6.5).
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { CLASS_LEVELS, LEVEL_GROUPS, LEVEL_GROUP_LABELS, getLevelGroup } from '../../constants/education';

export default function AdminClassSwitcher() {
  const { user, checkAuth } = useAuth();
  const [classLevel, setClassLevel] = useState(user?.class_level || '');
  const [pathwayId, setPathwayId] = useState(user?.pathway_id || '');
  const [pathways, setPathways] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const needsPathway = getLevelGroup(classLevel) === LEVEL_GROUPS.SHS;

  useEffect(() => {
    if (!needsPathway || pathways.length) return;
    // STEM schools see every pathway, so ask for that list.
    api.subjects.getPathways({ isStemSchool: true })
      .then((res) => setPathways(res?.data || []))
      .catch(() => setError('We couldn’t load the learning areas.'));
  }, [needsPathway, pathways.length]);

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
        is_stem_school: needsPathway,
      });
      await checkAuth(true);
      setMessage('Class switched. Lessons and practice now come from the new class.');
    } catch (err) {
      setError(err?.message || 'We could not switch your class.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-form-group">
      <label htmlFor="admin_class_level">Switch class (admin)</label>
      <select id="admin_class_level" value={classLevel} disabled={saving}
        onChange={(e) => { setClassLevel(e.target.value); setPathwayId(''); setMessage(''); }}>
        {Object.values(LEVEL_GROUPS).map((group) => (
          <optgroup key={group} label={LEVEL_GROUP_LABELS[group]}>
            {CLASS_LEVELS.filter((level) => level.levelGroup === group).map((level) => (
              <option key={level.code} value={level.code}>{level.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {needsPathway && (
        <select aria-label="Learning area" value={pathwayId} disabled={saving}
          onChange={(e) => { setPathwayId(e.target.value); setMessage(''); }}>
          <option value="">Choose a learning area</option>
          {pathways.map((pathway) => <option key={pathway.id} value={pathway.id}>{pathway.name}</option>)}
        </select>
      )}
      <button type="button" className="settings-save-btn" onClick={handleSwitch} disabled={!canSave}>
        {saving ? 'Switching…' : 'Switch class'}
      </button>
      {message && <p className="settings-note settings-note--info" role="status">{message}</p>}
      {error && <p className="settings-note" role="alert">{error}</p>}
    </div>
  );
}
