// "Change class or term", opened from the class header on Learn and Practice.
// A modal over the page, so the learner keeps their place. It asks only for
// the class and term; the school chosen at first setup is kept as it is.
import FormModal from '../../components/common/FormModal';
import ClassPlacementPrompt from './ClassPlacementPrompt';
import GuestClassPicker from './GuestClassPicker';

export default function ClassTermModal({ isOpen, isAuthenticated, classLevel, onPlaced, onGuestDone, onClose }) {
  return (
    <FormModal isOpen={isOpen} onClose={onClose} title="🎒 Change class or term" subtitle="Pick where you are in school right now." modalClassName="ct-modal">
      {isAuthenticated
        ? <ClassPlacementPrompt mode="edit" inModal onPlaced={onPlaced} onCancel={onClose} />
        : <GuestClassPicker initialClass={classLevel} onDone={onGuestDone} onCancel={onClose} />}
    </FormModal>
  );
}
