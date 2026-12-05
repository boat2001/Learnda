const engine = require('../engine');

const mc = { type: 'multiple_choice', answer: 'omniscient', options: ['omniscient', 'omnipotent', 'omnipresent', 'eternal'] };
const short = (answer) => ({ type: 'short_answer', answer, options: [] });

describe('answer checking', () => {
  it('matches multiple choice and true/false exactly, ignoring case and spacing', () => {
    expect(engine.isCorrect(mc, ' Omniscient ')).toBe(true);
    expect(engine.isCorrect(mc, 'omnipotent')).toBe(false);
    expect(engine.isCorrect({ type: 'true_false', answer: 'True' }, 'true')).toBe(true);
    expect(engine.isCorrect({ type: 'true_false', answer: 'True' }, 'False')).toBe(false);
  });

  it('treats a missing answer as wrong', () => {
    expect(engine.isCorrect(short('Holy'), '')).toBe(false);
    expect(engine.isCorrect(short('Holy'), null)).toBe(false);
  });

  it('accepts bracketed alternatives and abbreviations', () => {
    expect(engine.isCorrect(short('Mason (or carpenter, architect, electrician)'), 'carpenter')).toBe(true);
    expect(engine.isCorrect(short('Mason (or carpenter, architect, electrician)'), 'mason')).toBe(true);
    expect(engine.isCorrect(short('Oral rehydration solution (ORS)'), 'ORS')).toBe(true);
    expect(engine.isCorrect(short('Palm kernel oil (or palm oil, shea butter)'), 'shea butter')).toBe(true);
    expect(engine.isCorrect(short('Mason (or carpenter)'), 'teacher')).toBe(false);
  });

  it('ignores accents, Arabic vowel marks and leading articles', () => {
    expect(engine.isCorrect(short('Fraîche'), 'fraiche')).toBe(true);
    expect(engine.isCorrect(short('الوَطَنُ'), 'الوطن')).toBe(true);
    expect(engine.isCorrect(short('Le lit'), 'lit')).toBe(true);
    expect(engine.isCorrect(short('A basket of oranges'), 'basket of oranges')).toBe(true);
  });

  it('compares numbers by value and lets units be left off', () => {
    expect(engine.isCorrect(short('53 cm'), '53')).toBe(true);
    expect(engine.isCorrect(short('53 cm'), '53 cm')).toBe(true);
    expect(engine.isCorrect(short('45°'), '45')).toBe(true);
    expect(engine.isCorrect(short('1,024'), '1024')).toBe(true);
    expect(engine.isCorrect(short('20%'), '20')).toBe(true);
    expect(engine.isCorrect(short('53 cm'), '54')).toBe(false);
    expect(engine.isCorrect(short('$x = 5$'), '5')).toBe(true);
  });

  it('forgives small typos on longer words only', () => {
    expect(engine.isCorrect(short('Transpiration'), 'transpiraton')).toBe(true);
    expect(engine.isCorrect(short('drought'), 'drougt')).toBe(true);
    expect(engine.isCorrect(short('Ga'), 'Ewe')).toBe(false);
    expect(engine.isCorrect(short('Ga'), 'Ge')).toBe(false);
    expect(engine.isCorrect(short('Malleable'), 'brittle')).toBe(false);
  });

  it('marks short answers too long to type as unplayable', () => {
    expect(engine.isPlayable(short('Liquefied petroleum gas'))).toBe(true);
    expect(engine.isPlayable(short('He pushes the canoe backwards as he jumps forward'))).toBe(false);
    expect(engine.isPlayable(short('Mason (or carpenter, architect, electrician, plumber, painter)'))).toBe(true);
    expect(engine.isPlayable(mc)).toBe(true);
  });
});

describe('scoring', () => {
  it('rewards speed on top of the base points', () => {
    const instant = engine.scoreAnswer({ round: 'speed', correct: true, elapsedMs: 0, timeLimitSeconds: 10 });
    const halfway = engine.scoreAnswer({ round: 'speed', correct: true, elapsedMs: 5000, timeLimitSeconds: 10 });
    const last = engine.scoreAnswer({ round: 'speed', correct: true, elapsedMs: 10000, timeLimitSeconds: 10 });
    expect(instant.points).toBe(150);
    expect(halfway.points).toBe(100);
    expect(last.points).toBe(50);
  });

  it('charges a wrong true/false call but not an unanswered one', () => {
    expect(engine.scoreAnswer({ round: 'true_false', correct: false, elapsedMs: 2000, timeLimitSeconds: 10 }).points).toBe(-50);
    expect(engine.scoreAnswer({ round: 'true_false', correct: false, answered: false, elapsedMs: 10000, timeLimitSeconds: 10 }))
      .toMatchObject({ points: 0, timedOut: true });
    expect(engine.scoreAnswer({ round: 'general', correct: false, elapsedMs: 2000, timeLimitSeconds: 10 }).points).toBe(0);
  });

  it('gives nothing for a correct answer that arrives after the grace period', () => {
    const late = engine.scoreAnswer({ round: 'general', correct: true, elapsedMs: 10000 + engine.GRACE_MS + 1, timeLimitSeconds: 10 });
    expect(late).toMatchObject({ points: 0, correct: false, timedOut: true, streak: 0 });
    const justInside = engine.scoreAnswer({ round: 'general', correct: true, elapsedMs: 10000 + engine.GRACE_MS, timeLimitSeconds: 10 });
    expect(justInside).toMatchObject({ correct: true, points: 100 });
  });

  it('adds a capped streak bonus from the third correct answer in a row', () => {
    const bonus = (streakBefore) => engine.scoreAnswer({ round: 'general', correct: true, elapsedMs: 15000, timeLimitSeconds: 15, streakBefore }).streakBonus;
    expect([0, 1, 2, 3, 6, 20].map(bonus)).toEqual([0, 0, 10, 20, 50, 50]);
    expect(engine.scoreAnswer({ round: 'general', correct: false, elapsedMs: 0, timeLimitSeconds: 15, streakBefore: 5 }).streak).toBe(0);
  });

  it('awards capped XP with a Daily Challenge bonus', () => {
    expect(engine.xpForMatch({ score: 0, mode: 'training' })).toBe(10);
    expect(engine.xpForMatch({ score: 500, mode: 'training' })).toBe(30);
    expect(engine.xpForMatch({ score: 5000, mode: 'training' })).toBe(60);
    expect(engine.xpForMatch({ score: 5000, mode: 'daily' })).toBe(80);
  });
});

describe('question selection', () => {
  const pool = [];
  ['general', 'speed', 'true_false', 'problem'].forEach((round) => {
    for (let i = 0; i < 12; i += 1) pool.push({ id: `${round}-${i}`, round, k12_topic_id: `topic-${i % 6}` });
  });

  it('is deterministic for a seed, so a Daily Challenge is the same for a whole class', () => {
    expect(engine.pickItems(pool, { seed: 'daily:2026-11-24:JHS1' })).toEqual(engine.pickItems(pool, { seed: 'daily:2026-11-24:JHS1' }));
    expect(engine.pickItems(pool, { seed: 'daily:2026-11-24:JHS1' })).not.toEqual(engine.pickItems(pool, { seed: 'daily:2026-11-25:JHS1' }));
  });

  it('spreads a mixed match across rounds without repeats', () => {
    const ids = engine.pickItems(pool, { seed: 'mixed' });
    expect(ids).toHaveLength(engine.MATCH_LENGTH);
    expect(new Set(ids).size).toBe(ids.length);
    const rounds = ids.map((id) => id.split('-')[0]);
    for (const [round, wanted] of Object.entries(engine.MIXED_PLAN)) {
      expect(rounds.filter((r) => r === round)).toHaveLength(wanted);
    }
  });

  it('keeps a single-round match to that round and tops up a short mixed pool', () => {
    expect(engine.pickItems(pool, { round: 'speed', seed: 's' }).every((id) => id.startsWith('speed-'))).toBe(true);
    const onlyGeneral = pool.filter((item) => item.round === 'general');
    expect(engine.pickItems(onlyGeneral, { seed: 'g' })).toHaveLength(engine.MATCH_LENGTH);
    expect(engine.pickItems(onlyGeneral.slice(0, 4), { seed: 'g' })).toHaveLength(4);
  });

  it('shuffles multiple-choice options stably per match and leaves true/false alone', () => {
    const item = { id: 'i1', ...mc };
    const order = engine.optionOrder(item, 'match-1');
    expect(engine.optionOrder(item, 'match-1')).toEqual(order);
    expect([...order].sort()).toEqual([...mc.options].sort());
    expect(engine.optionOrder({ id: 'i2', type: 'true_false', options: ['True', 'False'] }, 'match-1')).toEqual(['True', 'False']);
  });
});

describe('dates, names and codes', () => {
  it('starts the week on Monday and counts consecutive Daily Challenge days', () => {
    expect(engine.startOfWeek(new Date('2026-11-24T15:00:00Z')).toISOString()).toBe('2026-11-23T00:00:00.000Z');
    expect(engine.startOfWeek(new Date('2026-11-29T23:00:00Z')).toISOString()).toBe('2026-11-23T00:00:00.000Z');
    const today = new Date('2026-11-24T10:00:00Z');
    expect(engine.dailyStreak(['2026-11-24', '2026-11-23', '2026-11-22', '2026-11-20'], today)).toBe(3);
    expect(engine.dailyStreak(['2026-11-23', '2026-11-22'], today)).toBe(2);
    expect(engine.dailyStreak(['2026-11-21'], today)).toBe(0);
  });

  it('shows learners by first name and last initial only', () => {
    expect(engine.publicName('Abena Serwaa Mensah')).toBe('Abena M.');
    expect(engine.publicName('Kofi')).toBe('Kofi');
    expect(engine.publicName('')).toBe('Learner');
  });

  it('makes readable challenge codes and normalizes what learners type', () => {
    const code = engine.challengeCode();
    expect(engine.isChallengeCode(code)).toBe(true);
    expect(engine.normalizeChallengeCode(' ab3-k7q ')).toBe('AB3K7Q');
    expect(engine.isChallengeCode('ABC10O')).toBe(false);
  });
});

describe('Kindergarten gentle scoring', () => {
  it('gives one star per right answer, nothing else', () => {
    expect(engine.isGentleClass('KG1')).toBe(true);
    expect(engine.isGentleClass('B1')).toBe(false);
    const right = engine.scoreAnswer({ round: 'speed', correct: true, elapsedMs: 100, timeLimitSeconds: 10, streakBefore: 4, gentle: true });
    expect(right.points).toBe(1);
    expect(right.speedBonus).toBe(0);
    const wrong = engine.scoreAnswer({ round: 'true_false', correct: false, elapsedMs: 100, timeLimitSeconds: 10, gentle: true });
    expect(wrong.points).toBe(0); // no penalty
    const slow = engine.scoreAnswer({ round: 'general', correct: true, elapsedMs: 60000, timeLimitSeconds: 10, gentle: true });
    expect(slow.points).toBe(1); // play, not a race
  });

  it('earns XP per star', () => {
    expect(engine.xpForMatch({ score: 0, mode: 'training', class_level_code: 'KG2' })).toBe(10);
    expect(engine.xpForMatch({ score: 10, mode: 'daily', class_level_code: 'KG2' })).toBe(40);
  });
});

describe('live finals clock', () => {
  const startsAt = '2026-12-04T16:00:00Z';
  const at = (iso) => engine.livePhase({ startsAt, count: 10, now: new Date(iso) });
  const step = engine.LIVE.questionSeconds + engine.LIVE.revealSeconds;

  it('moves upcoming → lobby → question → reveal → finished', () => {
    expect(at('2026-12-04T15:50:00Z').phase).toBe('upcoming');
    expect(at('2026-12-04T15:59:30Z')).toMatchObject({ phase: 'lobby', remainingMs: 30000 });
    expect(at('2026-12-04T16:00:05Z')).toMatchObject({ phase: 'question', index: 0, elapsedMs: 5000 });
    expect(at(new Date(Date.parse(startsAt) + (engine.LIVE.questionSeconds + 1) * 1000).toISOString())).toMatchObject({ phase: 'reveal', index: 0 });
    expect(at(new Date(Date.parse(startsAt) + step * 1000 + 1000).toISOString())).toMatchObject({ phase: 'question', index: 1 });
    expect(at(new Date(Date.parse(startsAt) + step * 10 * 1000).toISOString()).phase).toBe('finished');
  });

  it('gives Kindergarten longer to answer', () => {
    const kg = engine.livePhase({ startsAt, count: 10, gentle: true, now: new Date(Date.parse(startsAt) + (engine.LIVE.questionSeconds + 1) * 1000) });
    expect(kg).toMatchObject({ phase: 'question', index: 0 });
  });

  it('shows the running final, else the next scheduled one', () => {
    expect(engine.currentLiveStart({ now: new Date('2026-12-04T15:59:00Z') }).toISOString()).toBe('2026-12-04T16:00:00.000Z');
    expect(engine.currentLiveStart({ now: new Date('2026-12-04T16:02:00Z') }).toISOString()).toBe('2026-12-04T16:00:00.000Z');
    expect(engine.currentLiveStart({ now: new Date('2026-12-04T17:00:00Z') }).toISOString()).toBe('2026-12-04T19:00:00.000Z');
    expect(engine.currentLiveStart({ now: new Date('2026-12-04T21:00:00Z') }).toISOString()).toBe('2026-12-05T16:00:00.000Z');
  });
});
