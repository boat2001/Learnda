import BeeSays from '../components/common/BeeSays';
import CompactInfoList from '../components/common/CompactInfoList';
import PageHeader from '../components/common/PageHeader';
import RelatedPageLink from '../components/common/RelatedPageLink';
import usePageTitle from '../hooks/usePageTitle';
import './SharedPages.css';

const GUIDES = {
  'study-tips': {
    title: 'Study tips', icon: 'manual',
    hello: 'Ready, set, learn!',
    bee: { title: "Bee's top tips", lines: [
      { emoji: '🎯', text: 'Pick one small thing to learn today.' },
      { emoji: '🙈', text: 'Cover your notes and try to remember. Then check!' },
      { emoji: '🔁', text: 'Come back to it another day, so it sticks.' },
    ] },
    description: 'Small, practical ways to make your next lesson count. Work at your own pace, or try these with a teacher or grown-up.',
    sections: [
      { title: 'Choose one small goal', body: 'Pick a topic and decide what you want to explain or do by the end. “I can compare two fractions” is easier to follow than “study maths”.' },
      { title: 'Explore, then close the reading', body: 'Read a short section, hide it, and say or write what you remember. Open it again to check your explanation and fill in missing ideas.' },
      { title: 'Make the idea your own', body: 'Draw it, act it out, teach it to someone, or connect it to something at home or school. Try the mini missions in a lesson when they are available.' },
      { title: 'Use mistakes as clues', body: 'After a practice question, explain why your answer worked or where it went wrong. Return to the matching lesson before trying a similar question.' },
      { title: 'Return to a topic', body: 'Revisit an idea on another day. Start by recalling it before looking at your notes, then try a fresh example.' },
      { title: 'Leave a next step', body: 'Before taking a break, note one thing you understand and one question to ask a teacher. Next time, start with that question.' },
    ],
    links: [
      { to: '/learn', icon: 'manual', title: 'Try a lesson', description: 'Choose your class and put a study idea into practice.' },
      { to: '/exam-preparation', icon: 'manual', title: 'Prepare for an assessment', description: 'Turn your topics into a manageable revision routine.' },
    ],
  },
  'exam-preparation': {
    title: 'Exam preparation', icon: 'manual',
    hello: 'You can do it!',
    bee: { title: "Bee's exam plan", lines: [
      { emoji: '📝', text: 'Make a list of your topics and tick the ones you know.' },
      { emoji: '⏱️', text: 'Practise a few questions with a timer.' },
      { emoji: '😴', text: 'Pack your bag the night before and get a good sleep.' },
    ] },
    description: 'A revision routine for class tests and preparation towards BECE or WASSCE. Confirm your syllabus, timetable, and exam instructions with your school.',
    sections: [
      { title: 'Start with your actual topics', body: 'Use your teacher’s topic list and the syllabus for your class and subjects. Mark what you can explain, what needs practice, and what needs teaching again.' },
      { title: 'Build a realistic revision plan', body: 'Give each study session a topic and a task. Make room for difficult topics, short reviews of familiar ideas, breaks, and questions to ask your teacher.' },
      { title: 'Try before checking', body: 'Answer a few questions without notes. Then check the answer and its reasoning. Keep a short list of mistakes and work through them again later.' },
      { title: 'Practise explaining your working', body: 'For a calculation, show the steps and check units. For a written answer, identify what the question asks, organise your points, and use examples where needed.' },
      { title: 'Practise with a time limit', body: 'Once you understand a topic, try a short set under a timer. Afterwards, review both accuracy and where you spent time. Use your school’s guidance for exam format and timing.' },
      { title: 'Prepare for the day', body: 'Check the date, venue, permitted materials, and instructions with your school. Pack what you need ahead of time and leave space to rest.' },
    ],
    links: [
      { to: '/practice', icon: 'manual', title: 'Open Practice', description: 'Explore practice for your class and subjects.' },
      { to: '/learn', icon: 'manual', title: 'Revisit a tricky topic', description: 'Build understanding before trying more questions.' },
    ],
  },
  'community-guidelines': {
    title: 'Community guidelines', icon: 'team',
    hello: 'Be a good friend!',
    bee: { title: 'The short version', lines: [
      { emoji: '🤝', text: 'Be kind. No bullying or rude words.' },
      { emoji: '🧠', text: 'Help others learn, but let them do their own work.' },
      { emoji: '🙋', text: 'See something bad? Do not share it. Tell a grown-up and report it.' },
    ] },
    description: 'Help keep Learnda a respectful place to learn. Follow these guidelines wherever you share content or take part in a discussion.',
    sections: [
      { title: 'Respect the person behind the screen', body: 'Discuss ideas without insulting people. Bullying, harassment, threats, hate speech, and sexual content have no place in a learning space.' },
      { title: 'Help people learn honestly', body: 'Explain your thinking and give constructive feedback. Do not impersonate others, share leaked exam material, or offer to complete assessed work for someone else.' },
      { title: 'Protect personal information', body: 'Do not post passwords, private messages, contact details, or someone’s photo without permission. Young learners should ask a trusted adult before sharing anything personal.' },
      { title: 'Share responsibly', body: 'Keep contributions relevant to learning. Credit sources, respect copyright, and avoid spam, scams, suspicious links, or misleading claims.' },
      { title: 'Report concerns without escalating them', body: 'Use Report an Issue to describe the problem and where it happened. Do not repost harmful content or confront the person. If you are a child, ask a trusted adult to help.' },
      { title: 'Account responsibilities still apply', body: 'These guidelines sit alongside the Terms of Use and Child Safety guidance. The Terms explain that accounts which break the rules or threaten safety may be suspended.' },
    ],
    links: [
      { to: '/report', icon: 'privacy', title: 'Report a concern', description: 'Tell us where the issue happened without including passwords or unnecessary personal details.' },
      { to: '/child-safety', icon: 'privacy', title: 'Child safety', description: 'Guidance for learners, teachers, parents, and guardians.' },
      { to: '/terms', icon: 'manual', title: 'Terms of Use', description: 'Read the responsibilities that apply to your account.' },
    ],
  },
  accessibility: {
    title: 'Accessibility', icon: 'support',
    hello: 'Learnda is for everyone!',
    bee: { title: 'The short version', lines: [
      { emoji: '🔍', text: 'Make the words bigger with your device’s zoom.' },
      { emoji: '🔊', text: 'Tap Listen in a lesson and I will read it to you.' },
      { emoji: '💬', text: 'Something hard to use? Tell us and we will try to fix it.' },
    ] },
    description: 'Find ways to make Learnda easier to use, and tell us when a page or activity gets in your way.',
    sections: [
      { title: 'Adjust the view', body: 'Use your browser’s zoom or your device’s text and display settings to find a comfortable size. If text overlaps or controls disappear, please tell us which page and zoom level you used.' },
      { title: 'Navigate with a keyboard', body: 'Use Tab and Shift+Tab to move between links and controls, Enter to open links, and Enter or Space to activate buttons. If you cannot reach or leave a control, report its page and name.' },
      { title: 'Listen when available', body: 'School lesson reading pages offer “Read it to me” when your browser supports speech. Voice availability depends on your browser and device; the written lesson remains available to read.' },
      { title: 'Control lesson sound', body: 'Use the Sound on/off button in the lesson player to control interface sounds. Spoken reading has its own stop control.' },
      { title: 'Tell us about a barrier', body: 'Share the page address, what you were trying to do, and what happened. Browser, device, and assistive technology details can help if you are comfortable providing them. Never include your password.' },
      { title: 'Ask for help with a format', body: 'If an image, activity, or resource is difficult to use, contact us with its title and the format that would help. We can discuss your request; this page does not claim that every resource supports every access need.' },
    ],
    links: [
      { to: '/report', icon: 'support', title: 'Report an accessibility barrier', description: 'Help us identify a control, page, or resource that needs attention.' },
      { to: '/contact?topic=Accessibility', icon: 'contact', title: 'Ask about accessibility', description: 'Describe the support or resource format you need.' },
      { to: '/user-manual', icon: 'manual', title: 'User guide', description: 'Find your way around Learnda’s learning tools.' },
    ],
  },
};

export default function FooterGuides({ guide }) {
  const page = GUIDES[guide];
  usePageTitle(page.title);
  return <div className="page-shell footer-page compact-info-page">
    <PageHeader bee={page.hello} icon={page.icon} title={page.title} description={page.description} />
    {page.bee && <BeeSays title={page.bee.title} lines={page.bee.lines} />}
    <section className="page-section" aria-label={page.title}><CompactInfoList items={page.sections} /></section>
    <section className="related-page-links" aria-label="Explore more">{page.links.map((link) => <RelatedPageLink key={link.to} {...link} />)}</section>
  </div>;
}
