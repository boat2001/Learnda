// Learnda's roadmap, told as an adventure map a child can follow.
//
// Five stops along a winding path. The Bee hovers over the stop we are on now;
// finished stops get a tick and future ones say "Coming soon". Each stop has a
// kid-sized name and one line, then the things built there. Those items (and
// the version, label and years) can be edited by admins and come from the
// server when it answers; the copy here is the fallback.
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiFileText, FiList, FiClipboard, FiUsers, FiBookOpen, FiZap, FiAward,
  FiCpu, FiBriefcase, FiUserPlus, FiGlobe, FiNavigation, FiCompass, FiTrendingUp,
  FiLink, FiShare2, FiCheck, FiLock, FiHeadphones, FiWifiOff, FiHome, FiMessageCircle, FiSmartphone,
} from 'react-icons/fi';
import api from '../services/api';
import PageHeader from '../components/common/PageHeader';
import RelatedPageLink from '../components/common/RelatedPageLink';
import BeeAvatar from '../components/bee/BeeAvatar';
import '../components/bee/BeeAssistant.css';
import './SharedPages.css';
import './Roadmap.css';

// status: done | now | soon. Change `now` here when Learnda reaches the next stop.
const STOPS = [
  {
    id: 'v1',
    status: 'done',
    title: 'Build the school',
    line: 'We set up every class from KG to SHS, with all the subjects you learn.',
    label: 'Foundation', version: 'v1.0', years: '2026',
    tone: 'blue',
    items: [
      { icon: FiHome, text: 'Every class from KG 1 to SHS 3' },
      { icon: FiClipboard, text: 'All your school subjects' },
      { icon: FiFileText, text: 'Lessons for your class and term' },
      { icon: FiCompass, text: 'Move up a class each year' },
    ],
  },
  {
    id: 'v2',
    status: 'done',
    title: 'Fill the classrooms',
    line: 'Lessons, practice and games for every class, so learning is fun.',
    label: 'Learning', version: 'v2.0', years: '2026 – 2027',
    tone: 'green',
    items: [
      { icon: FiHeadphones, text: 'Lessons you can listen to' },
      { icon: FiCpu, text: 'Fun explainers' },
      { icon: FiAward, text: 'Practice and the Arena' },
      { icon: FiList, text: 'Get ready for the BECE' },
      { icon: FiWifiOff, text: 'Works offline by itself' },
    ],
  },
  {
    id: 'v3',
    status: 'now',
    title: 'Make it yours',
    line: 'Your own space, your progress, and a way for parents to cheer you on.',
    label: 'Platform', version: 'v3.0', years: '2027 – 2028',
    tone: 'amber',
    items: [
      { icon: FiCompass, text: 'SHS programmes and electives' },
      { icon: FiClipboard, text: 'Get ready for the WASSCE' },
      { icon: FiBookOpen, text: 'My Space, just for you' },
      { icon: FiUserPlus, text: 'Parents can follow along' },
      { icon: FiTrendingUp, text: 'See how much you have grown' },
    ],
  },
  {
    id: 'v4',
    status: 'soon',
    title: 'Bring everyone in',
    line: 'Schools and teachers join us, with lessons in Ghanaian languages too.',
    label: 'Ecosystem', version: 'v4.0', years: '2028 – 2029',
    tone: 'orange',
    items: [
      { icon: FiBriefcase, text: 'Your school joins Learnda' },
      { icon: FiUserPlus, text: 'Teachers make lessons' },
      { icon: FiGlobe, text: 'Lessons in Ghanaian languages' },
      { icon: FiUsers, text: 'Live classes' },
      { icon: FiMessageCircle, text: 'Learnda Bee helps you study' },
      { icon: FiSmartphone, text: 'Learn without data, with phone networks' },
    ],
  },
  {
    id: 'v5',
    status: 'soon',
    title: 'Fly across Africa',
    line: 'Learnda flies beyond Ghana, so children everywhere can learn with us.',
    label: 'Expansion', version: 'v5.0', years: '2029 – 2032',
    tone: 'navy',
    items: [
      { icon: FiGlobe, text: 'Beyond Ghana' },
      { icon: FiNavigation, text: 'English-speaking Africa' },
      { icon: FiCompass, text: 'French-speaking Africa' },
      { icon: FiLink, text: 'New school friends' },
      { icon: FiTrendingUp, text: 'All across Africa' },
    ],
  },
];

const FALLBACK_ICONS = [FiZap, FiBookOpen, FiAward, FiCompass, FiTrendingUp];

const SITE_URL = import.meta.env.VITE_SITE_URL || 'https://learnda.app';
const ROADMAP_SVG = '/learnda-roadmap.svg';
const FILENAME = 'learnda-platform-roadmap.png';
const SHARE_TEXT = "Learnda's adventure map: from every class in Ghana to children all across Africa.";

function triggerDownload(url, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function svgToPngBlob(svgUrl, scale = 2) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = svgUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth * scale;
  canvas.height = img.naturalHeight * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  return new Promise((res) => canvas.toBlob(res, 'image/png'));
}

const STATUS_TEXT = { done: 'We did it!', now: 'We are here', soon: 'Coming soon' };

export default function Roadmap() {
  const navigate = useNavigate();
  const [sharing, setSharing] = useState(false);
  const [apiPhases, setApiPhases] = useState(null);

  useEffect(() => {
    api.admin.getRoadmapPublic()
      .then((data) => { if (data?.phases) setApiPhases(data.phases); })
      .catch(() => {});
  }, []);

  // Admin edits from the server replace the label, version, years and items.
  const stops = useMemo(() => STOPS.map((stop) => {
    const fromApi = apiPhases?.find((phase) => phase.id === stop.id);
    if (!fromApi) return stop;
    const items = fromApi.items?.length
      ? fromApi.items.map((text, i) => ({ icon: stop.items[i]?.icon || FALLBACK_ICONS[i % FALLBACK_ICONS.length], text }))
      : stop.items;
    return {
      ...stop,
      label: fromApi.label ?? stop.label,
      version: fromApi.version ?? stop.version,
      years: fromApi.years ?? stop.years,
      items,
    };
  }), [apiPhases]);

  const doneCount = stops.filter((stop) => stop.status === 'done').length;
  const nowIndex = stops.findIndex((stop) => stop.status === 'now');

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const blob = await svgToPngBlob(ROADMAP_SVG);
      const file = new File([blob], FILENAME, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Learnda adventure map', text: SHARE_TEXT });
      } else if (navigator.share) {
        await navigator.share({ title: 'Learnda adventure map', text: SHARE_TEXT, url: `${SITE_URL}/roadmap` });
      } else {
        triggerDownload(URL.createObjectURL(blob), FILENAME);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') console.error('Share failed:', err);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="page-shell footer-page rm-page">
      <PageHeader icon="roadmap" title="Our adventure map" description="Follow Learnda Bee! See where Learnda has been and where we are flying next.">
        <button className="btn btn-primary" type="button" onClick={() => navigate('/feature-requests')}>
          Share an idea
        </button>
        <button className="btn btn-secondary" type="button" onClick={handleShare} disabled={sharing}>
          <FiShare2 aria-hidden="true" /> {sharing ? 'Getting it ready…' : 'Share the map'}
        </button>
      </PageHeader>

      {/* How far along we are, as five stars */}
      <section className="rm-progress" aria-label={`We have finished ${doneCount} of ${stops.length} stops`}>
        <div className="rm-progress__bee"><BeeAvatar size={64} /></div>
        <div className="rm-progress__copy">
          <strong>We have finished {doneCount} of {stops.length} stops!</strong>
          <span>{nowIndex >= 0 ? `Right now we are at stop ${nowIndex + 1}: ${stops[nowIndex].title}.` : 'On to the next adventure.'}</span>
        </div>
        <ol className="rm-progress__stars" aria-hidden="true">
          {stops.map((stop) => <li key={stop.id} className={`is-${stop.status}`}>★</li>)}
        </ol>
      </section>

      {/* The map: a winding path of stops */}
      <ol className="rm-map">
        {stops.map((stop, index) => (
          <li key={stop.id} className={`rm-stop rm-stop--${stop.status} rm-tone--${stop.tone}`}>
            <div className="rm-stop__marker" aria-hidden="true">
              {stop.status === 'done' ? <FiCheck /> : stop.status === 'soon' ? <FiLock /> : <span>{index + 1}</span>}
              {stop.status === 'now' && <span className="rm-stop__bee"><BeeAvatar size={54} mood="speaking" /></span>}
            </div>
            <article className="rm-stop__card">
              <header className="rm-stop__head">
                <span className="rm-stop__number">Stop {index + 1}</span>
                <span className={`rm-stop__status rm-stop__status--${stop.status}`}>{STATUS_TEXT[stop.status]}</span>
              </header>
              <h2 className="rm-stop__title">{stop.title}</h2>
              <p className="rm-stop__line">{stop.line}</p>
              <ul className="rm-stop__items">
                {stop.items.map((item) => (
                  <li key={item.text}><item.icon aria-hidden="true" />{item.text}</li>
                ))}
              </ul>
              <p className="rm-stop__meta">{stop.label} · {stop.version} · {stop.years}</p>
            </article>
          </li>
        ))}
        <li className="rm-finish" aria-hidden="true">
          <span>And then… the sky!</span>
        </li>
      </ol>

      <p className="rm-secret">Psst… this map is our big plan. Help us get there by learning every day! <span aria-hidden="true">🐝</span></p>

      <section className="related-page-links" aria-label="Explore more">
        <RelatedPageLink to="/feature-requests" icon="idea" title="Share an idea" description="Tell us what you want to see next." />
        <RelatedPageLink to="/contribute" icon="support" title="Support the mission" description="Every bit of help makes Learnda grow." />
        <RelatedPageLink to="/blog" icon="manual" title="Read our news" description="See what we have been building." />
      </section>
    </div>
  );
}
