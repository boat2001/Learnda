// Settings › School & class. The school is set at registration and changed
// here when a learner moves school; it shows in the Learn, Practice and Arena
// headers. The class switcher is the same one Profile used to hold.
import { useEffect, useState } from 'react';
import { FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel, getLevelGroup } from '../../constants/education';
import SchoolPicker from '../../components/common/SchoolPicker';
import { APP_STATE_SCOPES, emitStateChanged } from '../../utils/appEvents';
import { playUiSound } from '../../utils/uiSounds';
import ClassSwitcher from './ClassSwitcher';
import './Settings.css';
import './SettingsFun.css';

export default function SchoolAndClass() {
  const { user, updateUser } = useAuth();
  const [school, setSchool] = useState(user?.school_name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { setSchool(user?.school_name || ''); }, [user?.school_name]);

  const trimmed = school.trim();
  const canSave = trimmed.length >= 2 && trimmed !== (user?.school_name || '') && !saving && Boolean(user?.class_level);

  const saveSchool = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const result = await updateUser({ school_name: trimmed });
      if (!result.success) throw new Error(result.error || 'We could not save your school.');
      setMessage(user?.school_name ? `New school, new adventures! 🎒 You are now at ${trimmed}.` : 'School saved! 🏫');
      playUiSound('success');
      emitStateChanged([APP_STATE_SCOPES.PROFILE], { source: 'settings.school.save' });
    } catch (err) {
      setError(err.message || 'We could not save your school.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="st-panel">
      <header className="st-panel__head">
        <span className="st-panel__emoji" aria-hidden="true">🏫</span>
        <div>
          <h2>School &amp; class</h2>
          <p>Where you learn and which class you are in.</p>
        </div>
      </header>

      <form className="st-card" onSubmit={saveSchool}>
        <h3 className="st-card__title">My school</h3>
        <p className="st-muted">Changed school? Type the new one here. It shows at the top of Learn, Practice and Arena.</p>
        <div className="st-inline">
          <SchoolPicker
            inputId="settings-school"
            inputClassName="st-input"
            value={school}
            levelGroup={getLevelGroup(user?.class_level)}
            placeholder="Type your school's name"
            onChange={(name) => { setSchool(name); setMessage(''); setError(''); }}
            disabled={saving}
            ariaLabel="School name"
          />
          <button type="submit" className="st-btn st-btn--primary" disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
        {!user?.class_level ? <p className="st-muted">Choose your class below first.</p> : null}
        {message ? <p className="st-success" role="status"><FiCheckCircle aria-hidden="true" /> {message}</p> : null}
        {error ? <p className="st-error" role="alert"><FiAlertCircle aria-hidden="true" /> {error}</p> : null}
      </form>

      <section className="st-card">
        <h3 className="st-card__title">My class</h3>
        <div className="st-stats">
          <div className="st-stat">
            <span className="st-stat__label">Class</span>
            <strong>{user?.class_level ? getClassLabel(user.class_level) : 'Not set yet'}</strong>
          </div>
          {user?.term ? (
            <div className="st-stat">
              <span className="st-stat__label">Term</span>
              <strong>{user.term}</strong>
            </div>
          ) : null}
          {user?.academic_year ? (
            <div className="st-stat">
              <span className="st-stat__label">School year</span>
              <strong>{user.academic_year}</strong>
            </div>
          ) : null}
        </div>
        <ClassSwitcher />
        <p className="st-muted">
          You move up a class by yourself at the start of each school year. 🎉 Every other class stays open to explore from Learn.
        </p>
      </section>
    </div>
  );
}
