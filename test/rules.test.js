import test from 'node:test';
import assert from 'node:assert/strict';
import { rate, BANDS, calories, freeFrom, findAllergens } from '../js/rules.js';
import { findAdditives, lookupAdditive } from '../js/additives.js';
import { normalise, expandUpcE } from '../js/barcode.js';
import { toProduct } from '../js/openfoodfacts.js';

const make = (n, o = {}) => ({ code: '1', name: 'x', isDrink: false, additives: [], allergens: [], traces: [], alcohol: 0, ingredients: 'x', ...o, n });
const level = (n, o, a) => rate(make(n, o), a).level;

test('typical foods land where expected', () => {
  assert.equal(level({ fat: 30.9, sat: 10.6, sugars: 56.3, salt: .1 }, { nova: 4 }), 'red', 'chocolate spread');
  assert.equal(level({ fat: 0, sat: 0, sugars: 10.6, salt: 0 }, { isDrink: true, serving: 330, nova: 4, additives: ['e150d', 'e338'] }), 'red', 'cola');
  assert.equal(level({ fat: 0, sat: 0, sugars: 0, salt: 0 }, { isDrink: true, nova: 4, additives: ['e951', 'e950'] }), 'amber', 'diet cola');
  assert.equal(level({ fat: 91, sat: 14, sugars: 0, salt: 0 }, { nova: 2 }), 'amber', 'olive oil');
  assert.equal(level({ fat: 2, sat: .6, sugars: 4.2, salt: .28, fibre: 10 }, { nova: 3 }), 'green', 'wheat biscuits');
  assert.equal(level({ fat: .5, sat: .1, sugars: 65, salt: .03, fibre: 4 }, { nova: 1 }), 'amber', 'raisins');
  assert.equal(level({ fat: 3, sat: 1, sugars: 1, salt: 2 }, { nova: 4, additives: ['e250'] }), 'red', 'ham');
  assert.equal(level({ fat: 0, sat: 0, sugars: 100, salt: 0 }, { nova: 2 }), 'red', 'table sugar');
});
test('limits are inclusive for green and exclusive for red', () => {
  const lv = v => rate(make({ fat: 0, sat: 0, sugars: v, salt: 0 })).nutrients.find(x => x.key === 'sugars').level;
  assert.deepEqual([5, 5.1, 22.5, 22.6].map(lv), ['green', 'amber', 'amber', 'red']);
});
test('missing data is never green', () => {
  assert.equal(level({}, {}), 'none');
  assert.equal(level({ fat: 0, sugars: 0, salt: 0 }), 'none');
  assert.equal(level({ fat: 0, sat: 0, sugars: 0, salt: 0 }, { ingredients: '' }), 'amber');
  assert.equal(level({}, { water: true, ingredients: '' }), 'green');
  assert.equal(level({ sugars: 60 }), 'red', 'one very high value is enough');
});
test('avoid list overrides nutrition', () => {
  const ok = { fat: 0, sat: 0, sugars: 0, salt: 0 };
  assert.equal(rate(make(ok, { allergens: ['milk'] }), ['milk']).verdict, 'Not for you');
  assert.equal(level(ok, { traces: ['milk'] }, ['milk']), 'amber');
  assert.equal(level(ok, { ingredients: 'Rice, whey powder' }, ['milk']), 'red');
  assert.equal(level({}, { water: true, ingredients: '' }, ['milk']), 'green');
  assert.equal(level(ok, { ingredients: '', nova: 1 }, ['milk']), 'none');
  const a = findAllergens(make(ok, { ingredients: 'Coconut milk, cocoa butter. May contain peanuts' }));
  assert.ok(!a.contains.has('milk') && !a.contains.has('peanuts') && a.traces.has('peanuts'));
});
test('ingredient flags', () => {
  const names = t => rate(make({}, { ingredients: t })).watch.map(w => w.name);
  assert.deepEqual(names('partially hydrogenated soybean oil'), ['Partially hydrogenated oil']);
  assert.deepEqual(names('non-hydrogenated sunflower oil'), []);
  assert.deepEqual(names('fully hydrogenated palm oil'), ['Hydrogenated fat', 'Palm oil']);
});
test('additives by number and by name', () => {
  assert.deepEqual(findAdditives('Colour (E150d), INS 621, E 322, preservative: sodium nitrite').sort(), ['e150d', 'e250', 'e322', 'e621']);
  assert.deepEqual(findAdditives('Emulsifier E471 and salt'), ['e471']);
  assert.equal(lookupAdditive('e322i').name, 'Lecithins');
  assert.equal(lookupAdditive('e150d').level, 'amber');
  assert.equal(lookupAdditive('e999').level, 'none');
});
test('barcodes', () => {
  assert.equal(normalise('3017620422003'), '3017620422003');
  assert.equal(normalise('3017620422004'), null);
  assert.equal(normalise('049000006346'), '0049000006346');
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(normalise('04252614', 'UPC-E'), '0042100005264');
});
test('Open Food Facts records', () => {
  const p = toProduct('1', { product_name: 'Cola', quantity: '330 ml', categories_tags: ['en:beverages'], serving_quantity: '330', additives_tags: ['en:e150d'],
    allergens_tags: ['en:milk', 'en:unknown'], ingredients_text: '_Milk_', image_front_small_url: 'javascript:alert(1)', nutriments: { sugars_100g: '10.6', sodium_100g: .04 } });
  assert.equal(p.isDrink, true); assert.equal(p.serving, 330); assert.equal(p.n.sugars, 10.6); assert.equal(p.n.salt, .1);
  assert.deepEqual(p.allergens, ['milk']); assert.equal(p.image, ''); assert.equal(p.ingredients, 'Milk');
  assert.equal(toProduct('1', { categories_tags: ['en:beverages'], quantity: '250 g' }).isDrink, false);
  assert.equal(toProduct('1', {}).n.salt, undefined);
});
test('calories', () => {
  assert.deepEqual(calories(make({ kcal: 539 }, { serving: 15 })), { per100: 539, portion: 15, perPortion: 80.85, guessed: false, daily: 4 });
  assert.equal(calories(make({ kcal: 44 }, { isDrink: true })).perPortion, 110);
  assert.equal(calories(make({ kcal: 500 })).daily, 25);
  assert.equal(calories(make({})), null);
  assert.equal(calories(make({ kcal: 0 }, { serving: 330 })).perPortion, 0);
  assert.equal(Math.round(toProduct('1', { nutriments: { energy_100g: 1000 } }).n.kcal), 239);
});
test('gluten and lactose', () => {
  const f = o => freeFrom(make({}, o)).map(x => x.level).join();
  assert.equal(f({ ingredients: 'Wheat flour, whey' }), 'red,red');
  assert.equal(f({ ingredients: 'Rice, salt' }), 'none,none', 'absence is not a free-from claim');
  assert.equal(f({ ingredients: 'Rice', labels: ['no-gluten', 'no-lactose'] }), 'green,green');
  assert.equal(f({ ingredients: 'Lactose-free milk', labels: ['no-lactose'] }), 'none,green');
  assert.match(freeFrom(make({}, { ingredients: 'Milk', labels: ['no-lactose'] }))[1].why, /not safe for a milk allergy/);
  assert.equal(f({ ingredients: 'Gluten-free oats', labels: ['no-gluten'] }), 'amber,none');
  assert.equal(f({ ingredients: 'Rice. May contain wheat and milk' }), 'amber,amber');
  assert.equal(f({ ingredients: 'Buckwheat, coconut milk' }), 'none,none');
  assert.equal(f({ ingredients: '', water: true }), 'green,green');
  const foreign = { ingredients: 'Weizenmehl', english: false };
  assert.match(freeFrom(make({}, foreign))[0].title, /Can’t tell/);
  assert.equal(level({ fat: 0, sat: 0, sugars: 0, salt: 0 }, foreign, ['gluten']), 'none', 'unreadable list is never green with an avoid list');
  assert.deepEqual(toProduct('1', { labels_tags: ['en:no-gluten', 'en:organic'] }).labels, ['no-gluten']);
});
test('health score', () => {
  const s = (n, o, a) => rate(make(n, o), a).score, ok = { fat: 0, sat: 0, sugars: 0, salt: 0 };
  assert.equal(s(ok), 100);
  assert.equal(s({ ...ok, sugars: 14, fibre: 10 }), 95, 'fibre cannot hide a medium nutrient');
  assert.equal(s({ fat: 30.9, sat: 10.6, sugars: 56.3, salt: .1 }, { nova: 4 }), 16);
  assert.equal(s({ ...ok, sugars: 65 }, { nova: 1 }), 50, 'plain dried fruit stays amber');
  assert.equal(s({}), null); assert.equal(s(ok, { allergens: ['milk'] }, ['milk']), null);
  assert.equal(s(ok, { ingredients: '' }), 74);
  for (const sugars of [0, 6, 30, 60]) for (const sat of [0, 2, 9]) for (const salt of [0, 1, 2, 9]) for (const nova of [1, 3, 4]) for (const fibre of [0, 8]) {
    const r = rate(make({ fat: 0, sat, sugars, salt, fibre }, { nova })), [lo, hi] = BANDS[r.level];
    assert.ok(r.score >= lo && r.score <= hi, `${r.level} ${r.score}`);
  }
});
