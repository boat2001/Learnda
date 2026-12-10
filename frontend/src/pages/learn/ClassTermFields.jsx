// The class and term, compact and playful: a class dropdown grouped by school
// stage, and three chunky term buttons. Side by side on wider screens, stacked
// on phones. Used by every "Which class / Change class or term" modal.
import {
  ACADEMIC_TERMS,
  CLASS_LEVELS_BY_GROUP,
  LEVEL_GROUPS,
} from '../../constants/education';
import { playUiSound } from '../../utils/uiSounds';

const GROUPS = [
  { key: LEVEL_GROUPS.KINDERGARTEN, label: '🧸 Kindergarten' },
  { key: LEVEL_GROUPS.PRIMARY, label: '✏️ Primary' },
  { key: LEVEL_GROUPS.JHS, label: '📘 Junior High' },
  { key: LEVEL_GROUPS.SHS, label: '🎓 Senior High' },
];

export default function ClassTermFields({ classLevel, onClassChange, term, onTermChange, disabled = false, autoFocus = false }) {
  return (
    <div className="ct-fields">
      <label className="placement__name ct-fields__class">
        <span className="ct-fields__label"><span aria-hidden="true">🏫</span> Class</span>
        <select
          value={classLevel || ''}
          onChange={(event) => { onClassChange(event.target.value); playUiSound('quizOptionSelect'); }}
          disabled={disabled}
          autoFocus={autoFocus}
          required
        >
          <option value="" disabled>Choose your class</option>
          {GROUPS.map((group) => (
            <optgroup key={group.key} label={group.label}>
              {CLASS_LEVELS_BY_GROUP[group.key].map((level) => (
                <option key={level.code} value={level.code}>{level.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div className="placement__name ct-fields__term">
        <span className="ct-fields__label" id="ct-term-label"><span aria-hidden="true">📅</span> Term</span>
        <div className="ct-terms" role="radiogroup" aria-labelledby="ct-term-label">
          {ACADEMIC_TERMS.map((value, index) => (
            <label key={value} className={`ct-term${term === value ? ' is-on' : ''}`}>
              <input type="radio" name="ct-term" value={value} checked={term === value} disabled={disabled} onChange={() => { onTermChange(value); playUiSound('tab'); }} />
              <span className="visually-hidden">Term </span>{index + 1}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
