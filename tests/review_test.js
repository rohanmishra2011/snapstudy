// The days flashcards come back. Run with: node tests/review_test.js
const assert = require('assert');
const R = require('../frontend/js/review.js');

// known every time: 1, 3, 7, 16 days, then every 16 days
let c = {}, today = '2026-12-28';
for (const gap of [1, 3, 7, 16, 16]) {
  R.mark(c, true, today);
  assert.equal(c.due, R.later(today, gap));
  assert.ok(!R.isDue(c, R.later(c.due, -1)) && R.isDue(c, c.due));
  today = c.due;
}
// a missed card comes back the next day, and its gaps start again
R.mark(c, false, today);
assert.equal(c.due, R.later(today, 1));
R.mark(c, true, today);                       // "Got it" later the same day doesn't push it away
assert.equal(c.due, R.later(today, 1));
today = c.due;
R.mark(c, true, today);
assert.equal(c.due, R.later(today, 1));
R.mark(c, true, R.later(today, 1));
assert.equal(c.due, R.later(today, 4));
// known, then missed again on the same day: back tomorrow
c = R.mark(R.mark({}, true, '2026-12-28'), false, '2026-12-28');
assert.deepEqual([c.due, c.step, c.known], ['2026-12-29', 0, false]);
// looking at a card early leaves its day alone
c = { step: 2, due: '2027-01-05', known: true, on: '2027-01-02' };
assert.equal(R.mark(c, true, '2027-01-03').due, '2027-01-05');
// a late review counts from the day it was done; months and years roll over
assert.equal(R.mark({ step: 1, due: '2026-12-20' }, true, '2026-12-30').due, '2027-01-02');
// cards learnt before this existed are due now; new cards are not
assert.ok(R.isDue({ known: true }) && !R.isDue({}) && !R.isDue({ known: false }));
assert.deepEqual(R.next([{ due: '2027-01-02' }, { due: '2027-01-01' }, { due: '2027-01-01' }, {}], '2026-12-28'), { due: '2027-01-01', count: 2 });
assert.equal(R.when('2026-12-29', '2026-12-28'), 'tomorrow');
console.log('review: all checks passed');
