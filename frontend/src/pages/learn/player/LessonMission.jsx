import { useState } from 'react';

const missions = [
  { name: 'Be the teacher', prompt: 'Explain this idea to a friend or an imaginary class. Can you make it clear in three sentences?' },
  { name: 'Sketch detective', prompt: 'Draw a picture, diagram, or worked example that helps explain this section. Add labels to show your thinking.' },
  { name: 'Real-world explorer', prompt: 'Where could you use this idea at home, at school, or in your community? Describe one example and explain the connection.' },
];

export default function LessonMission({ heading }) {
  const [choice, setChoice] = useState(null);
  const [done, setDone] = useState(false);
  return <aside className="lp-recall" aria-label="Choose a learning challenge">
    <h3>Choose your mini mission</h3><p>Put “{heading}” into action. Pick your favourite way to try it.</p>
    <div className="lp-mission-choices">{missions.map((m, i) => <button className="lp-tool" type="button" key={m.name} aria-pressed={choice === i} onClick={() => { setChoice(i); setDone(false); }}>{m.name}</button>)}</div>
    {choice !== null && <><p>{missions[choice].prompt}</p><button className="lp-tool" type="button" aria-pressed={done} onClick={() => setDone(!done)}>{done ? 'Mission complete! Try another?' : 'I tried my mission'}</button><p role="status">{done ? 'Nice work putting the idea into your own words. Compare it with the reading and see what you can add.' : 'Try it aloud, on paper, or with a partner. Take the time you need.'}</p></>}
  </aside>;
}
