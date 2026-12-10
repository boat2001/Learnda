// The Bee explains a page in a few short, simple lines a child can read.
// Sits above the full text on policy and guide pages; it never replaces it.
import BeeAvatar from '../bee/BeeAvatar';
import '../bee/BeeAssistant.css';
import './BeeSays.css';

export default function BeeSays({ title = 'The short version', lines }) {
  return (
    <section className="bee-says" aria-label={title}>
      <div className="bee-says__bee" aria-hidden="true"><BeeAvatar size={72} mood="speaking" /></div>
      <div className="bee-says__bubble">
        <h2 className="bee-says__title">{title}</h2>
        <ul className="bee-says__lines">
          {lines.map((line) => (
            <li key={line.text}><span className="bee-says__emoji" aria-hidden="true">{line.emoji}</span>{line.text}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
