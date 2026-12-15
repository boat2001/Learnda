import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiBookOpen, FiPlay, FiFolder, FiUsers,
  FiUploadCloud, FiAward, FiSearch, FiSettings,
  FiMessageSquare,
  FiBarChart2, FiStar, FiX, FiArrowRight, FiLayers,
  FiZap, FiChevronDown,
} from 'react-icons/fi';
import { FEATURE_FLAGS } from '../config/featureFlags';
import PageHeader from '../components/common/PageHeader';
import RelatedPageLink from '../components/common/RelatedPageLink';
import './SharedPages.css';
import './UserManual.css';

/* ─── Feature card data ─────────────────────────────────────────────────── */
const ALL_FEATURES = [
  {
    id: 'learn',
    emoji: '📚',
    tone: 'blue',
    icon: FiBookOpen,
    label: 'Learn',
    tagline: 'Your subjects, for your class',
    description:
      'Learn shows the subjects your class studies. Kindergarten learners see Learning Areas with pictures and audio; Basic, JHS and SHS learners see their subjects for the year.',
    howTo: [
      'Open Learn from the bottom navigation.',
      'Tap a subject to see its lessons.',
      'In Kindergarten and Basic, tap the speaker icon to hear a subject read aloud.',
    ],
    tips: 'Your subjects come from your class. There is nothing to add or remove.',
    href: '/learn',
  },
  {
    id: 'classes',
    emoji: '🏫',
    tone: 'green',
    icon: FiLayers,
    label: 'Your class',
    tagline: 'Explore every class, from KG 1 to SHS 3',
    description:
      'Every class on Learnda is open, to learners and guests alike. Your own class is your home: Learn opens there and keeps your progress. From there you can revise an earlier class or look ahead to a later one.',
    howTo: [
      'Choose your class when you first open Learn. You can change it any time in Settings.',
      'Use the class strip at the top of Learn to explore any other class.',
      'Your own class is marked with a house icon.',
    ],
    tips: 'You move up automatically when the school year turns — there is nothing to do.',
  },
  {
    id: 'practice',
    emoji: '⚡',
    tone: 'orange',
    icon: FiZap,
    label: 'Practice',
    tagline: 'Questions for your class',
    description:
      'Practice sets follow the same class rules as lessons. Basic learners get short, gentle question sets with no pressure. JHS and SHS learners get full practice and exam preparation.',
    howTo: [
      'Open Practice from the bottom navigation.',
      'Choose a subject and work through its question set.',
      'Revise an earlier class using the class strip.',
    ],
    tips: 'Kindergarten has no tests. Learning at that age is for playing, listening and exploring.',
    href: '/practice',
  },
  {
    id: 'my-space',
    emoji: '🎒',
    tone: 'amber',
    icon: FiFolder,
    label: 'My Space',
    tagline: 'Everything you saved',
    description:
      'My Space holds the lessons and files you have saved, organised into folders you create.',
    howTo: [
      'Save a lesson or file while reading it.',
      'Find My Space on your Home page, under your subjects.',
      'Tap “New folder” to group what you have saved.',
    ],
    href: '/#my-space',
  },
  {
    id: 'search',
    emoji: '🔍',
    tone: 'blue',
    icon: FiSearch,
    label: 'Search',
    tagline: 'Find a subject or lesson',
    description:
      'Search looks across the subjects and lessons available to your class. It will never return content from a class above yours.',
    howTo: [
      'Type a subject or topic in the search bar at the top of any page.',
      'No idea what to look for? Tap one of the Bee’s ideas.',
      'Tap a result to open it.',
    ],
  },
  {
    id: 'progress',
    emoji: '⭐',
    tone: 'green',
    icon: FiBarChart2,
    label: 'Progress',
    tagline: 'Stars, stages and streaks',
    description:
      'You earn stars as you study. Stars move you through Stages, from Beginner to Master Learner, and a day streak counts the days you keep learning.',
    howTo: [
      'Complete lessons and practice sets to earn stars.',
      'Open Progress to see your Stage and your streak.',
    ],
    tips: 'Stages are about your own learning, not a competition with other learners.',
    href: '/progress',
  },
  {
    id: 'groups',
    emoji: '👥',
    tone: 'orange',
    icon: FiUsers,
    label: 'Study groups',
    tagline: 'Study together, JHS and SHS',
    description:
      'Study groups let JHS and SHS learners work through a subject together. They are not available in Kindergarten or Basic school.',
    howTo: [
      'Open a subject and choose its study group.',
      'Post questions and answers for your classmates.',
    ],
  },
  {
    id: 'forum',
    emoji: '💬',
    tone: 'amber',
    icon: FiMessageSquare,
    label: 'Community',
    tagline: 'Ask and answer, Primary to SHS',
    description:
      'The community is a space for Primary, JHS and SHS learners to ask questions about their subjects.',
    howTo: [
      'Open Community from the More menu.',
      'Ask a question or answer one.',
    ],
  },
  {
    id: 'create',
    emoji: '✏️',
    tone: 'blue',
    icon: FiUploadCloud,
    label: 'Contribute',
    tagline: 'Share what you know',
    description:
      'Teachers and approved contributors can submit lessons and practice questions for a subject and class.',
    howTo: [
      'Open Contribute and choose a subject and class.',
      'Submit your material for review before it is published.',
    ],
    href: '/create',
  },
  {
    id: 'settings',
    emoji: '⚙️',
    tone: 'green',
    icon: FiSettings,
    label: 'Settings',
    tagline: 'Your account',
    description:
      'Update your name, photo and contact details. Your class is shown here but cannot be edited.',
    howTo: [
      'Open Settings from the More menu.',
      'Edit your profile details and save.',
    ],
    href: '/settings',
  },
];

const DORMANT_FEATURE_IDS = {
  groups: FEATURE_FLAGS.studyGroups,
  forum: FEATURE_FLAGS.community,
};
const FEATURES = ALL_FEATURES.filter(
  (feature) => !(feature.id in DORMANT_FEATURE_IDS) || DORMANT_FEATURE_IDS[feature.id]
);

/* ─── FAQ sections ──────────────────────────────────────────────────────── */
const ALL_SECTIONS = [
  {
    id: 'getting-started',
    title: 'Getting started',
    items: [
      {
        q: 'How do I join Learnda?',
        a: 'Tap Get in, then join. Add your name and photo, your class and school, and the things you like. Then a parent or guardian adds their name and phone number. From Basic 4, you also make a username and make a 4-digit PIN.',
      },
      {
        q: 'How do I sign in next time?',
        a: 'On the same phone or computer, tap your photo. From Basic 4, type your PIN too. Below Basic 4 there is no PIN: tap your photo and you are in.',
      },
      {
        q: 'What is my Learnda username?',
        a: 'Your Learnda username is the short name you log in with, like kwabo for Kwame Boateng. From Basic 4, you make one when you join, and we tell you if it is free. If the ones you try are taken, we suggest some. On a new phone or computer, type your Learnda username and your PIN. Older ones like KA42 still work, and you can change yours in Settings, under My PIN.',
      },
      {
        q: 'I forgot my PIN or my Learnda username. What now?',
        a: 'Ask your parent or guardian. On the login screen, they tap Parent / Teacher and type their phone number to find your account. To make a new PIN, we send a code to that phone.',
      },
      {
        q: 'Which class should I choose?',
        a: 'Choose the class you are in at school this year, from KG 1 to SHS 3. Learn opens on that class and your practice comes from it. You can still explore every other class.',
      },
      {
        q: 'I chose the wrong class. Can I change it?',
        a: 'Yes. Open Settings, then Profile, and use Change class. Your class still moves up automatically each school year.',
      },
      {
        q: 'I am in SHS. What is a learning area?',
        a: 'Your learning area is the pathway you are offering — Science, General Arts, Business, Applied Technology, Home Economics, Art, Agriculture, Languages, or STEM. It decides which elective subjects you study alongside your core subjects.',
      },
    ],
  },
  {
    id: 'classes-and-content',
    title: 'Classes and content',
    items: [
      {
        q: 'Can I look at the next class?',
        a: 'Yes. Every class is open. Tap any class on the class strip at the top of Learn to explore it, then tap your own class to come back.',
      },
      {
        q: 'Can I go back to an earlier class?',
        a: 'Yes. Every class you have already passed stays open for revision. Use the class strip at the top of Learn or Practice and pick an earlier class.',
      },
      {
        q: 'When do I move up a class?',
        a: 'At the start of each academic year, in September. It happens automatically — you will see a short message welcoming you to your new class.',
      },
      {
        q: 'Why do I see different subjects from my friend?',
        a: 'Subjects come from your class. A Basic 3 learner and a JHS 1 learner study different subjects. In SHS, your learning area also changes which electives you see.',
      },
    ],
  },
  {
    id: 'kindergarten',
    title: 'For Kindergarten and parents',
    items: [
      {
        q: 'Does my child need an email or password?',
        a: 'No. Children join with their name and photo, and you add your name and phone number. Young children have no PIN: on your device they tap their photo to start. Your phone number is how you get back in on a new device.',
      },
      {
        q: 'Are there tests in Kindergarten?',
        a: 'No. There are no exams and no quizzes in KG 1 or KG 2. Learning at that age is for listening, looking and playing, so Practice does not appear at all.',
      },
      {
        q: 'My child cannot read yet. Can they still use Learnda?',
        a: 'Yes. Kindergarten uses big pictures and audio. Tap the speaker icon on any Learning Area to hear its name read aloud, and lessons are audio-first.',
      },
      {
        q: 'Can my child chat with other users?',
        a: 'No. Community and messaging are switched off entirely for Kindergarten and Basic school learners.',
      },
    ],
  },
  {
    id: 'progress',
    title: 'Progress and awards',
    items: [
      {
        q: 'What are stars?',
        a: 'You earn stars for finishing lessons and practice sets. They add up over time and move you through Stages.',
      },
      {
        q: 'What are Stages?',
        a: 'Stages run from Beginner to Master Learner and show how much you have studied on Learnda. They are separate from your class at school — a Basic 2 learner and an SHS 2 learner can both be at any Stage.',
      },
      {
        q: 'What is a day streak?',
        a: 'It counts the days in a row you have learnt something. Missing a day resets it, and that is fine — it is meant to encourage you, not to worry you.',
      },
    ],
  },
  {
    id: 'community',
    title: 'Study groups and community',
    items: [
      {
        q: 'Who can join a study group?',
        a: 'JHS and SHS learners only. Groups are organised by subject so you study with classmates working on the same material.',
      },
      {
        q: 'Why can I not see the community?',
        a: 'Community is available for Primary, JHS and SHS. It is switched off for Kindergarten. Private messaging remains off for Primary learners.',
      },
    ],
  },
  {
    id: 'account',
    title: 'Account and support',
    items: [
      {
        q: 'How do I change my name or photo?',
        a: 'Open Settings, edit your profile details and save. Your class is shown there but cannot be edited.',
      },
      {
        q: 'Does Learnda work offline?',
        a: 'Yes, and you do not need to do anything. While you learn online, Learnda keeps the lesson you are on and quietly gets the next few ready on your device. With no signal they still open, and your progress saves to your account when you are back online. To use less data, turn on Use less data in Settings.',
      },
      {
        q: 'Can I use Learnda without data?',
        a: 'Not yet. We plan to partner with phone networks such as MTN so learners can open Learnda without using their own data. Until then, lessons already on your device work with no data at all.',
      },
      {
        q: 'Something is wrong. How do I report it?',
        a: 'Use Report an Issue at the bottom of this page, or contact support.',
      },
    ],
  },
];

// An emoji and a colour for each group of questions.
const SECTION_LOOKS = {
  'getting-started': { emoji: '🚀', tone: 'blue' },
  'classes-and-content': { emoji: '🏫', tone: 'green' },
  kindergarten: { emoji: '🧸', tone: 'amber' },
  progress: { emoji: '⭐', tone: 'orange' },
  community: { emoji: '👥', tone: 'blue' },
  account: { emoji: '🛟', tone: 'green' },
};

// Three steps to get going, shown at the top.
const START_STEPS = [
  { emoji: '📸', title: 'Join', text: 'Add your name, photo and class.', tone: 'blue' },
  { emoji: '📚', title: 'Learn', text: 'Pick a subject and open a lesson.', tone: 'green' },
  { emoji: '⭐', title: 'Shine', text: 'Earn stars, practise and play in the Arena.', tone: 'orange' },
];

const SECTIONS = ALL_SECTIONS.filter(
  (section) => section.id !== 'community' || FEATURE_FLAGS.studyGroups || FEATURE_FLAGS.community
);

/* ─── Feature card modal ───────────────────────────────────────────────── */
function FeatureModal({ feature, onClose }) {
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const Icon = feature.icon;

  return (
    <div className="um-modal-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className={`um-modal um-tone--${feature.tone}`}
        role="dialog"
        aria-modal="true"
        aria-label={feature.label}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="um-modal-header">
          <div className="um-modal-icon" aria-hidden="true">
            {feature.emoji || <Icon size={20} />}
          </div>
          <div className="um-modal-header-copy">
            <span className="um-modal-tagline">{feature.tagline}</span>
            <h3 className="um-modal-title">{feature.label}</h3>
          </div>
          <button type="button" className="um-modal-close" onClick={onClose} aria-label="Close">
            <FiX />
          </button>
        </div>

        <div className="um-modal-body">
          <p className="um-modal-description">{feature.description}</p>

          <div className="um-modal-how">
            <p className="um-modal-section-label">How to do it</p>
            <ol className="um-modal-steps">
              {feature.howTo.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          {feature.tips && (
            <div className="um-modal-tip">
              <FiStar size={13} />
              <span>{feature.tips}</span>
            </div>
          )}
        </div>

        <div className="um-modal-footer">
          <button type="button" className="um-modal-cancel" onClick={onClose}>
            Close
          </button>
          {feature.href && (
            <button
              type="button"
              className="um-modal-go"
              onClick={() => { onClose(); navigate(feature.href); }}
            >
              Go to {feature.label} <FiArrowRight />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Page ──────────────────────────────────────────────────────────────── */
export default function UserManual() {
  const [openItem, setOpenItem] = useState(null);
  const [activeFeature, setActiveFeature] = useState(null);

  const toggle = (id) => setOpenItem((prev) => (prev === id ? null : id));

  return (
    <div className="page-shell footer-page um-page">
      {activeFeature && (
        <FeatureModal
          feature={activeFeature}
          onClose={() => setActiveFeature(null)}
        />
      )}

      <PageHeader bee="Let me show you!" icon="manual" title="User Guide" description="Everything you can do on Learnda, explained by the Bee." />

      {/* Start here */}
      <section className="um-start" aria-labelledby="um-start-title">
        <h2 id="um-start-title" className="um-title">Start here <span aria-hidden="true">👇</span></h2>
        <ol className="um-steps">
          {START_STEPS.map((step, index) => (
            <li key={step.title} className={`um-step um-tone--${step.tone}`}>
              <span className="um-step__number" aria-hidden="true">{index + 1}</span>
              <span className="um-step__emoji" aria-hidden="true">{step.emoji}</span>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* What you can do */}
      <section className="um-features-section" aria-labelledby="um-features-title">
        <h2 id="um-features-title" className="um-title">What can I do? <span className="um-title__hint">Tap a card to find out</span></h2>
        <div className="um-features">
          {FEATURES.map((feature) => (
            <button
              key={feature.id}
              type="button"
              className={`um-feature um-tone--${feature.tone}`}
              onClick={() => setActiveFeature(feature)}
            >
              <span className="um-feature__emoji" aria-hidden="true">{feature.emoji}</span>
              <strong>{feature.label}</strong>
              <span>{feature.tagline}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Questions */}
      <h2 className="um-title">Questions and answers <span aria-hidden="true">🙋</span></h2>
      {SECTIONS.map((section) => {
        const look = SECTION_LOOKS[section.id] || { emoji: '❓', tone: 'blue' };
        return (
          <section key={section.id} id={section.id} className={`um-faq um-tone--${look.tone}`} aria-labelledby={`${section.id}-title`}>
            <h3 id={`${section.id}-title`} className="um-faq__title">
              <span className="um-faq__emoji" aria-hidden="true">{look.emoji}</span>{section.title}
            </h3>
            <div className="um-faq__list">
              {section.items.map((item) => {
                const id = `${section.id}-${item.q}`;
                const open = openItem === id;
                return (
                  <div key={id} className={`um-q${open ? ' is-open' : ''}`}>
                    <button className="um-q__toggle" type="button" onClick={() => toggle(id)} aria-expanded={open}>
                      <span className="um-q__badge" aria-hidden="true">?</span>
                      <span className="um-q__text">{item.q}</span>
                      <FiChevronDown className="um-q__chevron" aria-hidden="true" />
                    </button>
                    {open && <div className="um-q__answer">{item.a}</div>}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="related-page-links um-help-links">
        <RelatedPageLink to="/contact" icon="contact" title="Still stuck?" description="Ask a grown-up to write to us." />
        <RelatedPageLink to="/report" icon="idea" title="Something broken?" description="Tell us and we will fix it." />
      </section>
    </div>
  );
}
