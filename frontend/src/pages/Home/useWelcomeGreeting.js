import { useEffect, useState } from 'react';

// "Welcome" in Twi first, then English, French and other languages spoken in Ghana.
export const WELCOME_GREETINGS = [
  { text: 'Akwaaba!', lang: 'tw', language: 'Twi' },
  { text: 'Welcome!', lang: 'en', language: 'English' },
  { text: 'Woezɔ!', lang: 'ee', language: 'Ewe' },
  { text: 'Bienvenue !', lang: 'fr', language: 'French' },
  { text: 'Maraba!', lang: 'dag', language: 'Dagbani' },
  { text: 'Barka da zuwa!', lang: 'ha', language: 'Hausa' },
];

const ROTATE_MS = 2600;

// Cycles through the greetings; stays on Akwaaba when the reader prefers reduced motion.
export default function useWelcomeGreeting() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % WELCOME_GREETINGS.length);
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, []);

  return WELCOME_GREETINGS[index];
}
