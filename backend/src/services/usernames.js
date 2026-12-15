// services/usernames.js
//
// Short usernames made from a learner's own name. The username is their
// Learnda ID: easy to say, easy to spell, about five characters.
//
// Every name gives a fixed list of ideas in three styles:
//   names    letters only: "kofi", or two names joined, "kwabo" (Kwame Boateng)
//   words    a bit of the name and a small happy word: "amasky"
//   numbers  a bit of the name and one or two numbers: "ama27"
// Learners type their own username first (usernameProblem checks it); these
// ideas are offered when the ones they try are taken.

const MIN = 4;
const MAX = 6;

const WORDS = ['sun', 'sky', 'joy', 'bee', 'fox', 'gem', 'zip', 'pop', 'zen', 'hop', 'pal', 'max', 'jet', 'ray', 'win', 'fly'];
// No 0 or 1: they look like the letters o and l.
const DIGITS = ['2', '3', '4', '5', '6', '7', '8', '9'];
// Joining pieces of names can spell something unkind by accident.
const UNKIND = /ass|arse|anus|boob|butt|coc|cok|cum|damn|dic|dik|dumb|fag|fat|fuc|fuk|gay|etwe|homo|kil|kote|nig|nud|pee|pis|poo|porn|pus|rap|sex|shi|slut|suc|suk|tit|twa|ugly|wank|whor/;

const VOWEL = /[aeiou]/;

/** Plain lower-case ASCII for a name part, e.g. "Ɛfua" -> "efua". */
function asciiWord(word) {
  return String(word || '')
    .replace(/[Ɛɛ]/g, 'e').replace(/[Ɔɔ]/g, 'o').replace(/[Ŋŋ]/g, 'n')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z]/g, '');
}

const nameParts = (fullName) => String(fullName || '').trim().split(/\s+/).map(asciiWord).filter((part) => part.length >= 2);

/** Can a child read it aloud? No double letter at the join, no hard clusters. */
function soundsRight(left, right) {
  const word = left + right;
  return left.at(-1) !== right[0]
    && VOWEL.test(left.at(-1)) !== VOWEL.test(right[0])
    && !/[^aeiou]{3}|[aeiou]{3}/.test(word)
    && !/[^aeiou]{2}$/.test(word);
}

/** The start of a name that joins well: up to three letters, ending in a vowel if it can. */
function stem(name) {
  const three = name.slice(0, 3);
  if (three.length < 3 || VOWEL.test(three[2])) return three;
  return VOWEL.test(three[1]) ? three.slice(0, 2) : three;
}

/** Every username this name can have, grouped by style. Always the same for a name. */
function usernameIdeas(fullName) {
  const parts = nameParts(fullName);
  if (!parts.length) parts.push('star');
  const [first, ...others] = parts;

  const names = [];
  if (first.length >= MIN && first.length <= MAX) names.push(first);
  for (const other of others) {
    for (const [a, b] of [[3, 2], [2, 3], [4, 2], [3, 3]]) {
      const left = first.slice(0, a);
      const right = other.slice(0, b);
      if (left.length === a && right.length === b && soundsRight(left, right)) names.push(left + right);
    }
  }

  const words = WORDS.filter((word) => word[0] !== stem(first).at(-1)).map((word) => stem(first) + word);

  const three = first.slice(0, 3);
  const pairs = DIGITS.flatMap((a) => DIGITS.map((b) => a + b));
  const numbers = pairs.map((pair) => three + pair);
  if (first.length === 4) numbers.unshift(...DIGITS.map((digit) => first + digit));
  // Only used when a very common name has run out of the short ones.
  const spare = pairs.flatMap((pair) => DIGITS.map((digit) => three + pair + digit));

  const tidy = (list) => [...new Set(list)].filter((name) => name.length >= MIN && name.length <= MAX && !UNKIND.test(name));
  return {
    names: tidy(names),
    words: tidy(words),
    // A child's own name is never unkind, so numbers are always available.
    numbers: [...new Set(numbers)].filter((name) => name.length >= MIN),
    spare: [...new Set(spare)],
  };
}

/** True if `username` is one of the ideas for this name. */
function isIdeaFor(fullName, username) {
  return Object.values(usernameIdeas(fullName)).some((list) => list.includes(username));
}

const TYPED_MAX = 10;
// Plain rude words. Shorter pieces would block real names (Fatima, Kassim).
const RUDE = /asshole|bastard|bitch|boob|cock|cunt|dick|etwe|fuck|fuk|kote|kwasia|nigg|nude|penis|porn|pussy|rape|sexy|shit|slut|vagina|whore/;
const RESERVED = /^(?:admin|learnda|teacher|support|staff|parent|student)[0-9]*$/;

/** Why a typed username cannot be used, or null. A child's own name is always fine. */
function usernameProblem(username, fullName = '') {
  if (isIdeaFor(fullName, username)) return null;
  if (username.length < MIN || username.length > TYPED_MAX) return `Use ${MIN} to ${TYPED_MAX} letters or numbers.`;
  if (!/^[a-z]{2,}[0-9]{0,4}$/.test(username)) return 'Start with letters. Numbers go at the end, like ama27.';
  const rude = username.match(RUDE)?.[0];
  if (RESERVED.test(username) || (rude && !nameParts(fullName).some((part) => part.includes(rude)))) return 'That one is not allowed. Try another!';
  return null;
}

module.exports = { asciiWord, usernameIdeas, isIdeaFor, usernameProblem };
