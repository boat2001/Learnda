// Asks a signed-in learner which class they are in: their home class.
//
// This replaces Sharether's college / affiliate university / programme / level
// / semester / index-number gate. A Learnda learner needs exactly one fact
// before any content can be shown: their class (§5). SHS learners also pick a
// learning area, because §4.4 forbids showing every SHS subject to everyone.
//
// Free roam (§1): the home class is where Learn opens and progress is kept.
// Every class stays open to explore, and the home class can be changed later
// in Settings.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MdSchool, MdInfoOutline, MdCheck, MdCheckCircle } from 'react-icons/md';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import {
  CLASS_LEVELS_BY_GROUP,
  LEVEL_GROUPS,
  LEVEL_GROUP_LABELS,
  getLevelGroup,
} from '../../constants/education';
import SchoolAndTermFields from './SchoolAndTermFields';
import ClassTermFields from './ClassTermFields';
import './ClassPlacementPrompt.css';

const GROUP_ORDER = [
  LEVEL_GROUPS.KINDERGARTEN,
  LEVEL_GROUPS.PRIMARY,
  LEVEL_GROUPS.JHS,
  LEVEL_GROUPS.SHS,
];

// inModal: shown inside the change-class modal, which supplies the title.
export default function ClassPlacementPrompt({ mode = 'class', classLevel = null, onPlaced, onCancel, inModal = false }) {
  const { user, checkAuth } = useAuth();
  // 'edit' reopens the picker from the Learn header, pre-filled with the
  // learner's current class, term and school.
  const isEdit = mode === 'edit';
  const current = user?.academic_profile || {};
  const initialClass = classLevel || (isEdit ? current.class_level || null : null);
  const [accountType, setAccountType] = useState(user?.account_type || 'guardian');
  const [learnerName, setLearnerName] = useState(user?.learner_name || '');
  const [confirmed, setConfirmed] = useState(isEdit);
  const [selected, setSelected] = useState(initialClass);
  const [schoolStage, setSchoolStage] = useState(() => getLevelGroup(initialClass) || '');
  const [term, setTerm] = useState(current.term || 'Term 1');
  const [schoolName, setSchoolName] = useState(current.school_name || '');
  const [pathwayId, setPathwayId] = useState(isEdit ? current.pathway_id || null : null);
  const [isStemSchool, setIsStemSchool] = useState(isEdit ? Boolean(current.is_stem_school) : false);
  const [pathways, setPathways] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pathwaysLoading, setPathwaysLoading] = useState(false);
  const [pathwaysError, setPathwaysError] = useState('');
  const [pathwaysAttempt, setPathwaysAttempt] = useState(0);

  const selectedGroup = useMemo(() => getLevelGroup(selected), [selected]);
  const needsPathway = selectedGroup === LEVEL_GROUPS.SHS;

  // Reload pathways when the STEM-school answer changes: §4.4.9 keeps the STEM
  // pathway out of the list entirely unless the learner's school offers it.
  useEffect(() => {
    if (!needsPathway) return;
    let cancelled = false;
    // The current pathway is kept while the list reloads; the effect below
    // drops it if the new list no longer offers it.
    setPathways([]);
    setPathwaysLoading(true);
    setPathwaysError('');
    api.subjects.getPathways({ isStemSchool })
      .then((res) => { if (!cancelled) setPathways(res?.data || []); })
      .catch(() => { if (!cancelled) setPathwaysError('We couldn’t load the learning areas. Please try again.'); })
      .finally(() => { if (!cancelled) setPathwaysLoading(false); });
    return () => { cancelled = true; };
  }, [needsPathway, isStemSchool, pathwaysAttempt]);

  // If the learner deselects STEM eligibility while holding a STEM pathway,
  // drop the now-invalid choice rather than submitting something the API rejects.
  useEffect(() => {
    if (!pathwayId) return;
    const stillOffered = pathways.some((p) => p.id === pathwayId);
    if (pathways.length && !stillOffered) setPathwayId(null);
  }, [pathways, pathwayId]);

  // In the compact change-class modal, keeping the same class needs no
  // confirmation; switching to another class does.
  const compact = isEdit && inModal;
  const classChanged = selected !== initialClass;
  const canSubmit = Boolean(selected) && (!needsPathway || Boolean(pathwayId)) && !saving
    && (confirmed || (compact && !classChanged)) && (accountType !== 'guardian' || Boolean(learnerName.trim()));

  const handleSubmit = useCallback(async () => {
    if (!canSubmit) return;
    setSaving(true);
    setError('');
    try {
      await api.me.updateProfile({ account_type: accountType, learner_name: learnerName.trim() });
      await api.me.setClassPlacement({
          class_level: selected,
          pathway_id: needsPathway ? pathwayId : null,
          is_stem_school: needsPathway ? isStemSchool : false,
          term,
          school_name: schoolName.trim() || null,
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
      await checkAuth(true);
      await onPlaced?.();
    } catch (err) {
      setError(err?.message || 'We could not save your class. Please try again.');
      setSaving(false);
    }
  }, [canSubmit, selected, needsPathway, pathwayId, isStemSchool, onPlaced, accountType, learnerName, checkAuth, term, schoolName]);

  const pathwaySection = needsPathway ? (
        <section className="placement__pathways">
          <h2 className="placement__group-title">Learning area</h2>

          <label className="placement__checkbox">
            <input
              type="checkbox"
              checked={isStemSchool}
              onChange={(e) => setIsStemSchool(e.target.checked)}
            />
            <span>My school is a designated STEM school</span>
          </label>

          <div className="placement__options placement__options--stack">
            {pathways.map((pathway) => (
              <button
                key={pathway.id}
                type="button"
                className={`placement__option placement__option--wide${pathwayId === pathway.id ? ' is-selected' : ''}`}
                onClick={() => setPathwayId(pathway.id)}
                aria-pressed={pathwayId === pathway.id}
              >
                <span>
                  <strong>{pathway.name}</strong>
                  {pathway.description && <em>{pathway.description}</em>}
                </span>
                {pathwayId === pathway.id && <MdCheck aria-hidden="true" />}
              </button>
            ))}
            {pathwaysLoading && <p role="status" className="placement__note">Loading learning areas…</p>}
            {pathwaysError && <p role="alert" className="placement__error">{pathwaysError} <button type="button" onClick={() => setPathwaysAttempt((value) => value + 1)}>Try again</button></p>}
            {!pathwaysLoading && !pathwaysError && pathways.length === 0 && (
              <p className="placement__note">No learning areas are available yet.</p>
            )}
          </div>
        </section>
  ) : null;

  if (compact) {
    return (
      <form className="placement placement--in-modal guest-picker" onSubmit={(event) => { event.preventDefault(); handleSubmit(); }}>
        <ClassTermFields
          classLevel={selected}
          onClassChange={(code) => { setSelected(code); setPathwayId(null); setConfirmed(false); }}
          term={term}
          onTermChange={setTerm}
          disabled={saving}
          autoFocus
        />
        {pathwaySection}
        {classChanged && selected && (
          <label className="placement__checkbox ct-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={saving} />
            <span>Yes, this is my class now 👍</span>
          </label>
        )}
        {error && <p className="placement__error" role="alert">{error}</p>}
        <div className="placement__actions">
          {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>}
          <button type="submit" className="btn btn-primary placement__submit" disabled={!canSubmit}>
            {saving ? 'Saving…' : <><MdCheckCircle aria-hidden="true" /> Save</>}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={`placement${inModal ? ' placement--in-modal' : ''}`}>
      {!inModal && <header className="placement__header">
        <span className="placement__icon" aria-hidden="true"><MdSchool /></span>
        <h1 className="placement__title">
          {mode === 'pathway'
            ? 'Choose a learning area'
            : isEdit ? 'Change class or term'
            : accountType === 'guardian' ? 'Which class is your child in?' : 'Which class are you in?'}
        </h1>
        <p className="placement__sub">
          {mode === 'pathway'
            ? 'Your learning area decides which elective subjects you study.'
            : 'Learn opens on this class and keeps your progress there.'}
        </p>
      </header>}

      {mode !== 'pathway' && !isEdit && !(user?.account_type === 'guardian' && user?.learner_name) && (
        <fieldset className="placement__identity" disabled={saving}>
          <legend>Who is learning?</legend>
          <label className="placement__checkbox"><input type="radio" name="placement-account-type" checked={accountType === 'guardian'} onChange={() => setAccountType('guardian')} />My child, with my help</label>
          <label className="placement__checkbox"><input type="radio" name="placement-account-type" checked={accountType === 'learner'} onChange={() => setAccountType('learner')} />I manage my own learning</label>
          {accountType === 'guardian' && <label className="placement__name">Child’s first name or nickname
            <input value={learnerName} maxLength={80} onChange={(event) => setLearnerName(event.target.value)} autoComplete="off" />
            <small>Your contact and password stay with you. Your child needs no separate account.</small>
          </label>}
        </fieldset>
      )}
      {mode !== 'pathway' && !isEdit && user?.account_type === 'guardian' && user?.learner_name && (
        <p className="placement__learner-summary">Learning for <strong>{user.learner_name}</strong>. You manage the account and sign-in.</p>
      )}
      {mode !== 'pathway' && (
        <div className="placement__groups">
          <label className="placement__name">School stage
            <select value={schoolStage} disabled={saving} onChange={(event) => { setSchoolStage(event.target.value); setSelected(null); setPathwayId(null); setConfirmed(false); }}>
              <option value="">Choose a school stage</option>
              {GROUP_ORDER.map((group) => <option key={group} value={group}>{LEVEL_GROUP_LABELS[group]}</option>)}
            </select>
          </label>
          {GROUP_ORDER.filter((group) => group === schoolStage).map((group) => (
            <section key={group} className="placement__group">
              <h2 className="placement__group-title">{LEVEL_GROUP_LABELS[group]}</h2>
              <div className={`placement__options${[LEVEL_GROUPS.JHS, LEVEL_GROUPS.SHS].includes(group) ? ' placement__options--three' : ''}`}>
                {CLASS_LEVELS_BY_GROUP[group].map((level) => (
                  <button
                    key={level.code}
                    type="button"
                    className={`placement__option${selected === level.code ? ' is-selected' : ''}`}
                    onClick={() => { setSelected(level.code); setPathwayId(null); setConfirmed(false); }}
                    aria-pressed={selected === level.code}
                  >
                    {level.label}
                    {selected === level.code && <MdCheck aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </section>
          ))}
          {selected && (
            <SchoolAndTermFields
              levelGroup={selectedGroup}
              term={term}
              onTermChange={setTerm}
              schoolName={schoolName}
              onSchoolChange={setSchoolName}
              disabled={saving}
              showSchool={!isEdit}
            />
          )}
        </div>
      )}

      {pathwaySection}

      <p className="placement__notice">
        <MdInfoOutline aria-hidden="true" />
        You move up a class automatically at the start of each school year. If this is
        ever wrong, contact Learnda support for a correction.
      </p>

      <label className="placement__checkbox">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={saving || !selected} />
        <span>I confirm this is the learner’s current school class. It can be changed later in Settings.</span>
      </label>

      {error && <p className="placement__error" role="alert">{error}</p>}

      <div className="placement__actions">
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary placement__submit"
          onClick={handleSubmit}
          disabled={!canSubmit}
        >
          {saving ? 'Saving…' : isEdit ? 'Save' : 'Start learning'}
        </button>
      </div>
    </div>
  );
}
