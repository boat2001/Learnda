import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSubParts } from './mathText.js';

test('puts each lettered part on its own line', () => {
  assert.deepEqual(
    splitSubParts('A visitor asks the way. (a) Write what you would say. (b) State two things you would do.'),
    ['A visitor asks the way.', '(a) Write what you would say.', '(b) State two things you would do.'],
  );
});

test('handles roman numerals and parts with no lead-in', () => {
  assert.deepEqual(splitSubParts('(i) Name it. (ii) Explain it.'), ['(i) Name it.', '(ii) Explain it.']);
});

test('leaves text alone without at least two parts in order', () => {
  assert.deepEqual(splitSubParts('Only (a) one part here.'), ['Only (a) one part here.']);
  assert.deepEqual(splitSubParts('f(a) = 2 and f(b) = 3'), ['f(a) = 2 and f(b) = 3']);
  assert.deepEqual(splitSubParts('$5 and (b) first, (a) later'), ['$5 and (b) first, (a) later']);
});
