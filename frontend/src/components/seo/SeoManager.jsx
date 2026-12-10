import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';

const SITE_NAME = 'Learnda';
const DEFAULT_SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://learnda.app').replace(/\/$/, '');
const DEFAULT_IMAGE = `${DEFAULT_SITE_URL}/og-image.png`;

const DEFAULT_META = {
  title: 'Learnda | Ghana K-12 Lessons, Practice & Revision',
  description:
    'NaCCA-aligned lessons, practice questions and revision for learners in Ghana, from Kindergarten to SHS. Learn at your own class level with Learnda.',
  keywords:
    'Learnda, Ghana K-12, NaCCA curriculum, kindergarten, basic school, JHS, SHS, BECE, WASSCE, class-scoped lessons',
  robots: 'index,follow',
  type: 'website'
};

const ROUTE_META = [
  { match: (path) => path === '/study-tips', title: 'Study Tips | Learnda', description: 'Practical ways to set learning goals, recall ideas, learn from mistakes, and revisit topics.' },
  { match: (path) => path === '/exam-preparation', title: 'Exam Preparation | Learnda', description: 'Plan revision, practise questions, and prepare for school assessments with a manageable routine.' },
  { match: (path) => path === '/community-guidelines', title: 'Community Guidelines | Learnda', description: 'Guidelines for respectful discussions, responsible sharing, learner privacy, and reporting concerns.' },
  { match: (path) => path === '/accessibility', title: 'Accessibility | Learnda', description: 'Find guidance on display settings, keyboard navigation, lesson audio, and reporting access barriers.' },
  { match: (path) => path.startsWith('/schools/'), title: 'School Profile | Learnda', description: 'Explore school information and educational opportunities on Learnda.' },
  { match: (path) => path === '/privacy', title: "Privacy Policy | Learnda", description: "Read how Learnda handles personal information and protects learner privacy." },
  { match: (path) => path === '/child-safety', title: "Child Safety | Learnda", description: "Learn about Learnda safeguards for children and young learners." },
  { match: (path) => path === '/curriculums', title: "Ghana School Curriculums | Learnda", description: "Explore school curricula and learning pathways from Kindergarten to SHS." },
  { match: (path) => path === '/schools', title: "Schools in Ghana | Learnda", description: "Explore schools and educational opportunities on Learnda." },
  { match: (path) => path === '/education-policies', title: "Education Policies | Learnda", description: "Explore education policies and guidance for learners in Ghana." },
  { match: (path) => path === '/user-manual', title: "Learnda User Guide | Learnda", description: "Learn how to use lessons, practice questions and study resources." },
  { match: (path) => path === '/spotlights', title: "Learner Spotlights | Learnda", description: "Explore stories and achievements from the Learnda learning community." },
  { match: (path) => path === '/arena', title: "Learning Arena | Learnda", description: "Explore learning challenges and competitions on Learnda." },
  { match: (path) => path === '/join', title: "Join Learnda | Learnda", description: "Help build learning opportunities for students across Ghana." },
  // ─── Dynamic content routes (most specific first) ─────────────────────────────
  {
    match: (path) => path.startsWith('/blog/post/'),
    title: 'Blog | Learnda',
    description: 'Read learning insights, study tips, and educational updates on Learnda.',
    type: 'article'
  },
  {
    match: (path) =>
      path.startsWith('/learn/') && !path.startsWith('/learn/lesson/'),
    title: 'Course | Learnda',
    description: 'Explore course materials, study notes, and learning resources on Learnda.'
  },
  {
    match: (path) => path.startsWith('/learn/lesson/'),
    title: 'Lesson | Learnda',
    description: 'Continue your lesson and improve your study outcomes on Learnda.'
  },
  {
    match: (path) => path.startsWith('/practice/session/'),
    title: 'Practice Session | Learnda',
    description: 'Take a timed practice session and review your answers on Learnda.'
  },
  {
    match: (path) =>
      path.startsWith('/practice/') && !path.startsWith('/practice/session/'),
    title: 'Practice | Learnda',
    description: 'Work through practice questions and past exams for your courses.'
  },
  {
    match: (path) => path === '/past-questions' || path.startsWith('/past-questions/'),
    title: 'Past Questions | Learnda',
    description: 'Browse BECE and WASSCE past exam papers, marking schemes and answers by subject and year.'
  },
  {
    match: (path) => path === '/files' || path.startsWith('/files/'),
    title: 'Files & Resources | Learnda',
    description: 'Download syllabuses, learning materials, study notes and guides for your class.'
  },

  // ─── Core platform pages ──────────────────────────────────────────────────────
  {
    match: (path) => path === '/',
    title: 'Learnda | Ghana K-12 Lessons, Practice & Revision',
    description:
      'NaCCA-aligned lessons, practice questions and revision for learners in Ghana, from Kindergarten to SHS. Learn at your own class level with Learnda.',
    keywords:
      'Learnda, learning platform, student courses, study app, academic resources, Ghana education'
  },
  { match: (path) => path === '/learn',            title: 'Learn | Learnda',            description: 'Browse courses, learning paths, and lessons tailored for students.' },
  { match: (path) => path === '/practice',         title: 'Practice | Learnda',         description: 'Practice with quizzes, past questions, and exams tailored to your courses.' },
  { match: (path) => path === '/resources',        title: 'Resources | Learnda',        description: 'Access study files, past questions, and academic resources for every course.' },
  { match: (path) => path === '/edutainment',      title: 'Edutainment | Learnda',      description: 'Entertaining content that makes learning stick — videos, facts, and study inspiration.' },
  { match: (path) => path === '/edutainment/feed', title: 'Edutainment Feed | Learnda', description: 'Your personalised edutainment feed — bite-sized content to keep you learning.' },
  { match: (path) => path === '/blog',             title: 'Blog | Learnda',             description: 'Study tips, platform updates, and student learning insights from the Learnda team.' },
  { match: (path) => path === '/success-stories',  title: 'Success Stories | Learnda',  description: 'Read how Learnda students are achieving their academic goals.' },
  { match: (path) => path === '/create',            robots: 'noindex,follow', title: 'Create Content | Learnda',   description: 'Share notes, past questions, and study materials to help fellow students.' },
  { match: (path) => path === '/contribute',        title: 'Contribute | Learnda',        description: 'Contribute funds to help keep Learnda alive and improving for students.' },
  { match: (path) => path === '/forum',            title: 'Community Forum | Learnda',  description: 'Chat with students across Ghana, ask questions, and share ideas.' },

  // ─── Company / info pages ─────────────────────────────────────────────────────
  { match: (path) => path === '/about',            title: 'Our Story | Learnda',           description: 'Discover Learnda, a Ghanaian learning platform helping Kindergarten, primary, JHS and SHS learners study at their own class level.' },
  { match: (path) => path === '/features',         title: 'Contribution Plans | Learnda',    description: 'Start free, then chip in whatever fits your budget. Every contribution keeps Learnda online for students across Ghana.' },
  { match: (path) => path === '/roadmap',          title: 'Platform Roadmap | Learnda',    description: "See what's coming next on Learnda — upcoming features, improvements, and plans." },
  { match: (path) => path === '/events',           title: 'Learning Events | Learnda',  description: 'Explore learning events, revision sessions and educational activities on Learnda.' },
  { match: (path) => path === '/contact',          title: 'Contact Us | Learnda',          description: 'Get in touch with the Learnda team for support, feedback, and partnership enquiries.' },
  { match: (path) => path === '/download',         title: 'Download Learnda',              description: 'Get the Learnda app and take your learning anywhere.' },
  { match: (path) => path === '/team',             title: 'Meet the Team | Learnda',       description: 'The people building Learnda — a student-led team on a mission to improve education in Ghana.' },
  { match: (path) => path === '/policies',         title: 'Policies | Learnda',            description: "Learnda's privacy policy, cookie policy, and platform terms — all in one place." },
  { match: (path) => path === '/terms',            title: 'Terms of Service | Learnda',    description: "Read Learnda's terms of service and understand your rights as a user." },
  { match: (path) => path === '/our-socials',      title: 'Our Socials | Learnda',         description: 'Follow Learnda on social media and stay connected with the community.' },
  { match: (path) => path === '/report',           title: 'Report a Bug | Learnda',        description: 'Found something broken? Help us fix it — report a bug to the Learnda team.' },
  { match: (path) => path === '/feature-requests', title: 'Feature Requests | Learnda',   description: 'Suggest a new feature or vote on what we should build next on Learnda.' },
  { match: (path) => path === '/investments',      title: 'Invest in Learnda',             description: 'Explore investment opportunities and help Learnda scale access to quality education.' },
  { match: (path) => path === '/partnerships',     title: 'Partnerships | Learnda',        description: 'Partner with Learnda to reach students and institutions across Ghana.' },
  { match: (path) => path === '/join',             title: 'Join the Revolution | Learnda', description: 'Be part of the movement transforming student learning in Ghana.' },
  { match: (path) => path === '/user-manual',      title: 'User Manual | Learnda',         description: 'How to get the most out of Learnda — a complete guide to all features and tools.' },

  // ─── PLS (authenticated, private) ────────────────────────────────────────────
  {
    match: (path) => path === '/pls',
    title: 'Personal Learning Space | Learnda',
    description:
      'Track your progress, continue your lessons, and keep learning at your own class level.',
    robots: 'noindex,nofollow'
  },

  // ─── Protected / private routes — no-index ───────────────────────────────────
  {
    match: (path) =>
      path.startsWith('/auth/') ||
      path === '/my-space' ||
      path === '/invite' ||
      path.startsWith('/settings') ||
      path.startsWith('/admin') ||
      path.startsWith('/pls/') ||
      path.startsWith('/onboarding') ||
      path === '/login' ||
      path === '/register' ||
      path === '/notifications' ||
      path === '/reset-password' ||
      path === '/progress' ||
      path === '/groups' ||
      path.startsWith('/groups/') ||
      path === '/invite-friends' ||
      path === '/seven-day-streak' ||
      path === '/contribute-to-earn' ||
      path === '/upgrade',
    title: 'Learnda',
    description: DEFAULT_META.description,
    robots: 'noindex,nofollow'
  }
];

const normalizePath = (pathname) => {
  const value = String(pathname || '/').trim();
  if (!value || value === '/') return '/';
  const withSlash = value.startsWith('/') ? value : `/${value}`;
  return withSlash.replace(/\/+$/, '') || '/';
};

const resolveMeta = (pathname) => {
  const matched = ROUTE_META.find((entry) => entry.match(pathname));
  return { ...DEFAULT_META, ...(matched || { title: 'Page Not Found | Learnda', robots: 'noindex,follow' }) };
};

export default function SeoManager() {
  const location = useLocation();
  const path = normalizePath(location.pathname);
  const meta = resolveMeta(path);
  const canonicalUrl = `${DEFAULT_SITE_URL}${path}`;

  return (
    <Helmet>
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      <meta name="keywords" content={meta.keywords} />
      <meta name="robots" content={meta.robots} />
      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={meta.type} />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={DEFAULT_IMAGE} />

      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Learnda Ghana K-12 learning" />
      <meta name="twitter:image:alt" content="Learnda Ghana K-12 learning" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={meta.title} />
      <meta name="twitter:description" content={meta.description} />
      <meta name="twitter:image" content={DEFAULT_IMAGE} />

    </Helmet>
  );
}
