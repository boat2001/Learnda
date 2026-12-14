import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { FiDownload, FiExternalLink, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getClassLabel, getLevelGroup, isFeatureEnabled } from '../../constants/education';
import { saveBlobAsFile, withDownloadLock } from '../../utils/downloadManager';
import usePageTitle from '../../hooks/usePageTitle';
import GuestClassGate from '../learn/GuestClassGate';
import ClassTermModal from '../learn/ClassTermModal';
import { readGuestClass, readGuestSchool, writeGuestClass, writeGuestTerm } from '../../utils/guestProgress';
import ClassHeader from '../../components/learning/ClassHeader';
import SubjectTile from '../../components/learning/SubjectTile';
import { MdEditNote, MdFolderOpen } from 'react-icons/md';
import { getCollection } from './collections';
import { CATEGORY_EMOJI, CATEGORY_ICON, cardDetail, classSpan, duplicateKey, isForClass, subjectEmoji, subjectSlug, shortPublisher } from './cardText';
import { getSubjectVisual, subjectColorVars } from '../../constants/subjectVisuals';
import { playUiSound } from '../../utils/uiSounds';
import './ClassResources.css';

const RESOURCE_LABELS = { course_outline: 'Syllabus', curriculum_policy: 'Curriculum', exam: 'Past paper', marking_scheme: 'Marking scheme', worked_solutions: 'Questions & answers', sample_questions: 'Sample questions', learning_material: 'Learning material', teacher_guide: 'Teaching guide', course_notes: 'Study notes', examiner_report: 'Examiner report', exam_guide: 'Exam guide' };
const PAGE_SIZE = 24;

/** BECE and WASSCE pages: that exam's papers for the whole level, not one class. */
const EXAM_SERIES = { BECE: ['BECE'], WASSCE: ['WASSCE', 'SSSCE'] };
const EXAM_CATEGORIES = 'exam,marking_scheme,worked_solutions,examiner_report';
/** Teachers' TLRs: guides, syllabuses and materials to teach from. */
const TLR_CATEGORIES = 'teacher_guide,course_outline,curriculum_policy,learning_material,course_notes';

export default function ResourcesIndex({ mode = 'questions', exam: examPage = null, tlr = false, header: customHeader = null }) {
  const { user, isAuthenticated, checkAuth } = useAuth();
  const { category } = useParams();
  const location = useLocation();
  const collection = getCollection(mode, category);
  const { isFiles, basePath } = collection;
  const examSeries = examPage ? EXAM_SERIES[examPage] || [examPage] : null;
  const categoryFilter = examPage ? EXAM_CATEGORIES : tlr ? TLR_CATEGORIES : collection.filter;
  const pageTitle = examPage ? `${examPage} papers` : tlr ? 'TLRs' : collection.title;
  // Exam pages and TLRs are one fixed collection: no category tabs or switch link.
  const fixed = Boolean(examPage || tlr);
  // A guest browses papers for the class they picked (here, on Learn or Practice).
  const [guestClass, setGuestClass] = useState(() => (isAuthenticated ? null : readGuestClass()));
  const [changingClass, setChangingClass] = useState(false);
  const classLevel = isAuthenticated ? user?.class_level : guestClass;
  const [state, setState] = useState({ loading: true, files: [], error: '' });
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('q') || '');
  const [subject, setSubject] = useState('');
  const [year, setYear] = useState('');
  const [exam, setExam] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [warning, setWarning] = useState('');
  const [downloading, setDownloading] = useState(null);
  const [downloadError, setDownloadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  usePageTitle(pageTitle);
  const levelGroup = isAuthenticated ? user?.level_group : getLevelGroup(guestClass);
  const enabled = isFiles || !classLevel || isFeatureEnabled('exams', levelGroup);

  useEffect(() => {
    if (!enabled || !classLevel) { setState({ loading: false, files: [], error: '' }); return; }
    let cancelled = false;
    setWarning('');
    setState({ loading: true, files: [], error: '' });
    const filters = { category: categoryFilter, ...(guestClass ? { class_level: guestClass } : {}), ...(examPage ? { exam: examPage } : {}) };
    Promise.allSettled([
      levelGroup === 'KINDERGARTEN' ? Promise.resolve({ files: [] }) : api.resources.getFiles(filters),
      api.resources.getCatalog(filters),
    ]).then((results) => {
      if (cancelled) return;
      const loaded = results.filter((result) => result.status === 'fulfilled');
      const combined = loaded.flatMap(({ value }) => value.files || value.data?.files || []);
      const allowedCategories = new Set(categoryFilter.split(','));
      // Only this class's files: the class the learner (or guest) set for Learn and Practice.
      const fits = (file) => (examSeries ? examSeries.includes(file.exam_series) : isForClass(file, classLevel));
      const unique = [...new Map(combined.filter((file) => allowedCategories.has(file.category) && fits(file))
        .map((file) => [file.sha256 || file.external_url || file.file_url || file.id, file])).values()];
      unique.sort((a, b) => Number(b.year || 0) - Number(a.year || 0) || String(a.title).localeCompare(String(b.title)));
      setState({ loading: false, files: unique, error: loaded.length ? '' : 'We couldn’t load your resources. Please try again.' });
      if (loaded.length && loaded.length < results.length) setWarning('Some resources could not be loaded. You can browse the available materials or try again.');
    });
    return () => { cancelled = true; };
  }, [enabled, classLevel, guestClass, user?.id, categoryFilter, examPage, attempt]);

  const subjects = useMemo(() => [...new Set(state.files.map((file) => file.course).filter(Boolean))].sort(), [state.files]);
  const subjectItems = useMemo(() => subjects.map((name) => {
    const file = state.files.find((item) => item.course === name);
    return { name, slug: subjectSlug(file) };
  }), [state.files, subjects]);
  const years = useMemo(() => [...new Set(state.files.map((file) => file.year).filter(Boolean))].sort((a, b) => Number(b) - Number(a)), [state.files]);
  const exams = useMemo(() => [...new Set(state.files.map((file) => file.exam_series).filter(Boolean))].sort(), [state.files]);
  const files = useMemo(() => state.files.filter((file) => (!subject || file.course === subject)
    && (!year || String(file.year) === year)
    && (!exam || file.exam_series === exam)
    && `${file.title || ''} ${file.course || ''} ${file.year || ''} ${file.publisher || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [state.files, subject, search, year, exam]);
  useEffect(() => { setSubject(''); setSearch(new URLSearchParams(location.search).get('q') || ''); setYear(''); setExam(''); }, [category, classLevel, mode, location.search]);
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [category, classLevel, mode, subject, search, year, exam]);
  // The same paper is often listed by several sites, under different titles;
  // show it once (a copy we hold ourselves wins, since it downloads straight away).
  // Then subject by subject, newest first, so a subject's files sit together.
  const shown = useMemo(() => {
    const seen = new Map();
    files.forEach((file) => {
      const key = duplicateKey(file, RESOURCE_LABELS[file.category]);
      const kept = seen.get(key);
      if (!kept || (file.available_locally && !kept.available_locally) || (!kept.exam_series && file.exam_series && !kept.available_locally)) seen.set(key, file);
    });
    return [...seen.values()].sort((a, b) => String(a.course || '~').localeCompare(String(b.course || '~'))
      || Number(b.year || 0) - Number(a.year || 0));
  }, [files]);

  const download = useCallback(async (file) => {
    if (downloading) return;
    setDownloadError('');
    setDownloading(file.id);
    try {
      await withDownloadLock(async () => {
        const blob = file.available_locally
          ? await api.resources.downloadCatalogFile(file.id, guestClass)
          : await api.resources.downloadFile(file.id, guestClass);
        saveBlobAsFile(blob, file.file_name || file.title || 'Learnda resource');
      });
    } catch (error) { setDownloadError(error.message || 'Download failed. Please try again.'); }
    finally { setDownloading(null); }
  }, [downloading, guestClass]);

  const handleGuestPicked = useCallback(({ classLevel: picked, term }) => {
    writeGuestClass(picked);
    writeGuestTerm(term);
    setGuestClass(picked);
    setChangingClass(false);
  }, []);

  if (!isAuthenticated && !guestClass) return (
    <GuestClassGate
      onDone={handleGuestPicked}
      subtitle={isFiles ? 'Find syllabuses, learning materials and guides for your class.' : 'Find past exam papers and marking schemes for your class.'}
      hint={isFiles ? 'Pick your class to see its files and resources.' : 'Pick your class to see its past questions.'}
    />
  );

  // The same class header as Learn and Practice, without the term (papers and
  // files are for the whole class): page and class, a Change button, the school beneath.
  const header = <ClassHeader
    pageName={examPage || (isFiles ? 'Files & Resources' : 'Past Questions')}
    Icon={isFiles ? MdFolderOpen : MdEditNote}
    classLabel={getClassLabel(classLevel)}
    schoolName={isAuthenticated ? user?.school_name || user?.academic_profile?.metadata?.school_name : readGuestSchool()}
    addSchoolTo={isAuthenticated ? '/settings?tab=school' : null}
    onEdit={() => setChangingClass(true)}
  />;
  const classModal = <ClassTermModal isOpen={changingClass} isAuthenticated={isAuthenticated} classLevel={guestClass}
    onPlaced={() => { setChangingClass(false); checkAuth?.(true); }}
    onGuestDone={handleGuestPicked} onClose={() => setChangingClass(false)} />;

  if (!enabled) return <section className="class-resources res">
    {customHeader || header}
    <div className="res-empty"><span aria-hidden="true">🧸</span><h2>Learn through play</h2><p>No papers in Kindergarten, just stories, songs and games.</p></div>
    <div className="res-actions">
      <Link to="/learn" className="btn btn-primary">🎈 Open learning areas</Link>
      <Link to="/files" className="btn btn-secondary">📚 Files & Resources</Link>
    </div>
    {!customHeader && classModal}
  </section>;

  const tabs = [
    [basePath, isFiles ? 'All' : 'Past papers', isFiles ? '✨' : CATEGORY_EMOJI['past-exams'], !category || (!isFiles && category === 'past-exams')],
    ...Object.entries(collection.categories).filter(([slug]) => isFiles || slug !== 'past-exams')
      .map(([slug, [title]]) => [`${basePath}/${slug}`, title, CATEGORY_EMOJI[slug] || '📄', category === slug]),
  ];
  const noun = isFiles ? ['file', 'files'] : ['paper', 'papers'];
  const filtered = search || subject || year || exam;
  const clearFilters = () => { setSearch(''); setSubject(''); setYear(''); setExam(''); };

  const renderCard = (file) => {
    const label = RESOURCE_LABELS[file.category] || 'Resource';
    // Exam papers are known by their sitting (BECE 2024); everything else by its classes.
    const when = file.exam_series || (file.year && ['exam', 'marking_scheme', 'worked_solutions', 'examiner_report'].includes(file.category))
      ? [file.exam_series, file.year].filter(Boolean).join(' ')
      : classSpan(file);
    const detail = cardDetail(file, label);
    const opensOutside = file.external_url && !file.available_locally;
    const slug = subjectSlug(file);
    const { icon: Icon } = getSubjectVisual(slug);
    const name = file.course || file.title || file.file_name;
    const inner = <>
      <span className="res-tile__art" aria-hidden="true"><Icon /></span>
      <span className="res-tile__name">{name}</span>
      <span className="res-tile__kind"><span aria-hidden="true">{CATEGORY_ICON[file.category] || '📄'}</span> {label}</span>
      {(when || detail) && <span className="res-tile__when">{[when, detail].filter(Boolean).join(' · ')}</span>}
      <span className="res-tile__go" aria-hidden="true">{opensOutside ? <FiExternalLink /> : <FiDownload />}</span>
    </>;
    return <article key={file.id} className="res-tile" style={subjectColorVars(slug)}>
      {opensOutside
        ? <a className="res-tile__link" href={file.external_url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.title || name}`}>{inner}</a>
        : <button type="button" className="res-tile__link" onClick={() => download(file)} disabled={Boolean(downloading)} aria-label={`Download ${file.title || name}${file.is_premium ? ' (supporter plan)' : ''}`}>
          {inner}{downloading === file.id && <span className="res-tile__saving">Saving…</span>}
        </button>}
      {file.publisher && <p className="res-tile__via">via {file.source_url ? <a href={file.source_url} target="_blank" rel="noopener noreferrer">{shortPublisher(file.publisher)}</a> : shortPublisher(file.publisher)}</p>}
    </article>;
  };

  return <section className={`class-resources res res--${isFiles ? 'files' : 'questions'}`}>
    {customHeader || header}
    {!customHeader && classModal}

    {!fixed && <nav className="res-tabs" aria-label={isFiles ? 'File types' : 'Question types'}>
      {tabs.map(([to, title, emoji, current]) => <Link key={to} to={to} className="res-tab" aria-current={current ? 'page' : undefined}><span aria-hidden="true">{emoji}</span>{title}</Link>)}
    </nav>}

    {tlr && subjectItems.length > 0 && (
      <div className="res-subjects" role="group" aria-label="Filter teaching resources by subject">
        {subjectItems.map((item) => (
          <SubjectTile
            key={item.name}
            subject={item}
            mode="playful"
            showProgress={false}
            badge={subject === item.name ? 'Selected' : null}
            selected={subject === item.name}
            onSelect={() => { setSubject((current) => current === item.name ? '' : item.name); playUiSound('tab'); }}
          />
        ))}
      </div>
    )}

    <div className="res-find">
      <label className="res-search">
        <FiSearch aria-hidden="true" />
        <span className="visually-hidden">{isFiles ? 'Search files' : 'Search past questions'}</span>
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isFiles ? 'Search files…' : 'Search papers…'} />
      </label>
      {!tlr && <label className="res-pick res-pick--subject"><span className="visually-hidden">Subject</span><select value={subject} onChange={(event) => { setSubject(event.target.value); playUiSound('tab'); }}><option value="">🌈 All subjects</option>{subjects.map((name) => <option key={name} value={name}>{subjectEmoji(name)} {name}</option>)}</select></label>}
      <label className="res-pick"><span className="visually-hidden">Year</span><select value={year} onChange={(event) => setYear(event.target.value)}><option value="">📅 Any year</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      {!isFiles && !examPage && exams.length > 1 && <label className="res-pick"><span className="visually-hidden">Exam</span><select value={exam} onChange={(event) => setExam(event.target.value)}><option value="">🎓 Any exam</option>{exams.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>}
    </div>


    {warning && <div className="res-note" role="status"><span>⚠️ {warning}</span><button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {downloadError && <p className="res-note res-note--error" role="alert">😕 {downloadError}</p>}

    {state.loading ? <div className="res-tiles" role="status" aria-label="Loading">{[0, 1, 2, 3].map((n) => <div key={n} className="res-tile res-tile--skeleton" aria-hidden="true" />)}</div>
      : state.error ? <div className="res-empty" role="alert"><span aria-hidden="true">🙈</span><h2>That didn’t load</h2><p>{state.error}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}><FiRefreshCw /> Try again</button></div>
        : !files.length ? <div className="res-empty"><span aria-hidden="true">{state.files.length ? '🔍' : '🪹'}</span>
          <h2>{state.files.length ? `No ${noun[1]} match that` : `No ${noun[1]} here yet`}</h2>
          <p>{state.files.length ? 'Try another word, subject or year.' : `We’re still adding ${noun[1]} for ${getClassLabel(classLevel)}. Check back soon!`}</p>
          {state.files.length ? <button type="button" className="btn btn-secondary" onClick={clearFilters}><FiX /> Clear filters</button>
            : <Link to={isFiles ? '/learn' : '/practice'} className="btn btn-primary">{isFiles ? '📖 Open Learn' : '✏️ Practise instead'}</Link>}
        </div>
          : <>
            <p className="res-count" role="status">
              <strong>{shown.length}</strong> {shown.length === 1 ? noun[0] : noun[1]} {filtered ? 'found' : 'to explore'} {shown.length > 9 && '🎉'}
              {filtered && <button type="button" className="res-count__clear" onClick={clearFilters}><FiX aria-hidden="true" /> Clear</button>}
            </p>
            <div className="res-tiles">{shown.slice(0, visibleCount).map(renderCard)}</div>
            {visibleCount < shown.length && <button type="button" className="btn btn-secondary res-more" onClick={() => setVisibleCount((value) => value + PAGE_SIZE)}>👇 Show {Math.min(PAGE_SIZE, shown.length - visibleCount)} more</button>}
          </>}

    {!fixed && <Link className="res-switch" to={isFiles ? '/past-questions' : '/files'}>
      <span aria-hidden="true">{isFiles ? '📝' : '📚'}</span>
      <span>{isFiles ? <>Want exam papers? <strong>Past Questions</strong></> : <>Syllabuses and notes? <strong>Files & Resources</strong></>}</span>
      <span aria-hidden="true">→</span>
    </Link>}
  </section>;
}
