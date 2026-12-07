// A quiet end-of-page mark for the app's working pages (Learn, Practice,
// Arena, account pages), which leave out the full site footer. It tells the
// learner they have reached the bottom without adding links or clutter.
import './PageEnd.css';

export default function PageEnd() {
  return (
    <footer className="page-end">
      <span className="page-end__kente" aria-hidden="true" />
      <p>Learnda · Have fun learning · © {new Date().getFullYear()}</p>
    </footer>
  );
}
