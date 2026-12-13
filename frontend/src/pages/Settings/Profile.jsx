// Settings › About me: photo, name, hobbies, and (for learner accounts) the
// parent on record. Class and school live in their own tab.
import { useRef, useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { FiCamera, FiCheck, FiCheckCircle, FiAlertCircle, FiPlus, FiSave } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import { isTeacher } from '../../components/layout/navItems';
import { useAnalytics } from '../../hooks/useAnalytics';
import api from '../../services/api';
import { APP_STATE_SCOPES, emitStateChanged } from '../../utils/appEvents';
import { getUserDisplayContact, isPhonePlaceholderEmail } from '../../utils/displayContact';
import { INTERESTS, INTEREST_EMOJI, MAX_INTERESTS } from '../../constants/interests';
import UserAvatar from '../../components/common/UserAvatar';
import { playUiSound } from '../../utils/uiSounds';
import './Settings.css';
import './SettingsFun.css';

const AvatarCropModal = lazy(() => import('../../components/AvatarCropModal'));

const sameList = (a = [], b = []) => a.length === b.length && a.every((v, i) => v === b[i]);
const maskPhone = (phone = '') => (phone ? `${phone.slice(0, 4)} ••• ${phone.slice(-2)}` : '');

export default function Profile() {
  const { user, updateUser, checkAuth } = useAuth();
  const { trackEvent } = useAnalytics();
  const avatarInputRef = useRef(null);
  const isLearnerAccount = user?.sign_in_method === 'device';
  // Teachers have no learner/guardian choice and no "things I love".
  const teacher = isTeacher(user);

  const [form, setForm] = useState({ full_name: '', learner_name: '', account_type: 'learner' });
  const [interests, setInterests] = useState([]);
  const [customInterest, setCustomInterest] = useState('');
  const [saving, setSaving] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [cropSrc, setCropSrc] = useState(null);

  useEffect(() => {
    if (!user) return;
    setForm({ full_name: user.full_name || '', learner_name: user.learner_name || '', account_type: user.account_type || 'learner' });
    setInterests(Array.isArray(user.interests) ? user.interests : []);
  }, [user]);

  const dirty = Boolean(user) && (
    form.full_name.trim() !== (user.full_name || '')
    || !sameList(interests, user.interests || [])
    || (!isLearnerAccount && (form.account_type !== (user.account_type || 'learner') || form.learner_name !== (user.learner_name || '')))
  );

  const edit = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccess('');
    setError('');
  };

  const toggleInterest = (value) => {
    setSuccess('');
    if (interests.includes(value)) {
      setInterests(interests.filter((v) => v !== value));
      playUiSound('toggleOff');
    } else if (interests.length < MAX_INTERESTS) {
      setInterests([...interests, value]);
      playUiSound('toggleOn');
    }
  };

  const addCustomInterest = () => {
    const value = customInterest.trim().slice(0, 40);
    if (value && !interests.some((v) => v.toLowerCase() === value.toLowerCase())) toggleInterest(value);
    setCustomInterest('');
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.full_name.trim()) {
      setError('Your name cannot be empty.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = { full_name: form.full_name.trim(), interests };
      if (!isLearnerAccount && !teacher) {
        payload.account_type = form.account_type;
        payload.learner_name = form.account_type === 'guardian' ? form.learner_name.trim() : null;
      }
      const result = await updateUser(payload);
      if (!result.success) throw new Error(result.error || 'We could not save that.');
      setSuccess('Saved! Looking good. ✨');
      playUiSound('success');
      emitStateChanged([APP_STATE_SCOPES.PROFILE, APP_STATE_SCOPES.SETTINGS], { source: 'settings.profile.save' });
      trackEvent('profile_updated');
    } catch (err) {
      setError(err.message || 'We could not save that.');
    } finally {
      setSaving(false);
    }
  };

  const pickPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      setAvatarError('Pick a JPG, PNG, GIF or WEBP picture.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('That picture is too big. Pick one under 5 MB.');
      return;
    }
    setAvatarError('');
    setCropSrc(URL.createObjectURL(file));
  };

  const confirmCrop = useCallback(async (blob) => {
    const objectUrl = cropSrc;
    setCropSrc(null);
    const formData = new FormData();
    formData.append('avatar', blob, 'avatar.jpg');
    setAvatarLoading(true);
    setAvatarError('');
    try {
      const data = await api.user.updateAvatar(formData);
      if (!data?.success) throw new Error(data?.error || 'We could not upload that photo.');
      trackEvent('avatar_updated', { file_type: 'image/jpeg' });
      await checkAuth(true);
      emitStateChanged([APP_STATE_SCOPES.PROFILE], { source: 'settings.profile.avatar' });
      setSuccess('New photo! 📸');
      playUiSound('success');
    } catch (err) {
      setAvatarError(err.message || 'We could not upload that photo.');
    } finally {
      setAvatarLoading(false);
      URL.revokeObjectURL(objectUrl);
    }
  }, [cropSrc, trackEvent, checkAuth]);

  const cancelCrop = useCallback(() => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  }, [cropSrc]);

  const custom = interests.filter((v) => !INTERESTS.includes(v));
  const contact = getUserDisplayContact(user);

  return (
    <>
      {cropSrc && (
        <Suspense fallback={null}>
          <AvatarCropModal src={cropSrc} onConfirm={confirmCrop} onCancel={cancelCrop} />
        </Suspense>
      )}
      <form className="st-panel" onSubmit={save}>
        <header className="st-panel__head">
          <span className="st-panel__emoji" aria-hidden="true">🙋</span>
          <div>
            <h2>About me</h2>
            <p>Your photo, your name and the things you love.</p>
          </div>
        </header>

        <section className="st-card st-photo">
          <button
            type="button"
            className="st-photo__btn"
            onClick={() => avatarInputRef.current?.click()}
            disabled={avatarLoading}
            title="Change your photo"
          >
            <UserAvatar src={user?.avatar_url} name={user?.full_name} fallbackClassName="st-photo__fallback" />
            <span className="st-photo__cam" aria-hidden="true"><FiCamera /></span>
          </button>
          <div>
            <strong>{avatarLoading ? 'Uploading…' : 'Your photo'}</strong>
            <p className="st-muted">Tap it to take a new one or pick from your gallery.</p>
            {avatarError ? <p className="st-error" role="alert">{avatarError}</p> : null}
          </div>
          <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={pickPhoto} disabled={avatarLoading} />
        </section>

        <section className="st-card">
          <h3 className="st-card__title">{!isLearnerAccount && form.account_type === 'guardian' ? 'Parent or guardian name' : 'My name'}</h3>
          <input
            className="st-input"
            type="text"
            value={form.full_name}
            maxLength={80}
            onChange={(e) => edit('full_name', e.target.value)}
            disabled={saving}
            aria-label="Name"
          />
          {teacher && contact ? (
            <p className="st-muted">{isPhonePlaceholderEmail(user?.email) ? 'Phone' : 'Email'}: {contact}</p>
          ) : null}
          {!isLearnerAccount && !teacher ? (
            <>
              <label className="st-label" htmlFor="st-account-type">Who learns on this account?</label>
              <select id="st-account-type" className="st-input" value={form.account_type} onChange={(e) => edit('account_type', e.target.value)} disabled={saving}>
                <option value="learner">Me: I manage my own learning</option>
                <option value="guardian">My child: I manage their sign-in</option>
              </select>
              {form.account_type === 'guardian' ? (
                <>
                  <label className="st-label" htmlFor="st-learner-name">Child&apos;s first name or nickname</label>
                  <input id="st-learner-name" className="st-input" value={form.learner_name} maxLength={80}
                    onChange={(e) => edit('learner_name', e.target.value)} disabled={saving} required />
                </>
              ) : null}
              {contact ? (
                <p className="st-muted">{isPhonePlaceholderEmail(user?.email) ? 'Phone' : 'Email'}: {contact}</p>
              ) : null}
            </>
          ) : null}
        </section>

        {!teacher ? <section className="st-card">
          <h3 className="st-card__title">Things I love</h3>
          <p className="st-muted">Pick up to {MAX_INTERESTS}. Learnda uses them to make examples more fun.</p>
          <div className="st-chips">
            {[...INTERESTS, ...custom].map((value) => {
              const on = interests.includes(value);
              return (
                <button key={value} type="button" className={`st-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleInterest(value)}>
                  <span aria-hidden="true">{on ? <FiCheck /> : INTEREST_EMOJI[value] || '⭐'}</span> {value}
                </button>
              );
            })}
          </div>
          <div className="st-inline">
            <input
              className="st-input"
              type="text"
              value={customInterest}
              maxLength={40}
              placeholder="Something else?"
              onChange={(e) => setCustomInterest(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomInterest(); } }}
            />
            <button type="button" className="st-btn st-btn--soft" onClick={addCustomInterest} disabled={!customInterest.trim() || interests.length >= MAX_INTERESTS}>
              <FiPlus aria-hidden="true" /> Add
            </button>
          </div>
          <p className="st-muted">{interests.length} of {MAX_INTERESTS} picked</p>
        </section> : null}

        {isLearnerAccount && (user?.guardian_name || user?.guardian_phone) ? (
          <section className="st-card st-family">
            <span className="st-family__emoji" aria-hidden="true">👨‍👩‍👧</span>
            <div>
              <h3 className="st-card__title">My parent or guardian</h3>
              <p className="st-family__who">
                {user.guardian_name ? <strong>{user.guardian_name}</strong> : null}
                {user.guardian_phone ? <span className="st-family__phone">📞 {maskPhone(user.guardian_phone)}</span> : null}
              </p>
              <p className="st-muted">This phone can help you if you forget your PIN or need your account on another device.</p>
            </div>
          </section>
        ) : null}

        {success ? <p className="st-success" role="status"><FiCheckCircle aria-hidden="true" /> {success}</p> : null}
        {error ? <p className="st-error" role="alert"><FiAlertCircle aria-hidden="true" /> {error}</p> : null}

        <div className="st-actions">
          <button type="submit" className="st-btn st-btn--primary" disabled={saving || !dirty}>
            <FiSave aria-hidden="true" /> {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </>
  );
}
