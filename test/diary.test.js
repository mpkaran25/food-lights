import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWeight, parseHeight, dailyUse, exerciseKcal, dayTotals, dayKey, shiftDay, EXERCISES } from '../js/diary.js';
test('weights and heights in UK and metric units', () => {
  assert.deepEqual(['72', '72 kg', '72,5', '11st 4', '11 stone', '160lb', '11st 4lb'].map(parseWeight), [72, 72, 72.5, 71.7, 69.9, 72.6, 71.7]);
  assert.deepEqual(['5', '900', 'abc', ''].map(parseWeight), [null, null, null, null]);
  assert.deepEqual(['170', '170cm', '1.7', '1.70 m', '5ft 7', "5'7\"", '5’ 7”', '6 ft'].map(parseHeight), [170, 170, 170, 170, 170, 170, 170, 183]);
  assert.deepEqual(['17', '400', ''].map(parseHeight), [null, null, null]);
});
test('energy used', () => {
  assert.equal(dailyUse({ kg: 70, cm: 175, age: 30, sex: 'm', activity: 'low' }), 1979); // 1648.75 x 1.2
  assert.equal(dailyUse({ kg: 60, cm: 165, age: 40, sex: 'f', activity: 'low' }), 1524); // 1270.25 x 1.2
  assert.equal(dailyUse(null), 2000);
  assert.equal(exerciseKcal(9, 30, 70), 280, 'resting energy is not counted twice');
  assert.ok(EXERCISES.every(e => e[2] > 1 && e[2] < 15));
});
test('day totals', () => {
  const t = dayTotals({ food: [{ kcal: 500 }, { kcal: 700 }], exercise: [{ kcal: 200 }] }, null);
  assert.deepEqual([t.eaten, t.exercise, t.used, t.balance], [1200, 200, 2200, -1000]);
  assert.equal(dayTotals(undefined, null).eaten, 0);
});
test('days', () => {
  assert.equal(dayKey(new Date(2027, 0, 1, 23, 59)), '2027-01-01');
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31'); assert.equal(shiftDay('2027-03-27', 1), '2027-03-28'); assert.equal(shiftDay('2027-03-28', 1), '2027-03-29');
});
