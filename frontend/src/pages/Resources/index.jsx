import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FiDownload, FiFileText, FiRefreshCw } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getClassLabel, isFeatureEnabled } from '../../constants/education';
import { saveBlobAsFile, withDownloadLock } from '../../utils/downloadManager';
import usePageTitle from '../../hooks/usePageTitle';
import PageHeader from '../../components/common/PageHeader';
import './ClassResources.css';

const CATEGORIES = {
  'course-outlines': ['Subject syllabuses', 'course_outline,curriculum_policy'],
  'past-exams': ['Past exam papers', 'exam'],
  'past-quizzes': ['Practice papers', 'quiz_internal,quiz_external'],
  'answers-solutions': ['Worked solutions', 'sample_questions'],
};

export default function ResourcesIndex() {
  const { user } = useAuth();
  const { category } = useParams();
  const [state, setState] = useState({ loading: true, files: [], error: '' });
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [downloading, setDownloading] = useState(null);
  const [downloadError, setDownloadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const meta = CATEGORIES[category];
  usePageTitle(meta?.[0] || 'Past questions');
  const enabled = isFeatureEnabled('exams', user?.level_group);

  useEffect(() => {
    if (!enabled) { setState({ loading: false, files: [], error: '' }); return; }
    let cancelled = false;
    setState({ loading: true, files: [], error: '' });
    api.resources.getFiles(meta ? { category: meta[1] } : {})
      .then((response) => { if (!cancelled) setState({ loading: false, files: response.files || response.data?.files || [], error: '' }); })
      .catch((error) => { if (!cancelled) setState({ loading: false, files: [], error: error.message || 'We couldn’t load your papers.' }); });
    return () => { cancelled = true; };
  }, [enabled, user?.id, user?.class_level, category, attempt]);

  const subjects = useMemo(() => [...new Set(state.files.map((file) => file.course).filter(Boolean))].sort(), [state.files]);
  const files = useMemo(() => state.files.filter((file) => (!subject || file.course === subject)
    && `${file.title || ''} ${file.course || ''} ${file.year || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [state.files, subject, search]);
  useEffect(() => { setSubject(''); setSearch(''); }, [category]);

  const download = useCallback(async (file) => {
    if (downloading) return;
    setDownloadError('');
    setDownloading(file.id);
    try {
      await withDownloadLock(async () => {
        const blob = await api.resources.downloadFile(file.id);
        saveBlobAsFile(blob, file.file_name || file.title || 'Learnda resource');
      });
    } catch (error) { setDownloadError(error.message || 'Download failed. Please try again.'); }
    finally { setDownloading(null); }
  }, [downloading]);

  if (!enabled) return <section className="class-resources">
    <PageHeader icon="resources" title="Learn through play" description="Kindergarten learning uses pictures, listening and play, without exams or papers." />
    <Link to="/learn" className="btn btn-primary">Open learning areas</Link>
  </section>;

  return <section className="class-resources">
    <PageHeader icon="resources" title={meta?.[0] || 'Past questions & resources'}
      description={`${getClassLabel(user?.class_level)} papers and earlier-class revision, matched to your subjects.`} />
    <nav className="class-resources__categories" aria-label="Resource types">
      <Link to="/resources" aria-current={!category ? 'page' : undefined}>All resources</Link>
      {Object.entries(CATEGORIES).map(([slug, [title]]) => <Link key={slug} to={`/resources/${slug}`} aria-current={category === slug ? 'page' : undefined}>{title}</Link>)}
    </nav>
    <div className="class-resources__filters">
      <label>Search papers<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title, subject or year" /></label>
      <label>Subject<select value={subject} onChange={(event) => setSubject(event.target.value)}><option value="">All subjects</option>{subjects.map((name) => <option key={name}>{name}</option>)}</select></label>
    </div>
    {downloadError && <p className="class-resources__error" role="alert">{downloadError}</p>}
    {state.loading ? <p role="status">Loading your resources…</p> : state.error ? <div className="class-resources__empty" role="alert"><p>{state.error}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}><FiRefreshCw /> Try again</button></div>
      : !files.length ? <div className="class-resources__empty"><FiFileText aria-hidden="true" /><h2>{state.files.length ? 'No matching papers' : 'No papers for this class yet'}</h2><p>{state.files.length ? 'Try another search or subject.' : 'Published papers will appear here when they are available for your class. You can keep learning and practising.'}</p><Link to="/practice" className="btn btn-secondary">Open Practice</Link></div>
      : <><p className="class-resources__count" role="status">{files.length} {files.length === 1 ? 'resource' : 'resources'}</p><div className="class-resources__grid">{files.map((file) => <article key={file.id} className="class-resource"><FiFileText aria-hidden="true" /><div><h2>{file.title || file.file_name}</h2><p>{[file.course, getClassLabel(file.level), file.year].filter(Boolean).join(' · ')}</p>{file.description && <p>{file.description}</p>}</div><button type="button" className="btn btn-secondary" onClick={() => download(file)} disabled={Boolean(downloading)}><FiDownload />{downloading === file.id ? 'Downloading…' : file.is_premium ? 'Download · supporter plan' : 'Download'}</button></article>)}</div></>}
  </section>;
}
