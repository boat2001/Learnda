// A "try it yourself" step: a hands-on widget a lesson page asked for, right
// after the page that teaches it. Each widget type maps to one component.
import BalanceScale from '../../../components/interactives/BalanceScale';

const WIDGETS = {
  balance: BalanceScale,
};

export default function PlayPage({ step, result, onResult, onCelebrate }) {
  const Widget = WIDGETS[step.widget];
  if (!Widget) return null;
  return (
    <section className="lp-page lp-play">
      <p className="lp-kicker">Try it yourself</p>
      <h2 className="lp-heading">{step.title}</h2>
      {step.intro && <p className="lp-sub">{step.intro}</p>}
      <Widget puzzles={step.puzzles} result={result} onDone={onResult} onCelebrate={onCelebrate} />
    </section>
  );
}
