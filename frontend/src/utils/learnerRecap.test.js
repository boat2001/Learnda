import { test } from 'node:test';
import assert from 'node:assert/strict';
import { learnerRecap } from './learnerRecap.js';

test('the supplied register example becomes two learner commitments', () => {
  assert.equal(learnerRecap('Use formal register in official settings and with elders; informal with friends.'),
    'I will use formal register in official settings and with elders. I will use informal register with friends.');
});
test('personalises action clauses and possessives', () => {
  assert.equal(learnerRecap('Vary your voice and keep eye contact.'), 'I will vary my voice and keep eye contact.');
  assert.equal(learnerRecap('Describe experiences in order with time words; give directions with landmarks.'), 'I will describe experiences in order with time words. I will give directions with landmarks.');
});
test('facts stay knowledge statements rather than promises to change a fact', () => {
  assert.equal(learnerRecap('A week has seven days.'), 'I know that a week has seven days.');
  assert.equal(learnerRecap('Adding joins groups.'), 'I know that adding joins groups.');
  assert.equal(learnerRecap('Ghana has sixteen regions.'), 'I know that Ghana has sixteen regions.');
  assert.equal(learnerRecap('Fa nhoma no.'), 'I will remember: Fa nhoma no.');
  assert.equal(learnerRecap('We use water for washing.'), 'I use water for washing.');
  assert.equal(learnerRecap('Plant roots take in water.'), 'I know that plant roots take in water.');
  assert.equal(learnerRecap('Change is part of growing.'), 'I know that change is part of growing.');
  assert.equal(learnerRecap('Play songs are sung during games.'), 'I know that play songs are sung during games.');
});
test('preserves first-person reflections and safety negatives', () => {
  assert.equal(learnerRecap('I can describe a shape.'), 'I can describe a shape.');
  assert.equal(learnerRecap('Do not share your password.'), 'I will not share my password.');
  assert.equal(learnerRecap('Never touch exposed wires.'), 'I will never touch exposed wires.');
  assert.equal(learnerRecap('You can ask for help.'), 'I can ask for help.');
  assert.equal(learnerRecap('Always check your work.'), 'I will always check my work.');
});
