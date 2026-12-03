import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MdArrowBack, MdLock, MdPlayArrow, MdRefresh } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel } from '../../constants/education';
import { buildPracticeQuestions, buildPracticeSessionPath } from '../../utils/practiceSession';
import { canGuestOpenPaper, openAuth, readGuestClass } from '../../utils/guestProgress';
import { openContributionWall } from '../../utils/contributionAppeal';
import PageHeader from '../../components/common/PageHeader';
import './Practice.css';

/** Questions in a set. Paper listings carry only a count (contributionAccessService). */
const questionCount = (item) => (
  Number.isFinite(Number(item?.question_count)) && item.question_count !== null
    ? Number(item.question_count)
    : buildPracticeQuestions(item).length
);

/**
 * Who can open a past paper right now:
 *  - 'open'     go straight in
 *  - 'account'  a guest past the free paper; a free account unlocks more
 *  - 'plan'     a Free Learner past the weekly allowance; contribution wall
 */
const paperAccess = (item, { isAuthenticated, allowance }) => {
  if (!isAuthenticated) return canGuestOpenPaper(item.id) ? 'open' : 'account';
  if (!allowance) return 'open'; // contributors are not metered
  if (allowance.unlocked_ids?.includes(String(item.id))) return 'open';
  return allowance.remaining > 0 ? 'open' : 'plan';
};

function PaperAllowanceNote({ isAuthenticated, allowance }) {
  if (!isAuthenticated) {
    return (
      <p className="practice-allowance">
        Your first past paper is free, no account needed. A free account gives you 3 papers every week and saves your scores.
        {' '}<button type="button" className="practice-allowance__link" onClick={() => openAuth('register')}>Create a free account</button>
      </p>
    );
  }
  if (!allowance) return null;
  return (
    <p className={`practice-allowance ${allowance.remaining === 0 ? 'is-used' : ''}`}>
      <strong>{allowance.remaining} of {allowance.limit}</strong> free past papers left this week. Papers you have opened stay open.
      {' '}<button
        type="button"
        className="practice-allowance__link"
        onClick={() => openContributionWall({ reason: 'appeal', source: 'paper_allowance_note' })}
      >Unlimited papers with Helper or Hero</button>
    </p>
  );
}

export default function PracticeDetail() {
  const { courseSlug } = useParams();
  const [params] = useSearchParams();
  const { isAuthenticated } = useAuth();
  // A guest practises the class they are exploring; a learner defaults to their own.
  const revisionClass = params.get('class') || (isAuthenticated ? null : readGuestClass());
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
  }, [courseSlug, revisionClass, attempt, isAuthenticated]);

  const data = state.data;
  const allowance = data?.paper_allowance || null;
  const items = data?.[tab] || [];
  const lessonsPath = `/learn/${encodeURIComponent(courseSlug)}${revisionClass ? `?class=${encodeURIComponent(revisionClass)}` : ''}`;

  const renderStart = (item, count) => {
    if (!count) return <Link to={lessonsPath} className="btn btn-secondary">Review lessons</Link>;
    const access = tab === 'papers' ? paperAccess(item, { isAuthenticated, allowance }) : 'open';
    if (access === 'account') {
      return <button type="button" className="btn btn-secondary" onClick={() => openAuth('register')}><MdLock /> Free account to open</button>;
    }
    if (access === 'plan') {
      return (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => openContributionWall({ reason: 'paper_limit', allowance, source: 'practice_detail' })}
        >
          <MdLock /> Unlock paper
        </button>
      );
    }
    return <Link to={buildPracticeSessionPath(item.id)} className="btn btn-primary"><MdPlayArrow /> Start practice</Link>;
  };

  return <section className="practice-detail">
    <Link to="/practice" className="practice-detail__back"><MdArrowBack aria-hidden="true" /> All subjects</Link>
    <PageHeader icon="resources" title={data?.subject?.name ? `${data.subject.name} practice` : 'Subject practice'}
      description={data ? `${getClassLabel(data.class_level)} · Work at your own pace and learn from each answer.` : 'Practice matched to your school class.'} />
    {state.loading ? <p role="status">Loading practice…</p> : state.error ? <div className="practice-empty" role="alert"><h2>Practice could not load</h2><p>{state.error}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}><MdRefresh /> Try again</button></div> : <>
      <div className="practice-detail__tabs" role="tablist" aria-label="Practice type">
        {[['quizzes', 'Topic quizzes'], ['papers', 'Practice papers']].map(([key, title]) => <button key={key} type="button" role="tab" id={`practice-tab-${key}`} aria-controls="practice-results" aria-selected={tab === key} onClick={() => setTab(key)}>{title} <span>{data?.[key]?.length || 0}</span></button>)}
      </div>
      {tab === 'papers' && (data?.papers?.length || 0) > 0 && (
        <PaperAllowanceNote isAuthenticated={isAuthenticated} allowance={allowance} />
      )}
      <div id="practice-results" role="tabpanel" aria-labelledby={`practice-tab-${tab}`} className="practice-detail__sets">
        {!items.length ? <div className="practice-empty"><h2>{tab === 'quizzes' ? 'No quizzes published yet' : 'No papers published yet'}</h2><p>New practice for this class will appear here. You can work through the subject’s lessons in the meantime.</p><Link className="btn btn-primary" to={lessonsPath}>Open lessons</Link></div>
          : items.map((item) => {
            const count = questionCount(item);
            return <article key={item.id} className="practice-set"><div><h2>{item.title || 'Practice set'}</h2>{item.description && <p>{item.description}</p>}<span>{count ? `${count} ${count === 1 ? 'question' : 'questions'}` : 'Questions are being prepared'}</span></div>
              {renderStart(item, count)}
            </article>;
          })}
      </div>
      <p className="practice-detail__note">Need a refresher? <Link to={lessonsPath}>Review the lessons</Link> before you practise.</p>
    </>}
  </section>;
}

