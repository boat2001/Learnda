// What shows while a page's code is loading: a skeleton shaped like that page.
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import HomePageSkeleton from './HomePageSkeleton';
import { ClassPageSkeleton, InfoPageSkeleton, ListPageSkeleton, PlayerSkeleton, ProgressPageSkeleton, SubjectPageSkeleton } from './Skeletons';

// Footer and info pages share the playful page header and card layout.
const INFO_PAGES = [
  '/about', '/user-manual', '/download', '/team', '/roadmap', '/curriculums', '/schools',
  '/education-policies', '/study-tips', '/exam-preparation', '/partnerships', '/contact',
  '/report', '/feature-requests', '/contribute', '/privacy', '/policies', '/child-safety',
  '/terms', '/community-guidelines', '/accessibility', '/blog', '/events', '/spotlights',
  '/success-stories', '/socials', '/join', '/invite', '/investments', '/rewards', '/pricing',
];
const ACCOUNT_PAGES = ['/settings', '/notifications', '/resources', '/past-questions', '/files', '/upgrade'];

const startsWithAny = (pathname, prefixes) => prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

// compact: rendered inside the main layout, which already gives the page its
// margins. Otherwise (app start, before the layout is ready) the skeleton is
// wrapped in .sk-fullpage, so it never touches the screen edges.
export default function RouteFallback({ compact = false }) {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  const skeleton = pickSkeleton(pathname, isAuthenticated);
  // The lesson and practice player sets its own width.
  if (compact || /^\/(learn\/lesson|practice\/session)\//.test(pathname)) return skeleton;
  return <div className="sk-fullpage">{skeleton}</div>;
}

function pickSkeleton(pathname, isAuthenticated) {
  if (pathname === '/') return <HomePageSkeleton isAuthenticated={isAuthenticated} />;
  if (pathname === '/learn') return <ClassPageSkeleton variant="tiles" label="Opening Learn" />;
  if (pathname === '/practice') return <ClassPageSkeleton variant="rows" label="Opening Practice" />;
  if (pathname === '/arena') return <ClassPageSkeleton variant="arena" label="Opening the Arena" />;
  if (pathname.startsWith('/teach/')) return <ClassPageSkeleton variant="tiles" label="Opening" />;
  if (pathname === '/games') return <ClassPageSkeleton variant="tiles" label="Opening Games" />;
  if (pathname === '/bece' || pathname === '/wassce') return <ClassPageSkeleton variant="rows" label="Opening past papers" />;
  if (/^\/learn\/[^/]+$/.test(pathname)) return <SubjectPageSkeleton />;
  if (pathname === '/progress') return <ProgressPageSkeleton />;
  if (startsWithAny(pathname, INFO_PAGES)) return <InfoPageSkeleton />;
  if (startsWithAny(pathname, ACCOUNT_PAGES)) return <ListPageSkeleton />;

  // Full-screen routes outside the main layout: the lesson and practice player.
  if (/^\/(learn\/lesson|practice\/session)\//.test(pathname)) return <PlayerSkeleton />;
  return <ListPageSkeleton />;
}
