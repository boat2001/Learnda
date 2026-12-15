// About Learnda, told for children first.
//
// The Bee says hello, a row of fun-fact stickers, then five flip cards: the
// front says it the way a child would, the back keeps the grown-up reason.
// It ends with the big dream and the things we care about.
import { useState } from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import PageHeader from '../components/common/PageHeader';
import RelatedPageLink from '../components/common/RelatedPageLink';
import BeeAvatar from '../components/bee/BeeAvatar';
import '../components/bee/BeeAssistant.css';
import './SharedPages.css';
import './About.css';

const FACTS = [
  { emoji: '🏫', big: '14', small: 'classes, KG 1 to SHS 3', tone: 'blue' },
  { emoji: '🎧', big: 'Listen', small: 'to your lessons', tone: 'green' },
  { emoji: '📶', big: 'Offline', small: 'ready by itself', tone: 'orange' },
  { emoji: '⭐', big: 'Ghana', small: 'school subjects', tone: 'amber' },
];

// Front: a child's words. Back: the reason, for parents and teachers.
const CARDS = [
  {
    id: 'class',
    emoji: '🪜',
    title: 'One class at a time',
    kid: 'You learn what your class learns. No getting lost in work that is too hard!',
    grownUp: 'In most apps a Basic 3 child can tap into JHS work, struggle, and decide they are bad at the subject. Learnda shows each learner their own class, and every class behind it for revision.',
    tone: 'orange',
  },
  {
    id: 'school',
    emoji: '📅',
    title: 'Just like school',
    kid: 'When the school year ends, you move up a class. Just like at school!',
    grownUp: 'Classes ahead stay closed until the school year turns. Moving up happens by the calendar and is confirmed by an adult, never picked from a menu.',
    tone: 'blue',
  },
  {
    id: 'ghana',
    emoji: '⭐',
    title: 'Made for Ghana',
    kid: 'Your lessons follow the same subjects you learn at school in Ghana.',
    grownUp: 'Lessons follow the NaCCA curriculum: KG Learning Areas, Basic subjects such as Our World Our People and Ghanaian Language, JHS towards the BECE, and SHS programmes and electives.',
    tone: 'green',
  },
  {
    id: 'age',
    emoji: '🧸',
    title: 'Right for your age',
    kid: 'Little ones get big pictures and sounds. Big ones get more practice and exams.',
    grownUp: 'KG has no quizzes, scores or chat; a parent sits alongside. Basic school adds gentle practice. JHS and SHS get fuller lessons and exam preparation.',
    tone: 'amber',
  },
  {
    id: 'anywhere',
    emoji: '📶',
    title: 'Learn anywhere',
    kid: 'Slow internet? No internet? Your next lessons are already on your phone, so you keep learning!',
    grownUp: 'Ghana is not evenly connected. Learnda works offline automatically: the lesson a child is on and the next few come to the device while they learn online, and work done offline saves to their account when the signal returns. There is nothing to press. Next, we want to partner with phone networks such as MTN so learners can use Learnda without spending their own data.',
    tone: 'navy',
  },
];

const VALUES = [
  { emoji: '🧒', text: 'Children first' },
  { emoji: '✨', text: 'Keep it simple' },
  { emoji: '🤝', text: 'Learn together' },
  { emoji: '💛', text: 'Always honest' },
];

function FlipCard({ card }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <li className={`ab-flip ab-tone--${card.tone}${flipped ? ' is-flipped' : ''}`}>
      <button type="button" className="ab-flip__button" aria-pressed={flipped} onClick={() => setFlipped((value) => !value)}>
        <span className="ab-flip__inner">
          <span className="ab-flip__face ab-flip__face--front" aria-hidden={flipped}>
            <span className="ab-flip__head">
              <span className="ab-flip__emoji" aria-hidden="true">{card.emoji}</span>
              <strong className="ab-flip__title">{card.title}</strong>
            </span>
            <span className="ab-flip__text">{card.kid}</span>
            <span className="ab-flip__hint"><FiRefreshCw aria-hidden="true" /> Tap to flip</span>
          </span>
          <span className="ab-flip__face ab-flip__face--back" aria-hidden={!flipped}>
            <span className="ab-flip__label">For grown-ups</span>
            <strong className="ab-flip__title">{card.title}</strong>
            <span className="ab-flip__text">{card.grownUp}</span>
            <span className="ab-flip__hint"><FiRefreshCw aria-hidden="true" /> Flip back</span>
          </span>
        </span>
      </button>
    </li>
  );
}

export default function About() {
  return (
    <div className="page-shell footer-page ab-page">
      <PageHeader bee="Hello, friend!" icon="about" title="About Learnda" description="Your school in your pocket, from KG 1 to SHS 3." />

      {/* The Bee says hello */}
      <section className="ab-hello" aria-label="Hello from Learnda Bee">
        <div className="ab-hello__bee" aria-hidden="true"><BeeAvatar size={110} mood="speaking" /></div>
        <div className="ab-hello__bubble">
          <h2>Hi! I am Learnda Bee <span aria-hidden="true">👋</span></h2>
          <p>Learnda helps children in Ghana learn their own class, one step at a time. There are lessons to read and listen to, practice to try, and games in the Arena. And I am here to help!</p>
        </div>
      </section>

      {/* Fun facts */}
      <ul className="ab-facts" aria-label="Learnda in a nutshell">
        {FACTS.map((fact) => (
          <li key={fact.big} className={`ab-fact ab-tone--${fact.tone}`}>
            <span className="ab-fact__emoji" aria-hidden="true">{fact.emoji}</span>
            <strong>{fact.big}</strong>
            <span>{fact.small}</span>
          </li>
        ))}
      </ul>

      {/* Why Learnda works this way */}
      <section className="ab-section" aria-labelledby="ab-why">
        <div className="ab-section__head">
          <h2 id="ab-why">How Learnda works</h2>
          <p>Five little secrets. Tap a card to see what it means for grown-ups.</p>
        </div>
        <ol className="ab-flips">
          {CARDS.map((card) => <FlipCard key={card.id} card={card} />)}
        </ol>
      </section>

      {/* The big dream */}
      <section className="ab-dream" aria-labelledby="ab-dream">
        <span className="ab-dream__stars" aria-hidden="true">★ ✦ ★</span>
        <h2 id="ab-dream">Our big dream</h2>
        <p className="ab-dream__line">Make learning simple, fun and easy to reach for every child.</p>
        <ul className="ab-values" aria-label="What we care about">
          {VALUES.map((value) => (
            <li key={value.text}><span aria-hidden="true">{value.emoji}</span>{value.text}</li>
          ))}
        </ul>
      </section>

      <section className="related-page-links" aria-label="Explore more">
        <RelatedPageLink to="/team" icon="join" title="Meet the team" description="The busy bees who build Learnda." />
        <RelatedPageLink to="/roadmap" icon="roadmap" title="Our adventure map" description="See where Learnda is flying next." />
        <RelatedPageLink to="/contribute" icon="support" title="Support the mission" description="Every bit of help makes Learnda grow." />
      </section>
    </div>
  );
}
