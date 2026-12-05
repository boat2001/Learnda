import { scheduleLabel, lessonSchedule } from '../lessonSchedule';

export default function LessonPlan({ lesson, steps, onClose }) {
  const schedule = lessonSchedule(lesson);
  const objectives = lesson.objectives || lesson.metadata?.objectives || [];
  const activities = steps.filter((s) => s.kind === 'read' || s.kind === 'activity');
  return <section className="lp-page lp-plan" aria-label="Daily lesson plan">
    <button type="button" className="lp-tool" onClick={onClose}>Back to lesson</button>
    <p className="lp-kicker">Teacher & learner guide</p>
    <h2>Daily lesson plan</h2><h3>{lesson.title}</h3>
    <p>{scheduleLabel(lesson)}</p>
    <p>{schedule.verified ? 'Scheme placement verified against the linked source.' : 'Suggested lesson guide. Term and weekly placement need scheme-of-learning review.'}</p>
    {schedule.source && <a href={schedule.source} target="_blank" rel="noreferrer">View scheme source</a>}
    {objectives.length > 0 && <><h3>Learning goals</h3><ul>{objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></>}
    <h3>1. Spark curiosity</h3><p>What do you already know about {lesson.title}? Share a prediction or a question before exploring.</p>
    <h3>2. Explore & practise</h3><ol>{activities.map((s, i) => <li key={s.id || i}><strong>{s.heading || s.activity?.heading}</strong>{s.activity ? <ul>{s.activity.steps.map((t, j) => <li key={j}>{t}</li>)}</ul> : <p>Explore the section, explain an idea in your own words, then try its check or memory challenge.</p>}</li>)}</ol>
    <h3>3. Check understanding</h3><p>Try the lesson questions and explain why each answer works. Revisit any tricky ideas together.</p>
    <h3>4. Exit ticket</h3><p>Share one thing you learned, one example, and one question you still have. Use these to choose what to revisit next time.</p>
  </section>;
}
