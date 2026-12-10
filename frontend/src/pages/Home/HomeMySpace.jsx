// My Space, as a section of the learner's Home: their school bag.
//
// It used to be its own page (/my-space, which now lands here). It shows the
// folders a learner made and what they saved, and lets them start a folder.
// Data comes from PLSContext, which is class-scoped by the API (§5).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MdArrowForward } from 'react-icons/md';
import { usePLS } from '../../hooks/usePLS';
import { playUiSound } from '../../utils/uiSounds';
import './HomeMySpace.css';

const SHOW_FIRST = 4;
const FOLDER_TONES = ['amber', 'blue', 'green', 'orange', 'navy'];

const itemEmoji = (item) => {
  if (item.item_type === 'file') return '📄';
  if (item.content_type === 'video') return '🎬';
  if (item.content_type === 'quiz') return '❓';
  return '📘';
};

function itemLink(item) {
  if (item.item_type === 'file') return item.file_url ? { href: item.file_url } : null;
  if (item.content_id) return { to: `/learn/lesson/${item.content_id}` };
  return null;
}

function SavedItem({ item }) {
  const link = itemLink(item);
  const inner = (
    <>
      <span className="hms-item__emoji" aria-hidden="true">{itemEmoji(item)}</span>
      <span className="hms-item__title">{item.title || item.file_name || 'Untitled'}</span>
      {link ? <MdArrowForward className="hms-item__arrow" aria-hidden="true" /> : null}
    </>
  );
  if (link?.to) return <li><Link to={link.to} className="hms-item">{inner}</Link></li>;
  if (link?.href) return <li><a href={link.href} target="_blank" rel="noreferrer" className="hms-item">{inner}</a></li>;
  return <li><span className="hms-item">{inner}</span></li>;
}

export default function HomeMySpace() {
  const { courses, files, folders, loading, createFolder } = usePLS();
  const { hash } = useLocation();
  const sectionRef = useRef(null);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const saved = [...(courses || []), ...(files || [])];
  const shown = showAll ? saved : saved.slice(0, SHOW_FIRST);
  const folderList = folders || [];

  // Old /my-space links arrive as /#my-space: bring the bag into view.
  useEffect(() => {
    if (hash !== '#my-space' || !sectionRef.current) return;
    const id = setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    return () => clearTimeout(id);
  }, [hash]);

  const submitFolder = async (event) => {
    event.preventDefault();
    const name = folderName.trim();
    if (!name) return;
    setSaving(true);
    setError('');
    try {
      const res = await createFolder(name);
      if (!res?.success) throw new Error(res?.error || 'Could not make that folder.');
      playUiSound('success');
      setFolderName('');
      setAdding(false);
    } catch (err) {
      setError(err?.message || 'Could not make that folder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="home-block hms" id="my-space" ref={sectionRef} aria-labelledby="home-my-space">
      <div className="home-block__head">
        <h2 id="home-my-space">My Space <span aria-hidden="true">🎒</span></h2>
        {!loading && saved.length ? <span className="hms-count">{saved.length} saved</span> : null}
      </div>

      <div className="hms-bag">
        {/* Folders */}
        <div className="hms-folders" aria-label="My folders">
          {loading ? (
            [1, 2, 3].map((i) => <span key={i} className="hms-folder hms-folder--loading" aria-hidden="true" />)
          ) : (
            folderList.map((folder, i) => (
              <span key={folder.id} className={`hms-folder hms-folder--${FOLDER_TONES[i % FOLDER_TONES.length]}`}>
                <span aria-hidden="true">📁</span>
                <span className="hms-folder__name">{folder.name}</span>
                <span className="hms-folder__count">{folder.item_count ?? 0}</span>
              </span>
            ))
          )}
          {!loading && !adding ? (
            <button type="button" className="hms-folder hms-folder--new" onClick={() => { setAdding(true); setError(''); }}>
              <span aria-hidden="true">＋</span> New folder
            </button>
          ) : null}
          {adding ? (
            <form className="hms-newfolder" onSubmit={submitFolder}>
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="Folder name, e.g. Maths"
                maxLength={40}
                aria-label="New folder name"
                autoFocus
              />
              <button type="submit" className="hms-newfolder__ok" disabled={saving || !folderName.trim()}>
                {saving ? '…' : 'Make'}
              </button>
              <button type="button" className="hms-newfolder__cancel" onClick={() => { setAdding(false); setFolderName(''); setError(''); }} aria-label="Cancel">
                ✕
              </button>
            </form>
          ) : null}
        </div>
        {error ? <p className="hms-error" role="alert">{error}</p> : null}

        {/* Saved things */}
        {loading ? (
          <ul className="hms-items" aria-busy="true">
            {[1, 2, 3].map((i) => <li key={i}><span className="hms-item hms-item--loading" /></li>)}
          </ul>
        ) : saved.length ? (
          <>
            <ul className="hms-items">
              {shown.map((item) => <SavedItem key={item.id} item={item} />)}
            </ul>
            {saved.length > SHOW_FIRST ? (
              <button type="button" className="hms-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show less' : `Show all ${saved.length}`}
              </button>
            ) : null}
          </>
        ) : (
          <div className="hms-empty">
            <span className="hms-empty__bag" aria-hidden="true">🎒</span>
            <div>
              <strong>Your bag is empty, for now!</strong>
              <p>Lessons and files you keep will live here, ready whenever you need them.</p>
            </div>
            <Link to="/learn" className="hms-empty__go">Find a lesson <MdArrowForward aria-hidden="true" /></Link>
          </div>
        )}
      </div>
    </section>
  );
}
