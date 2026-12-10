// A guest's class picker: just the class and the term. It always sits inside
// a modal: the first visit (GuestClassGate) and "Change class or term"
// (ClassTermModal).
//
// No account is needed. The choice is kept on this device; signing in later
// moves the learner onto their own home class.
import { useState } from 'react';
import { MdCheckCircle } from 'react-icons/md';
import { readGuestTerm } from '../../utils/guestProgress';
import ClassTermFields from './ClassTermFields';
import './ClassPlacementPrompt.css';

export default function GuestClassPicker({ initialClass = null, onDone, onCancel }) {
  const [selected, setSelected] = useState(initialClass || '');
  const [term, setTerm] = useState(() => readGuestTerm() || 'Term 1');

  return (
    <form
      className="placement placement--in-modal guest-picker"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected) onDone({ classLevel: selected, term });
      }}
    >
      <ClassTermFields classLevel={selected} onClassChange={setSelected} term={term} onTermChange={setTerm} autoFocus />

      <div className="placement__actions">
        {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn-primary placement__submit" disabled={!selected}>
          {initialClass ? <><MdCheckCircle aria-hidden="true" /> Save</> : 'Let’s go! 🚀'}
        </button>
      </div>
    </form>
  );
}
