import test from 'node:test';
import assert from 'node:assert/strict';
import { summarise, scoreAfter, findSwaps, levelOf } from '../js/trolley.js';
const make = (code, n, o = {}) => ({ code, name: code, isDrink: false, additives: [], allergens: [], traces: [], alcohol: 0, ingredients: 'x', categories: [], n, ...o });
const good = make('good', { fat: 0, sat: 0, sugars: 0, salt: 0 }), bad = make('bad', { fat: 30, sat: 10, sugars: 56, salt: .1 }, { nova: 4 }); // 100% and 16%
test('trolley score is an average by pack', () => {
  assert.equal(summarise([{ product: good, qty: 1 }, { product: bad, qty: 1 }]).score, 58);
  const t = summarise([{ product: good, qty: 3 }, { product: bad, qty: 1 }, { product: make('?', {}), qty: 2 }]);
  assert.deepEqual([t.score, t.total, t.counted, t.level, t.worst.length], [79, 6, 4, 'green', 1]);
  assert.equal(scoreAfter(t, [{ code: 'bad', score: 80 }]), 95);
  assert.equal(summarise([]).score, null); assert.equal(levelOf(null), 'none');
});
test('avoid list items are flagged, not scored', () => {
  const t = summarise([{ product: { ...good, allergens: ['milk'] }, qty: 1 }], ['milk']);
  assert.equal(t.score, null); assert.equal(t.blocked.length, 1);
});
test('swaps', () => {
  const cats = ['snacks', 'biscuits', 'oat-biscuits', 'sauces', 'soy-sauces', 'tomato-sauces'];
  const data = { cats, items: [
    ['1', 'Oaty', 'A', 60, 0, [0, 1, 2], [], [], []], ['2', 'Oaty light', 'B', 80, 0, [0, 1, 2], [0], ['milk'], []], ['3', 'Crisp', 'C', 95, 0, [0], [], [], []],
    ['4', 'Oat shake', 'D', 90, 1, [1, 2], [], [], []], ['5', 'Oaty', 'E', 58, 0, [1, 2], [], [], []], ['6', 'Passata', 'F', 100, 0, [3, 5], [], [], []], ['7', 'Seedy', 'G', 70, 0, [1, 2], [], [], ['milk']]] };
  const p = make('0', {}, { categories: ['snacks', 'biscuits', 'oat-biscuits'] }), codes = (s, a, q = p) => findSwaps(q, s, data, a).map(x => x.code);
  assert.deepEqual(codes(30), ['2', '7', '1'], 'never a broad match, a drink or a repeated name');
  assert.deepEqual(codes(65), ['2']); assert.deepEqual(codes(75), []);
  assert.deepEqual(codes(30, ['milk']), ['1'], 'avoid list and traces respected');
  assert.deepEqual(codes(40, [], make('9', {}, { categories: ['sauces', 'soy-sauces'] })), [], 'soy sauce is not swapped for passata');
  assert.deepEqual(findSwaps({ ...p, categories: undefined }, 30, data), []);
});
