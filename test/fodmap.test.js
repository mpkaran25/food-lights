import test from 'node:test';
import assert from 'node:assert/strict';
import { fodmap, parseItems } from '../js/fodmap.js';
import { toProduct } from '../js/openfoodfacts.js';
const lv = (ingredients, o = {}) => fodmap({ ingredients, additives: [], ...o }).level;
test('high', () => {
  for (const t of ['Wheat flour, water, salt', 'Tomatoes, oil, water, salt, sugar, garlic powder', 'Whole milk', 'Rice, sugar, oil, salt, inulin', 'Sugar, water, starch, oil, sweetener: E420', 'Chickpeas, water', 'Oats, honey', 'Water, tomato, garlic sauce', 'Red kidney beans, water', 'Soya milk (water, soya beans)'])
    assert.equal(lv(t), 'red', t);
  assert.equal(lv('', { additives: ['e967'] }), 'red');
});
test('low', () => {
  for (const t of ['Potatoes, sunflower oil, salt', 'Rice', 'Coconut milk, water', 'Tomatoes, garlic oil, salt', 'Buckwheat, salt', 'Sugar, cocoa beans, cocoa butter, soya lecithin', 'Green beans, water', 'Wheat starch, sugar', 'Maize. May contain wheat and milk'])
    assert.equal(lv(t), 'green', t);
  assert.equal(lv('', { water: true }), 'green');
  assert.equal(lv('Milk, lactase', { labels: ['no-lactose'] }), 'green');
});
test('small amounts, hidden sources and unknowns', () => {
  assert.equal(lv('Sugar, palm oil, hazelnuts 13%, cocoa, skimmed milk powder 8.7%'), 'amber');
  assert.equal(lv('Milk, salt', { agedCheese: true }), 'amber');
  assert.equal(lv('Rice, salt, spices'), 'amber');
  assert.equal(lv(''), 'none');
  assert.equal(lv('Weizenmehl', { english: false }), 'none');
  assert.equal(lv('x', { english: false, items: [['rice', 90], ['', 2]] }), 'none', 'untranslated ingredient is never low');
  assert.equal(lv('x', { english: false, items: [['rice', 90], ['garlic', 1], ['', 2]] }), 'red');
});
test('parsing', () => {
  assert.deepEqual(parseItems('Milk (13%), salt 1.5%.'), [['Milk', 13], ['salt', 1.5]]);
  assert.deepEqual(toProduct('1', { ingredients: [{ id: 'en:wheat-flour', percent_estimate: 60, ingredients: [{ id: 'fr:x' }] }] }).items, [['wheat flour', 60], ['', undefined]]);
});
test('real-record traps', () => {
  assert.equal(lv('Milk chocolate, sugar, peanuts'), 'amber');
  assert.equal(lv('Water, oats 10%'), 'amber');
  const cola = toProduct('1', { lang: 'en', ingredients_text: 'Agua, azúcar', ingredients: [{ id: 'en:Agua', is_in_taxonomy: 0 }, { id: 'en:azúcar', is_in_taxonomy: 0 }] });
  assert.equal(cola.english, false); assert.equal(fodmap(cola).level, 'none');
});
