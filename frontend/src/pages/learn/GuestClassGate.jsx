// First visit as a guest to Learn, Practice or Arena: "Which class are you in?"
// pops up as a modal with the class field already focused. Closing it leaves
// a small card behind with a button to open it again. A page can change the
// line under the title (Past Questions talks about papers, not lessons).
import { useState } from 'react';
import FormModal from '../../components/common/FormModal';
import GuestClassPicker from './GuestClassPicker';
import './ClassPlacementPrompt.css';

export default function GuestClassGate({
  onDone,
  subtitle = "We'll show the lessons for your class and term.",
  hint = 'Pick your class and term to see your subjects.',
}) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <section className="guest-gate" aria-hidden={open || undefined}>
        <span className="guest-gate__emoji" aria-hidden="true">🎒</span>
        <h1>Which class are you in?</h1>
        <p>{hint}</p>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>Choose my class</button>
      </section>
      <FormModal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="🎒 Which class are you in?"
        subtitle={subtitle}
        modalClassName="ct-modal"
      >
        <GuestClassPicker onDone={onDone} />
      </FormModal>
    </>
  );
}
