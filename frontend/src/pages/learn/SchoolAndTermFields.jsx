// Term and school fields shared by the class pickers (guest and signed-in).
//
// The school is picked from Learnda's schools directory, filtered to the
// chosen school stage, with "Other school" for anything not listed. It is a
// display label only: it never decides what a learner can see.
import { useMemo, useState } from 'react';
import { ACADEMIC_TERMS, LEVEL_GROUPS } from '../../constants/education';
import { SCHOOL_PROFILES } from '../academics/schoolProfiles';

const OTHER = '__other__';

const CATEGORY_FOR_GROUP = {
  [LEVEL_GROUPS.KINDERGARTEN]: 'kg-primary',
  [LEVEL_GROUPS.PRIMARY]: 'kg-primary',
  [LEVEL_GROUPS.JHS]: 'jhs',
  [LEVEL_GROUPS.SHS]: 'shs',
};

export default function SchoolAndTermFields({
  levelGroup, term, onTermChange, schoolName, onSchoolChange, disabled = false, showSchool = true,
}) {
  const schools = useMemo(() => {
    const category = CATEGORY_FOR_GROUP[levelGroup];
    return SCHOOL_PROFILES.filter((school) => !category || school.categories.includes(category));
  }, [levelGroup]);

  const isListed = Boolean(schoolName) && SCHOOL_PROFILES.some((school) => school.name === schoolName);
  const [choosingOther, setChoosingOther] = useState(Boolean(schoolName) && !isListed);
  const selectValue = choosingOther ? OTHER : (isListed ? schoolName : '');

  return (
    <div className="placement__extras">
      <label className="placement__name">Term
        <select value={term} disabled={disabled} onChange={(event) => onTermChange(event.target.value)}>
          {ACADEMIC_TERMS.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>

      {showSchool && <label className="placement__name">School <span className="placement__optional">(optional)</span>
        <select
          value={selectValue}
          disabled={disabled}
          onChange={(event) => {
            const { value } = event.target;
            if (value === OTHER) {
              setChoosingOther(true);
              onSchoolChange(isListed ? '' : schoolName || '');
            } else {
              setChoosingOther(false);
              onSchoolChange(value);
            }
          }}
        >
          <option value="">Choose your school</option>
          {schools.map((school) => (
            <option key={school.slug} value={school.name}>{school.name} – {school.location}</option>
          ))}
          <option value={OTHER}>Other school…</option>
        </select>
      </label>}

      {showSchool && choosingOther && (
        <label className="placement__name">School name
          <input
            value={schoolName || ''}
            maxLength={160}
            disabled={disabled}
            autoComplete="off"
            placeholder="e.g. Asokwa M/A Basic School"
            onChange={(event) => onSchoolChange(event.target.value)}
          />
        </label>
      )}
    </div>
  );
}
