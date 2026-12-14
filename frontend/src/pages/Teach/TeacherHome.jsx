// A teacher's Home: their classes, and the three places they work from.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MdArrowForward } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { getClassLabel } from '../../constants/education';
import SubjectTile from '../../components/learning/SubjectTile';
import TeacherClassBar, { useTeacherClass } from './TeacherClassBar';
import './Teach.css';

const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const PLACES = [
  { to: '/teach/lessons', emoji: '📖', title: 'Lessons', text: 'Teach from any lesson, with its lesson plan.', tone: 'blue' },
  { to: '/teach/assessment', emoji: '📝', title: 'Assessment', text: 'Exercises with answer keys, and exam papers.', tone: 'orange' },
  { to: '/teach/tlrs', emoji: '📚', title: 'TLRs', text: 'Teaching guides, syllabuses and materials.', tone: 'green' },
];

export default function TeacherHome({ user }) {
  usePageTitle('Home');
  const { classLevel, subjects: taught, schoolName } = useTeacherClass();
  const [subjects, setSubjects] = useState([]);
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0] || '';

  useEffect(() => {
    if (!classLevel) return undefined;
    let cancelled = false;
    api.subjects.getAll({ classLevel })
      .then((res) => { if (!cancelled) setSubjects(res?.data?.subjects || []); })
      .catch(() => { if (!cancelled) setSubjects([]); });
    return () => { cancelled = true; };
  }, [classLevel]);

  const mine = subjects.filter((subject) => taught.includes(subject.slug));
  const shown = mine.length ? mine : subjects.slice(0, 6);

  return (
    <section className="teach-page teach-home">
      <TeacherClassBar
        emoji="🍎"
        title={`${greetingFor()}${firstName ? `, ${firstName}` : ''}!`}
        subtitle={schoolName ? `${schoolName} · ${getClassLabel(classLevel) || ''}` : 'Pick a class to teach.'}
      />

      <div className="teach-places">
        {PLACES.map((place) => (
          <Link key={place.to} to={place.to} className={`teach-place teach-place--${place.tone}`}>
            <span className="teach-place__emoji" aria-hidden="true">{place.emoji}</span>
            <strong>{place.title}</strong>
            <span>{place.text}</span>
            <MdArrowForward className="teach-place__arrow" aria-hidden="true" />
          </Link>
        ))}
      </div>

      {shown.length > 0 && (
        <section className="teach-block" aria-labelledby="teach-subjects">
          <div className="teach-block__head">
            <h2 id="teach-subjects">{mine.length ? 'Your subjects' : 'Subjects'} in {getClassLabel(classLevel)}</h2>
            <Link to="/teach/lessons" className="teach-block__more">All lessons <MdArrowForward aria-hidden="true" /></Link>
          </div>
          <div className="teach-grid">
            {shown.map((subject) => {
              return (
                <SubjectTile
                  key={subject.slug}
                  subject={subject}
                  mode="playful"
                  showProgress={false}
                  badge={taught.includes(subject.slug) ? 'You teach this' : null}
                  to={`/learn/${encodeURIComponent(subject.slug)}?class=${encodeURIComponent(classLevel)}`}
                />
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
