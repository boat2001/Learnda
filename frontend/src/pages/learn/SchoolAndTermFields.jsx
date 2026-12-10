// Term and school fields shared by the class pickers (guest and signed-in).
//
// The school is suggested from Learnda's Ghana schools directory as the learner
// types, closest to the chosen stage first; any typed name is accepted. It is a
// display label only: it never decides what a learner can see.
import { ACADEMIC_TERMS } from '../../constants/education';
import SchoolPicker from '../../components/common/SchoolPicker';

export default function SchoolAndTermFields({
  levelGroup, term, onTermChange, schoolName, onSchoolChange, disabled = false, showSchool = true,
}) {
  return (
    <div className="placement__extras">
      <label className="placement__name">Term
        <select value={term} disabled={disabled} onChange={(event) => onTermChange(event.target.value)}>
          {ACADEMIC_TERMS.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>

      {showSchool && <label className="placement__name">School <span className="placement__optional">(optional)</span>
        <SchoolPicker
          value={schoolName || ''}
          onChange={(name) => onSchoolChange(name)}
          levelGroup={levelGroup}
          disabled={disabled}
          placeholder="e.g. Asokwa M/A Basic School"
        />
      </label>}
    </div>
  );
}
