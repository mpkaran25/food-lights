// Pure rating logic: no DOM, no network. Everything the verdict depends on is here.
import { lookupAdditive, findAdditives } from './additives.js';

// UK front-of-pack traffic light criteria (Dept of Health / FSA, 2013).
// [green up to, red above] per 100 g/ml, and [red above] for one portion.
export const LIMITS = {
  food:  { fat: [3, 17.5, 21], sat: [1.5, 5, 6], sugars: [5, 22.5, 27], salt: [0.3, 1.5, 1.8] },
  drink: { fat: [1.5, 8.75, 10.5], sat: [0.75, 2.5, 3], sugars: [2.5, 11.25, 13.5], salt: [0.3, 0.75, 0.9] },
};
export const NUTRIENTS = { sugars: 'Sugars', sat: 'Saturated fat', salt: 'Salt', fat: 'Total fat' };
const GLASS_ML = 250;

export const ALLERGENS = {
  gluten: ['Gluten', /\b(wheat|barley|rye|oats?|spelt|kamut|gluten|semolina|malt)\b/i],
  milk: ['Milk', /\b(milk|whey|casein(ate)?|lactose|cream|cheese|butter|buttermilk|yogh?urt|ghee|paneer)\b/i],
  eggs: ['Eggs', /\b(eggs?|albumen)\b/i],
  nuts: ['Tree nuts', /\b(nuts?|almonds?|hazelnuts?|walnuts?|cashews?|pecans?|pistachios?|macadamias?)\b/i],
  peanuts: ['Peanuts', /\b(peanuts?|groundnuts?)\b/i],
  soybeans: ['Soya', /\b(soya?|soybeans?|soyabeans?|tofu)\b/i],
  'sesame-seeds': ['Sesame', /\b(sesame|tahini)\b/i],
  fish: ['Fish', /\b(fish|anchov(y|ies)|tuna|salmon|cod|haddock|mackerel|sardines?)\b/i],
  crustaceans: ['Crustaceans', /\b(crustaceans?|prawns?|shrimps?|crab|lobster)\b/i],
  molluscs: ['Molluscs', /\b(molluscs?|mussels?|oysters?|squid|clams?|scallops?)\b/i],
  celery: ['Celery', /\b(celery|celeriac)\b/i],
  mustard: ['Mustard', /\bmustard\b/i],
  lupin: ['Lupin', /\blupin\b/i],
  'sulphur-dioxide-and-sulphites': ['Sulphites', /\b(sul(ph|f)ites?|sul(ph|f)ur dioxide|metabisul(ph|f)ite|E22[0-8])\b/i],
};

const INGREDIENT_FLAGS = [
  { re: /\bpartially[\s-]hydrogenated\b/i, level: 'red', name: 'Partially hydrogenated oil', why: 'The main source of industrial trans fat, which raises heart disease risk.' },
  { re: /\bhydrogenated\b/i, skip: /\b(partially|non|un)[\s-]?hydrogenated\b/gi, level: 'amber', name: 'Hydrogenated fat', why: 'Heavily processed fat, usually high in saturates.' },
  { re: /\b(glucose[\s-]fructose|fructose[\s-]glucose|high[\s-]fructose corn|corn|glucose|invert(ed)? sugar|golden|rice|agave) syrup\b/i, level: 'amber', name: 'Added sugar syrup', why: 'A form of free sugar. It counts towards your daily limit.' },
  { re: /\bpalm (oil|fat|kernel|olein|stearin)\b/i, level: 'amber', name: 'Palm oil', why: 'High in saturated fat compared with most plant oils.' },
];

const DAILY_KCAL = 2000; // reference intake for an average adult on UK and EU labels

/** Calories per 100 g/ml and per portion, or null when the label data has none. */
export function calories(product) {
  const per100 = product.n.kcal;
  if (!known(per100)) return null;
  const guessed = product.isDrink && !product.serving;
  const portion = product.serving || (product.isDrink ? GLASS_ML : 0);
  const perPortion = portion ? per100 * portion / 100 : undefined;
  return { per100, portion, perPortion, guessed, daily: Math.round((perPortion ?? per100) / DAILY_KCAL * 100) };
}

const known = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function rateNutrient(key, product) {
  const value = product.n[key];
  if (!known(value)) return { key, level: 'none' };
  const [low, high, portionHigh] = LIMITS[product.isDrink ? 'drink' : 'food'][key];
  let level = value > high ? 'red' : value > low ? 'amber' : 'green';
  const guessed = product.isDrink && !product.serving;
  const portion = product.serving || (product.isDrink ? GLASS_ML : 0);
  const perPortion = portion ? value * portion / 100 : undefined;
  // The per-portion test only applies to portions over 100 g or 150 ml.
  const byPortion = level !== 'red' && portion > (product.isDrink ? 150 : 100) && perPortion > portionHigh;
  if (byPortion) level = 'red';
  return { key, level, value, portion, perPortion, byPortion, guessed, high };
}

/** Remove "gluten-free", "coconut milk", "cocoa butter" and similar, which aren't dairy. */
const plantOnly = t => t.replace(/\b(gluten|lactose|dairy|milk)[\s-]free\b/gi, '').replace(/\b(cocoa|cacao|shea|peanut|nut|almond|coconut|oat|soya?|rice) (butter|milk|cream)\b/gi, '$1');

export function findAllergens(product) {
  const [main, ...rest] = plantOnly(product.ingredients || '').split(/\bmay (?:also )?contain\b/i);
  const contains = new Set(product.allergens), traces = new Set(product.traces);
  for (const [id, [, re]] of Object.entries(ALLERGENS)) {
    if (re.test(main)) contains.add(id);
    else if (re.test(rest.join(' '))) traces.add(id);
  }
  for (const id of contains) traces.delete(id);
  return { contains, traces };
}

/** False when nothing on record could reveal an allergen: no ingredients, or a language the word lists can't read. */
const canCheck = p => !!p.water || p.allergens.length > 0 || (!!p.ingredients && p.english !== false);

/** Gluten and lactose status. Only a claim on the pack counts as "free". */
export function freeFrom(product) {
  const { contains, traces } = findAllergens(product), labels = product.labels || [];
  const check = (id, claim, name, source, has) => {
    const say = (level, title, why) => ({ id: name, level, title, why });
    if (labels.includes(claim)) return contains.has(id) && name === 'gluten'
      ? say('amber', 'Labelled gluten-free', 'But a grain that can contain gluten is also listed. Check the pack.')
      : say('green', `Labelled ${name}-free`, contains.has(id) ? 'Still contains milk, so it’s not safe for a milk allergy.' : 'This claim is recorded from the pack.');
    if (contains.has(id)) return say('red', has, name === 'gluten' ? 'A grain containing gluten is listed.' : 'Milk is listed and the pack isn’t recorded as lactose-free.');
    if (traces.has(id)) return say('amber', `May contain traces of ${source}`, 'The pack carries a warning.');
    if (product.water) return say('green', `Naturally ${name}-free`, 'This is plain water.');
    if (!canCheck(product)) return say('none', `Can’t tell about ${name}`, 'There’s no ingredients list this app can check.');
    return say('none', `No ${source} listed`, `But it isn’t recorded as ${name}-free, so check the pack.`);
  };
  return [check('gluten', 'no-gluten', 'gluten', 'gluten', 'Contains gluten'), check('milk', 'no-lactose', 'lactose', 'milk', 'Likely contains lactose')];
}

/** Health score bands. The score always sits in the band of the light shown. */
export const BANDS = { green: [75, 100], amber: [50, 74], red: [5, 49] };

/** Points (0 is best) as a percentage: 10% each up to 6 points, then 4% each. */
function toScore(points, level, flawless) {
  if (!BANDS[level]) return null;
  const raw = points <= 6 ? 100 - 10 * Math.max(points, 0) : 40 - 4 * (points - 6);
  const [min, max] = BANDS[level];
  return Math.min(Math.max(raw, min), flawless ? max : Math.min(max, 95));
}

export function rate(product, avoid = []) {
  const text = product.ingredients || '';
  const nutrients = Object.keys(NUTRIENTS).map(k => rateNutrient(k, product));
  const by = Object.fromEntries(nutrients.map(x => [x.key, x]));
  const reasons = []; // {level, text}
  let points = 0;
  const add = (p, level, t) => { points += p; reasons.push({ level, text: t }); };

  for (const k of ['sugars', 'sat', 'salt']) {
    const r = by[k], label = NUTRIENTS[k].toLowerCase();
    if (r.level === 'red') {
      const extreme = k !== 'sat' && r.value > r.high * 2; // over twice the red line
      add(extreme ? 6 : 3, 'red', (extreme ? 'Very high in ' : 'High in ') + label +
        (r.byPortion ? (r.guessed ? ' in a 250 ml glass' : ' for a full portion') : ''));
    } else if (r.level === 'amber') add(1, 'amber', 'Medium ' + label);
  }
  if (by.fat.level === 'red') add(1, 'amber', 'High in total fat');

  const codes = [...new Set([...product.additives, ...findAdditives(text)])];
  const additives = codes.map(lookupAdditive).filter((a, i, all) => all.findIndex(b => b.e === a.e) === i);
  const flags = INGREDIENT_FLAGS.filter(f => f.re.test(f.skip ? text.replace(f.skip, '') : text));
  const redFlag = flags.find(f => f.level === 'red');
  if (redFlag) add(6, 'red', 'Contains ' + redFlag.name.toLowerCase());
  const redAdd = additives.filter(a => a.level === 'red');
  if (redAdd.length) add(4, 'red', 'Contains ' + redAdd.map(a => a.name.toLowerCase()).join(', '));
  const cautions = [...flags, ...additives].filter(a => a.level === 'amber').length;
  if (cautions) add(Math.min(cautions, 2), 'amber', cautions === 1 ? '1 ingredient to limit' : `${cautions} ingredients to limit`);

  if (product.nova === 4) add(2, 'amber', 'Ultra-processed');
  if (product.alcohol > 0.5) add(3, 'amber', `Contains alcohol (${product.alcohol}%)`);
  if (product.n.fibre >= 3) add(product.n.fibre >= 6 ? -2 : -1, 'green', product.n.fibre >= 6 ? 'High in fibre' : 'Source of fibre');

  let level = points >= 6 ? 'red' : points >= 3 ? 'amber' : 'green';
  // Plain foods (dried fruit, nuts, milk) are never worse than amber on nutrition alone.
  if (level === 'red' && product.nova === 1 && !redFlag && !redAdd.length) level = 'amber';

  // Never show green on missing information.
  const missing = ['sugars', 'sat', 'salt'].filter(k => by[k].level === 'none');
  if (missing.length && level !== 'red' && !product.water) {
    level = 'none';
    reasons.push({ level: 'none', text: 'Missing from the label data: ' + missing.map(k => NUTRIENTS[k].toLowerCase()).join(', ') });
  } else if (level === 'green' && !text && product.nova !== 1 && !product.water) {
    level = 'amber';
    reasons.push({ level: 'none', text: 'No ingredients listed, so it can’t be rated green' });
  }

  const { contains, traces } = findAllergens(product);
  const name = id => ALLERGENS[id][0].toLowerCase();
  const hits = avoid.filter(id => contains.has(id)), traceHits = avoid.filter(id => traces.has(id));
  const allergy = hits.length ? { level: 'red', text: 'On your avoid list: ' + hits.map(name).join(', ') }
    : traceHits.length ? { level: 'amber', text: 'May contain traces of ' + traceHits.map(name).join(', ') }
    : avoid.length && !canCheck(product) ? { level: 'none', text: 'There’s no ingredients list this app can check against your avoid list' } : null;
  if (hits.length) level = 'red';
  else if (traceHits.length && level === 'green') level = 'amber';
  else if (allergy?.level === 'none' && level === 'green') level = 'none';

  const order = { red: 0, amber: 1, none: 2, green: 3 };
  reasons.sort((a, b) => order[a.level] - order[b.level]);
  const verdict = hits.length ? 'Not for you' : { green: 'Good to eat', amber: 'Eat sometimes', red: 'Best avoided', none: 'Can’t rate this' }[level];
  // No score when the food is on the avoid list: a high number there could mislead.
  const score = hits.length ? null : toScore(points, level, nutrients.every(x => x.level === 'green' || x.level === 'none') && !reasons.some(x => x.level === 'red' || x.level === 'amber'));
  return { level, verdict, score, points, reasons, nutrients, allergy,
    watch: [...flags, ...additives].sort((a, b) => order[a.level] - order[b.level]), contains, traces };
}
