// Estimates FODMAP level from ingredients. It is a guide: only lab testing of a set portion gives a certain answer.
// 'any'   : a problem even in small amounts.
// 'main'  : high when it makes up much of the food, otherwise worth noting.
// 'limit' : low in small portions; only worth noting when it is a main ingredient.
const GROUPS = [
  ['any', 'garlic', /\bgarlic\b/i],
  ['any', 'onion', /\b(onions?|shallots?|leeks?)\b/i],
  ['any', 'added chicory fibre', /\b(inulin|chicory|(oligo|fructo|galacto)[\s-]?(oligo)?(fructose|saccharides?))\b/i],
  ['any', 'sugar alcohols', /\b(sorbitol|mannitol|maltitol|xylitol|isomalt|lactitol|e ?(420|421|953|965|966|967))(i{1,2})?\b/i],
  ['main', 'wheat, rye or barley', /\b(wheat|wholewheat|rye|barley|spelt|semolina|couscous|bulgu?r|kamut|freekeh)\b/i],
  ['main', 'milk', /\b(milk|whey|lactose|yogh?urt|buttermilk|cream|custard|ricotta|cottage cheese)\b/i],
  ['main', 'pulses', /\b(lentils?|chick ?peas?|beans?|peas?|houmous|hummus)\b/i],
  ['main', 'soya beans', /\b(soy ?beans?|soya( ?beans?)?|soy (flour|milk|drink|base)|edamame)\b/i],
  ['main', 'honey, agave or fructose', /\b(honey|agave|fructose)\b/i],
  ['main', 'high-FODMAP fruit', /\b(apples?|pears?|mangoe?s?|cherr(y|ies)|peach(es)?|nectarines?|plums?|prunes?|apricots?|watermelon|blackberr(y|ies)|dates?|figs?|raisins?|sultanas?|currants?)\b/i],
  ['main', 'high-FODMAP vegetables', /\b(mushrooms?|cauliflowers?|asparagus|artichokes?|sweet ?corn)\b/i],
  ['main', 'cashews or pistachios', /\b(cashews?|pistachios?)\b/i],
  ['limit', 'almonds or hazelnuts', /\b(almonds?|hazelnuts?)\b/i],
  ['limit', 'oats', /\boats?\b/i],
  ['limit', 'avocado, beetroot or sweet potato', /\b(avocados?|beetroots?|sweet potato(es)?)\b/i],
];
// Purified or different foods that share a name with a high-FODMAP one.
const HARMLESS = /\b(oil|fat|lecithins?|starch|gluten|vinegar|soya? sauce|isolate|dextrose|maltodextrin)$|^(green|cocoa|coffee|vanilla|french|runner) beans?\b|\bbean ?sprouts?\b|\bcherry tomato|\bcream of tartar\b|\b(lactose|dairy|milk)[\s-]free\b/i;
const HIDDEN = /\b(stock|bouillon|broth|seasoning|spices?|spice mix|curry powder|vegetable (powder|extract|concentrate))\b/i;
const PLANT_MILK = /\b(cocoa|cacao|shea|peanut|nut|almond|coconut|oat|rice) (butter|milk|cream|drink|yogh?urt)\b/gi;

/** Split label text into [name, percent] pairs, in order. */
export function parseItems(text) {
  const out = [];
  for (const part of text.split(/\bmay (?:also )?contain\b/i)[0].split(/[,;()[\]:\n]|\.\s/)) {
    const pct = part.match(/(\d+(?:\.\d+)?)\s*%/), name = part.replace(/\d+(?:\.\d+)?\s*%/, '').replace(/[\s.]+$/, '').trim();
    if (name) out.push([name, pct ? +pct[1] : undefined]);
    else if (pct && out.length) out[out.length - 1][1] ??= +pct[1];
  }
  return out;
}

const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0];

export function fodmap(product) {
  const say = (level, title, why) => ({ id: 'fodmap', level, title, why }), labels = product.labels || [];
  if (labels.some(l => /fodmap/.test(l) && !/high/.test(l))) return say('green', 'Labelled low FODMAP', 'This claim is recorded from the pack.');
  if (product.water) return say('green', 'Low FODMAP', 'This is plain water.');

  const readable = product.english !== false && !!product.ingredients;
  const text = readable ? parseItems(product.ingredients) : [];
  const known = (product.items || []).filter(([n]) => n), items = known.length ? known : text;
  const unread = (product.items || []).some(([n, , unknown]) => !n || unknown);
  const found = { any: new Set(), main: new Set(), minor: new Set() };
  const test = (raw, big, only) => {
    const name = raw.replace(PLANT_MILK, '$1').trim();
    if (HARMLESS.test(name)) return;
    for (const [kind, label, re] of GROUPS) {
      if ((only && kind !== only) || !re.test(name)) continue;
      if (label === 'milk' && labels.includes('no-lactose')) continue;
      if (kind === 'any') found.any.add(label);
      else if (kind === 'main') found[big && !(label === 'milk' && (product.agedCheese || /\bchocolate\b/i.test(name))) ? 'main' : 'minor'].add(label);
      else if (big) found.minor.add(label);
    }
  };
  // A main ingredient is 10% or more of the food, or one of the first three when no amount is known.
  items.forEach(([name, pct], i) => test(name, pct === undefined ? i < 3 : pct >= 10));
  text.forEach(([name]) => test(name, false, 'any'));
  for (const e of product.additives) test(e, false, 'any');

  const high = [...found.any, ...found.main], minor = [...found.minor].filter(x => !found.main.has(x));
  if (high.length) return say('red', 'Likely high FODMAP', `Contains ${list(high)}.`);
  if (minor.length) return say('amber', 'Some FODMAPs', `Contains ${list(minor)}. ` + (product.agedCheese ? 'Aged cheese is usually low in lactose.' : 'A small portion may be fine.'));
  if (!items.length) return say('none', 'Can’t tell about FODMAPs', 'There’s no ingredients list this app can check.');
  if (unread) return say('none', 'Can’t tell about FODMAPs', 'None were found, but some ingredients weren’t recognised. Check the pack.');
  if (items.some(([n]) => HIDDEN.test(n))) return say('amber', 'May contain FODMAPs', 'Stock, spices or seasoning are listed, which can include onion or garlic.');
  return say('green', 'Likely low FODMAP', 'No high-FODMAP ingredients are listed. Keep to a normal portion.');
}
