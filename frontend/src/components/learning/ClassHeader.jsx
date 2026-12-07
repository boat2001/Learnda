// The class header shared by Learn, Practice and Arena.
//
// The page's icon on the left; beside it the page name, class and term with an edit
// button, and the learner's school beneath. On the right, at most one thing:
// class progress, or a way back to the learner's own class. Logging in is
// left to the global header.
import { MdEdit, MdHome } from 'react-icons/md';
import './ClassHeader.css';

export default function ClassHeader({ Icon, pageName = '', classLabel, term, schoolName, onEdit, progress = null, backTo = null }) {
  let action = null;
  if (backTo) {
    action = (
      <button type="button" className="class-head__back" onClick={backTo.onClick}>
        <MdHome aria-hidden="true" /> Back to {backTo.label}
      </button>
    );
  } else if (progress !== null) {
    action = (
      <div className="class-head__progress" title="Your progress across this class">
        <span className="class-head__track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Class progress">
          <span style={{ width: `${progress}%` }} />
        </span>
        <span>{progress}%</span>
      </div>
    );
  }

  return (
    <header className="class-head">
      <span className="class-head__logo" aria-hidden="true"><Icon /></span>
      <div className="class-head__info">
        <div className="class-head__class-row">
          <h1 className="class-head__class">
            {pageName && <><span className="class-head__page">{pageName}</span><span className="class-head__separator" aria-hidden="true">·</span>{' '}</>}
            {classLabel}
            {term && <span className="class-head__term"><span className="class-head__separator" aria-hidden="true">·</span>{' '}{term}</span>}
          </h1>
          <button type="button" className="class-head__edit" onClick={onEdit} title="Change class or term" aria-label="Change class or term">
            <MdEdit aria-hidden="true" />
            <span>Change</span>
          </button>
        </div>
        {schoolName && <p className="class-head__school">{schoolName}</p>}
      </div>
      {action}
    </header>
  );
}
