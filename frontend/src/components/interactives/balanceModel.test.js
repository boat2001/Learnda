import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSide, makePuzzle, startState, take, status, share, sideText, balancePuzzles, starsForMoves, guessOptions } from './balanceModel.js';

test('reads sides of an equation', () => {
  assert.deepEqual(parseSide('2x + 3'), { b: 2, s: 3 });
  assert.deepEqual(parseSide('x'), { b: 1, s: 0 });
  assert.deepEqual(parseSide('11'), { b: 0, s: 11 });
  assert.deepEqual(parseSide('3x+2+x'), { b: 4, s: 2 });
  assert.equal(parseSide('2x - 3'), null);
  assert.equal(parseSide(''), null);
});

test('works out the hidden x and refuses puzzles that cannot be played', () => {
  assert.equal(makePuzzle({ left: '2x + 3', right: '11' }).x, 4);
  assert.equal(makePuzzle({ left: '5x + 2', right: '3x + 10' }).x, 4);
  assert.equal(makePuzzle({ left: '2x', right: '7' }), null); // not whole
  assert.equal(makePuzzle({ left: 'x + 9', right: '4' }), null); // negative
  assert.equal(makePuzzle({ left: '3', right: '3' }), null); // no box
  assert.equal(makePuzzle({ left: 'x', right: '30' }), null); // too many stones
});

test('solving 2x + 3 = 11 by keeping the scale level', () => {
  let s = startState(makePuzzle({ left: '2x + 3', right: '11' }));
  assert.equal(status(s), 'level');
  let move = take(s, 'L', 'stone');
  assert.equal(move.wrong, false);
  s = move.state;
  assert.equal(status(s), 'tipped');
  // Taking from the lighter side again tips it further.
  assert.equal(take(s, 'L', 'stone').wrong, true);
  s = take(s, 'R', 'stone').state;
  for (let i = 0; i < 2; i += 1) { s = take(s, 'L', 'stone').state; s = take(s, 'R', 'stone').state; }
  assert.equal(status(s), 'share');
  assert.equal(sideText(s.L), '2x');
  s = share(s);
  assert.equal(status(s), 'solved');
  assert.deepEqual(s.R, { b: 0, s: 4 });
});

test('boxes come off only in pairs across the pans', () => {
  let s = startState(makePuzzle({ left: '5x + 2', right: '3x + 10' }));
  assert.equal(take(startState(makePuzzle({ left: 'x + 3', right: '7' })), 'L', 'box').moved, false);
  for (let i = 0; i < 3; i += 1) { s = take(s, 'L', 'box').state; s = take(s, 'R', 'box').state; }
  assert.equal(sideText(s.L), '2x + 2');
  assert.equal(sideText(s.R), '10');
});

test('a scale that cannot be levelled again is stuck', () => {
  let s = startState(makePuzzle({ left: 'x + 3', right: '7' }));
  for (let i = 0; i < 7; i += 1) s = take(s, 'R', 'stone').state;
  for (let i = 0; i < 3; i += 1) s = take(s, 'L', 'stone').state;
  assert.equal(status(s), 'stuck');
});

test('a lesson page with puzzles, stars and guesses', () => {
  assert.equal(balancePuzzles({ type: 'balance', puzzles: [{ left: 'x + 3', right: '7' }, { left: 'x', right: '2x' }] }).length, 1);
  assert.equal(balancePuzzles({ type: 'other' }).length, 0);
  assert.deepEqual([starsForMoves(0), starsForMoves(2), starsForMoves(5)], [3, 2, 1]);
  assert.deepEqual(guessOptions(true, 4, 2), [3, 4, 5, 8]);
  assert.deepEqual(guessOptions([5, 4, 3], 4, 1), [3, 4, 5]);
  assert.equal(guessOptions([1, 2], 4, 1), null);
});
