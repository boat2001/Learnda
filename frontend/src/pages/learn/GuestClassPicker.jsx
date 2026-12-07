// A guest's class picker: the first thing Learn shows before any subjects.
//
// No account is needed. The choice (class, term, school) is kept on this
// device; signing in later moves the learner onto their own home class.
import { useState } from 'react';
import { MdSchool, MdCheck } from 'react-icons/md';
import {
  CLASS_LEVELS_BY_GROUP,
  LEVEL_GROUPS,
  LEVEL_GROUP_LABELS,
  getLevelGroup,
} from '../../constants/education';
import { readGuestSchool, readGuestTerm } from '../../utils/guestProgress';
import SchoolAndTermFields from './SchoolAndTermFields';
import './ClassPlacementPrompt.css';

const GROUP_ORDER = [LEVEL_GROUPS.KINDERGARTEN, LEVEL_GROUPS.PRIMARY, LEVEL_GROUPS.JHS, LEVEL_GROUPS.SHS];

// inModal: shown inside the change-class modal, which supplies the title.
// Changing class keeps the school already chosen; it is not asked again.
export default function GuestClassPicker({ initialClass = null, onDone, onCancel, inModal = false }) {
  const [selected, setSelected] = useState(initialClass);
  const [schoolStage, setSchoolStage] = useState(() => getLevelGroup(initialClass) || '');
  const [term, setTerm] = useState(() => readGuestTerm() || 'Term 1');
  const [schoolName, setSchoolName] = useState(() => readGuestSchool() || '');

  return (
    <div className={`placement${inModal ? ' placement--in-modal' : ''}`}>
      {!inModal && <header className="placement__header">
        <span className="placement__icon" aria-hidden="true"><MdSchool /></span>
        <h1 className="placement__title">{initialClass ? 'Change class or term' : 'Which class are you in?'}</h1>
        <p className="placement__sub"></p>
      </header>}

      <div className="placement__groups">
        <label className="placement__name">School stage
          <select
            value={schoolStage}
            onChange={(event) => { setSchoolStage(event.target.value); setSelected(null); }}
          >
            <option value="">Choose a school stage</option>
            {GROUP_ORDER.map((group) => <option key={group} value={group}>{LEVEL_GROUP_LABELS[group]}</option>)}
          </select>
        </label>

        {schoolStage && (
          <section className="placement__group">
            <h2 className="placement__group-title">{LEVEL_GROUP_LABELS[schoolStage]}</h2>
            <div className={`placement__options${[LEVEL_GROUPS.JHS, LEVEL_GROUPS.SHS].includes(schoolStage) ? ' placement__options--three' : ''}`}>
              {CLASS_LEVELS_BY_GROUP[schoolStage].map((level) => (
                <button
                  key={level.code}
                  type="button"
                  className={`placement__option${selected === level.code ? ' is-selected' : ''}`}
                  onClick={() => setSelected(level.code)}
                  aria-pressed={selected === level.code}
                >
                  {level.label}
                  {selected === level.code && <MdCheck aria-hidden="true" />}
                </button>
              ))}
            </div>
          </section>
        )}

        {selected && (
          <SchoolAndTermFields
            levelGroup={getLevelGroup(selected)}
            term={term}
            onTermChange={setTerm}
            schoolName={schoolName}
            onSchoolChange={setSchoolName}
            showSchool={!initialClass}
          />
        )}
      </div>

      <div className="placement__actions">
        {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>}
        <button
          type="button"
          className="btn btn-primary placement__submit"
          disabled={!selected}
          onClick={() => onDone({ classLevel: selected, term, schoolName: schoolName.trim() })}
        >
          {initialClass ? 'Save' : 'Start learning'}
        </button>
      </div>
    </div>
  );
}
