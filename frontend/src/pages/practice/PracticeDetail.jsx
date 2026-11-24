import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MdArrowBack, MdPlayArrow, MdRefresh } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { getClassLabel } from '../../constants/education';
import { buildPracticeQuestions, buildPracticeSessionPath } from '../../utils/practiceSession';
import PageHeader from '../../components/common/PageHeader';
import './Practice.css';

export default function PracticeDetail() {
  const { courseSlug } = useParams();
  const [params] = useSearchParams();
  const revisionClass = params.get('class') || null;
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('quizzes');
  usePageTitle(state.data?.subject?.name ? `${state.data.subject.name} practice` : 'Practice');

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, data: null, error: '' });
    api.subjects.getPractice(courseSlug, revisionClass)
      .then((response) => {
        if (!response.data?.subject) throw new Error('This subject is not available for your class.');
        if (!cancelled) setState({ loading: false, data: response.data, error: '' });
      })
      .catch((error) => { if (!cancelled) setState({ loading: false, data: null, error: error.message || 'We couldn’t load your practice.' }); });
    return () => { cancelled = true; };
  }, [courseSlug, revisionClass, attempt]);

  const data = state.data;
  const items = data?.[tab] || [];
  const lessonsPath = `/learn/${encodeURIComponent(courseSlug)}${revisionClass ? `?class=${encodeURIComponent(revisionClass)}` : ''}`;
  return <section className="practice-detail">
    <Link to="/practice" className="practice-detail__back"><MdArrowBack aria-hidden="true" /> All subjects</Link>
    <PageHeader icon="resources" title={data?.subject?.name ? `${data.subject.name} practice` : 'Subject practice'}
      description={data ? `${getClassLabel(data.class_level)} · Work at your own pace and learn from each answer.` : 'Practice matched to your school class.'} />
    {state.loading ? <p role="status">Loading practice…</p> : state.error ? <div className="practice-empty" role="alert"><h2>Practice could not load</h2><p>{state.error}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}><MdRefresh /> Try again</button></div> : <>
      <div className="practice-detail__tabs" role="tablist" aria-label="Practice type">
        {[['quizzes', 'Topic quizzes'], ['papers', 'Practice papers']].map(([key, title]) => <button key={key} type="button" role="tab" id={`practice-tab-${key}`} aria-controls="practice-results" aria-selected={tab === key} onClick={() => setTab(key)}>{title} <span>{data?.[key]?.length || 0}</span></button>)}
      </div>
      <div id="practice-results" role="tabpanel" aria-labelledby={`practice-tab-${tab}`} className="practice-detail__sets">
        {!items.length ? <div className="practice-empty"><h2>{tab === 'quizzes' ? 'No quizzes published yet' : 'No papers published yet'}</h2><p>New practice for this class will appear here. You can work through the subject’s lessons in the meantime.</p><Link className="btn btn-primary" to={lessonsPath}>Open lessons</Link></div>
          : items.map((item) => {
            const count = buildPracticeQuestions(item).length;
            return <article key={item.id} className="practice-set"><div><h2>{item.title || 'Practice set'}</h2>{item.description && <p>{item.description}</p>}<span>{count ? `${count} ${count === 1 ? 'question' : 'questions'}` : 'Questions are being prepared'}</span></div>
              {count ? <Link to={buildPracticeSessionPath(item.id)} className="btn btn-primary"><MdPlayArrow /> Start practice</Link> : <Link to={lessonsPath} className="btn btn-secondary">Review lessons</Link>}
            </article>;
          })}
      </div>
      <p className="practice-detail__note">Need a refresher? <Link to={lessonsPath}>Review the lessons</Link> before you practise.</p>
    </>}
  </section>;
}
