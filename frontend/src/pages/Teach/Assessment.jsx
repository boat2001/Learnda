// Teacher Assessment: for the class being taught, pick a subject, then
//   Exercise    the topic quizzes learners take, each with an answer key
//   Assignment, CAT, Project   on the way
//   Exams       the practice papers
// Preview opens the quiz exactly as a learner sees it.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MdRefresh } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import MathText from '../../components/common/MathText';
import { getClassLabel } from '../../constants/education';
import { getSubjectVisual } from '../../constants/subjectVisuals';
import { buildPracticeQuestions, buildPracticeSessionPath } from '../../utils/practiceSession';
import { lessonSchedule } from '../learn/lessonSchedule';
import { practiceTitle } from '../practice/practiceTitle';
import { playUiSound } from '../../utils/uiSounds';
import TeacherClassBar, { useTeacherClass } from './TeacherClassBar';
import './Teach.css';

const TABS = [
  ['exercise', '✏️ Exercise'],
  ['assignment', '📒 Assignment'],
  ['cat', '🗒️ CAT'],
  ['project', '🛠️ Project'],
  ['exams', '🎓 Exams'],
];
const SOON = {
  assignment: ['Assignments are on the way', 'Set homework for your class and see who has done it.'],
  cat: ['CATs are on the way', 'Continuous assessment tests for each term, ready to print or set online.'],
  project: ['Projects are on the way', 'Project briefs with marking guides for each strand.'],
};
const TERMS = ['Term 1', 'Term 2', 'Term 3'];

function AnswerKey({ item }) {
  const questions = useMemo(() => buildPracticeQuestions(item), [item]);
  if (!questions.length) return <p className="teach-muted">No questions in this set yet.</p>;
  return (
    <ol className="teach-key">
      {questions.map((question, index) => {
        const ex = question.exercise || {};
        return (
          <li key={question.id || index}>
            <p className="teach-key__q"><MathText text={String(ex.prompt || '')} /></p>
            {Array.isArray(ex.options) && ex.options.length > 0 && (
              <ul className="teach-key__options">
                {ex.options.map((option, i) => {
                  const text = typeof option === 'string' ? option : option?.text || option?.label || '';
                  const right = String(text).trim() === String(ex.correctAnswer || '').trim();
                  return <li key={i} className={right ? 'is-right' : ''}>{right ? '✓ ' : ''}<MathText text={String(text)} /></li>;
                })}
              </ul>
            )}
            <p className="teach-key__a"><strong>Answer:</strong> <MathText text={String(ex.correctAnswer || '—')} /></p>
            {ex.explanation ? <p className="teach-key__why">{ex.explanation}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

function SetCard({ item, kind }) {
  const [open, setOpen] = useState(false);
  const count = Number(item.question_count) || buildPracticeQuestions(item).length;
  const term = lessonSchedule(item).term;
  return (
    <li className="teach-set">
      <div className="teach-set__row">
        <div className="teach-set__text">
          <strong>{practiceTitle(item.title)}</strong>
          <span>{count} {count === 1 ? 'question' : 'questions'}{kind === 'exercise' && term ? ` · ${term}` : ''}</span>
        </div>
        <div className="teach-set__actions">
          <Link className="btn btn-secondary btn-sm" to={buildPracticeSessionPath(item.id)}>Preview</Link>
          {kind === 'exercise' && (
            <button type="button" className="btn btn-primary btn-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? 'Hide answers' : 'Answer key'}
            </button>
          )}
        </div>
      </div>
      {open && <AnswerKey item={item} />}
    </li>
  );
}

export default function TeacherAssessment() {
  usePageTitle('Assessment');
  const { classLevel, subjects: taught } = useTeacherClass();
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState('');
  const [tab, setTab] = useState('exercise');
  const [term, setTerm] = useState('all');
  const [state, setState] = useState({ loading: false, error: '', data: null });
  const [attempt, setAttempt] = useState(0);

  // The class's subjects; start on one this teacher teaches.
  const taughtKey = taught.join(',');
  useEffect(() => {
    const taughtList = taughtKey ? taughtKey.split(',') : [];
    if (!classLevel) return undefined;
    let cancelled = false;
    api.subjects.getAll({ classLevel }).then((res) => {
      if (cancelled) return;
      const list = res?.data?.subjects || [];
      setSubjects(list);
      setSubject((current) => (list.some((s) => s.slug === current) ? current
        : (list.find((s) => taughtList.includes(s.slug)) || list[0])?.slug || ''));
    }).catch(() => { if (!cancelled) setSubjects([]); });
    return () => { cancelled = true; };
  }, [classLevel, taughtKey]);

  useEffect(() => {
    if (!subject || !classLevel) return undefined;
    let cancelled = false;
    setState({ loading: true, error: '', data: null });
    api.subjects.getPractice(subject, classLevel)
      .then((res) => { if (!cancelled) setState({ loading: false, error: '', data: res?.data || null }); })
      .catch((err) => { if (!cancelled) setState({ loading: false, error: err?.message || 'We could not load the assessments.', data: null }); });
    return () => { cancelled = true; };
  }, [subject, classLevel, attempt]);

  const quizzes = (state.data?.quizzes || []).filter((q) => term === 'all' || lessonSchedule(q).term === term);
  const papers = state.data?.papers || [];
  const list = tab === 'exercise' ? quizzes : tab === 'exams' ? papers : [];

  return (
    <section className="teach-page">
      <TeacherClassBar emoji="📝" title="Assessment" subtitle={`Exercises, tests and exams for ${getClassLabel(classLevel) || 'your class'}.`} />

      {subjects.length > 0 && (
        <div className="teach-subjects" role="group" aria-label="Subject">
          {subjects.map((item) => {
            const { icon: Icon } = getSubjectVisual(item.slug);
            return (
              <button key={item.slug} type="button" className={`teach-subject${subject === item.slug ? ' is-on' : ''}`} aria-pressed={subject === item.slug}
                onClick={() => { setSubject(item.slug); playUiSound('tab'); }}>
                <Icon aria-hidden="true" /> {item.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="teach-tabs" role="tablist" aria-label="Assessment type">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`teach-tab${tab === key ? ' is-on' : ''}`} onClick={() => setTab(key)}>
            {label}{SOON[key] ? <small>Soon</small> : null}
          </button>
        ))}
      </div>

      {SOON[tab] ? (
        <div className="teach-note teach-note--soon">
          <span aria-hidden="true">{TABS.find(([key]) => key === tab)[1].split(' ')[0]}</span>
          <h2>{SOON[tab][0]}</h2>
          <p>{SOON[tab][1]} Until then, the exercises are ready to use.</p>
          <button type="button" className="btn btn-primary" onClick={() => setTab('exercise')}>✏️ Go to Exercise</button>
        </div>
      ) : state.loading ? (
        <ul className="teach-sets" aria-busy="true">{[1, 2, 3].map((i) => <li key={i} className="teach-skeleton teach-skeleton--row" />)}</ul>
      ) : state.error ? (
        <div className="teach-note" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((v) => v + 1)}><MdRefresh aria-hidden="true" /> Try again</button>
        </div>
      ) : (
        <>
          {tab === 'exercise' && (
            <div className="teach-terms" role="group" aria-label="Term">
              {['all', ...TERMS].map((value) => (
                <button key={value} type="button" aria-pressed={term === value} className={`teach-term${term === value ? ' is-on' : ''}`} onClick={() => setTerm(value)}>
                  {value === 'all' ? 'All terms' : value}
                </button>
              ))}
            </div>
          )}
          {list.length ? (
            <ul className="teach-sets">{list.map((item) => <SetCard key={item.id} item={item} kind={tab} />)}</ul>
          ) : (
            <div className="teach-note"><p>{tab === 'exams' ? 'No exam papers for this subject and class yet.' : 'No exercises for this subject and term yet.'}</p></div>
          )}
        </>
      )}
    </section>
  );
}
