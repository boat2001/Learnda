// What the progress-bar Bee says as a learner works through a lesson.
//
// Every line has `text` (shown in the bubble, may greet the learner by name)
// and `say` (spoken aloud), including a friendly name when available.
//
// Two voices: `young` for Kindergarten and Primary, `older` for JHS and SHS.

const line = (text, say = text) => ({ text, say });
const spokenName = (name) => {
  const first = String(name || '').trim().split(/\s+/)[0];
  return /^[A-Za-z][A-Za-z'-]{0,24}$/.test(first) ? first : 'my dear';
};
const withName = (name, greeting, rest) => line(`${greeting}, ${spokenName(name)}! ${rest}`);

const LINES = {
  young: {
    start: [
      (n) => withName(n, 'Hello', "I'm Learnda Bee, and I'll learn with you today. Let's go!"),
      (n) => withName(n, 'Hi', "I'm Learnda Bee, and I'm so happy you're here. We'll do this together!"),
    ],
    resume: [(n) => withName(n, 'Welcome back', "Let's carry on from where we stopped.")],
    readFirst: [line('Let’s read together! Tap “Read to me” and I’ll read it out loud.')],
    read: [line('On to the next part. You’re doing great!'), line('Keep reading, little star!'), line('Ooh, this part is fun. Let’s see!')],
    halfway: [line('Halfway there! Buzz buzz, keep going!')],
    checkFirst: [line('Question time! Tap “Read to me” and I’ll read it with you.')],
    check: [line('Here’s another one. I believe in you!'), line('Take your time. You can do it!')],
    play: [line('Puzzle time! Tap the stones and keep the scale level.'), line('Let’s play! Can you keep it balanced?')],
    checkChoice: [line('Ready? Pick the answer you think is right.')],
    checkTrueFalse: [line('True or false? You decide!')],
    checkTyped: [line('Type your answer in the box. You can do it!')],
    retry: [line('Oops! That’s okay. Try another one!'), line('Almost! Have one more go.')],
    missed: [line('That’s okay! Now you know the answer. That’s learning!'), line('Don’t give up! Every mistake helps you grow.')],
    words: [line('Let’s play with the key words!')],
    recap: [line('Nearly done! Let’s remember what we learnt.')],
    activity: [line('Let’s play and learn!'), line('This one’s fun. Let’s do it together!')],
    finish: [(n) => line(n ? `You did it, ${n}! I’m so proud of you! 🎉` : 'You did it! I’m so proud of you! 🎉', 'You did it! I’m so proud of you!')],
    idle: [line('Hey, are you still there? I’m waiting for you!'), line('Take your time. Tap the big button when you’re ready.')],
    idleCheck: [line('Not sure? Peek at the reading. It’s just below!')],
    idleLong: [line('I miss you! Let’s keep going together.')],
    poke: [line('Buzz! I’m right here with you.'), line('You’re doing so well!'), line('Learning is fun with you!'), line('Hee hee, that tickles!')],
    // Practice: one go at each question, then a score.
    practiceStart: [
      (n) => withName(n, 'Hello', 'Quiz time! Read each question, then pick your answer. I’ll cheer you on!'),
      (n) => withName(n, 'Hi', 'Let’s see what you know. Take your time with each one!'),
    ],
    practiceFinish: [(n) => line(n ? `All done, ${n}! Let’s see your score! 🎉` : 'All done! Let’s see your score! 🎉', 'All done! Let’s see your score!')],
    practiceIdleCheck: [line('Not sure? Read it again slowly. Tap “Read to me” if you like.')],
    practiceHalfway: [line('Halfway there! Buzz buzz, keep going!')],
  },
  older: {
    start: [
      (n) => withName(n, 'Hey', "I'm Learnda Bee. I'll be with you all the way through this lesson."),
      (n) => withName(n, 'Hi', "I'm Learnda Bee. Ready? Let's take it one step at a time."),
    ],
    resume: [(n) => withName(n, 'Welcome back', "Let's pick up right where you stopped.")],
    readFirst: [line('Read it through first. Tap “Read to me” if you’d like to listen.')],
    read: [line("You’re making good progress! Shall we try the next part?"), line('Keep going. You’re building it up.'), line('Nice and steady. On we go.')],
    halfway: [line('Halfway through. Keep that focus!')],
    checkFirst: [line('Time to test yourself. No rush. Tap “Read to me” to hear it.')],
    check: [line('Next question. You’ve got this.'), line('No rush. Think it through.')],
    play: [line('Hands-on time. Keep the scale level and the answer falls out.'), line('Your turn to try it. Whatever you take from one side, take from the other.')],
    checkChoice: [line('Take a look at the question. Which answer feels right to you?')],
    checkTrueFalse: [line('True or false. Trust your thinking.')],
    checkTyped: [line('Type your answer. Check your spelling before you press Check.')],
    retry: [line('Not that one. Have another look.'), line('Close. Rethink it and try again.')],
    missed: [line('Now you know it. That counts.'), line('Mistakes are part of learning. Never give up!')],
    words: [line("Let’s look at the key words together. Which ones do you remember?")],
    recap: [line('Almost done. Quick look back at the big ideas.')],
    activity: [line('Let’s try this one.')],
    finish: [(n) => line(n ? `Lesson complete, ${n}! Proud of you. 🎉` : 'Lesson complete! Proud of you. 🎉', 'Lesson complete! Proud of you.')],
    idle: [line('Hey, are you still with me? Carry on when you’re ready.'), line('Take a moment if you need it. I’ll wait.')],
    idleCheck: [line('Stuck? Peek at the reading below the answers.')],
    idleLong: [line('Don’t stop now. You’re closer than you think!')],
    poke: [line('I’m here with you.'), line('You’re doing really well.'), line('One step at a time.'), line('Keep going, you’ve got this!')],
    practiceStart: [
      (n) => withName(n, 'Hey', 'One go at each question, and you see the answer straight away.'),
      (n) => withName(n, 'Hi', 'Let’s see what you know. Read each one carefully.'),
    ],
    practiceFinish: [(n) => line(n ? `Done, ${n}! Let’s see how you did. 🎉` : 'Done! Let’s see how you did. 🎉', 'Done! Let’s see how you did.')],
    practiceIdleCheck: [line('Stuck? Rule out the answers you know are wrong.')],
    practiceHalfway: [line('Halfway through. Keep that focus!')],
  },
};

/** A line for `moment`, varied by `seed` so repeats don't sound the same. */
export function beeLine(level, moment, seed = 0, name = '') {
  const set = LINES[level === 'kg' || level === 'primary' ? 'young' : 'older'];
  const pool = set[moment] || set.poke;
  const pick = pool[Math.abs(seed) % pool.length];
  return typeof pick === 'function' ? pick(name) : pick;
}
