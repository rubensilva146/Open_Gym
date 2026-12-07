import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nutritionOf } from './context.js';
import { shareOf } from './categories.js';

const now = Date.parse('2026-12-07T12:00:00Z');

test('the food diary as daily totals, goals, water and supplements', () => {
  const S = {
    foodLog: {
      a: { d: '2026-12-07', meal: 'breakfast', name: 'Oats', amount: 50, per: { kcal: 380, p: 13, c: 68, f: 6.5 }, _ts: 1 },
      b: { d: '2026-12-07', meal: 'lunch', name: 'Out', quick: true, amount: 0, per: { kcal: 700, p: 40, c: 80, f: 20 }, _ts: 1 },
      old: { d: '2026-11-01', meal: 'lunch', name: 'Old', amount: 100, per: { kcal: 100 }, _ts: 1 },
      gone: { _ts: 2 },
    },
    water: { '2026-12-07': { ml: 1500, _ts: 1 }, '2026-12-06': { ml: 2000, _ts: 1 } },
    nutritionGoals: { kcal: 2400, p: 150 },
    supplements: { c: { name: 'Creatina', dose: '5 g', when: 'post', _ts: 1 }, x: { _ts: 3 } },
    suppLog: { '2026-12-07:c': { d: '2026-12-07', s: 'c', _ts: 1 }, '2026-12-06:c': { d: '2026-12-06', s: 'c', _ts: 1 }, '2026-12-05:c': { _ts: 2 } },
  };
  assert.deepEqual(nutritionOf(S, now), {
    days: [
      { d: '2026-12-06', kcal: 0, p: 0, c: 0, f: 0, foods: 0, water: 2000 },
      { d: '2026-12-07', kcal: 890, p: 47, c: 114, f: 23, foods: 2, water: 1500 },
    ],
    goals: { kcal: 2400, p: 150 },
    supplements: [{ name: 'Creatina', dose: '5 g', when: 'post', daysTaken: 2 }],
  });
});

test('nothing logged, nothing sent; on by default, a switch turns it off', () => {
  assert.equal(nutritionOf({}, now), null);
  assert.equal(shareOf({}).nutrition, true);
  assert.equal(shareOf({ coach: { share: { nutrition: false } } }).nutrition, false);
});
