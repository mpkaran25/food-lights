// Trolley maths and swap picking. Pure functions: no DOM, no network.
import { rate } from './rules.js';

export const levelOf = score => score === null ? 'none' : score >= 75 ? 'green' : score >= 50 ? 'amber' : 'red';

/** items: [{ product, qty }]. The trolley score is the plain average of every scored pack in it. */
export function summarise(items, avoid = []) {
  const rows = items.map(({ product, qty }) => { const r = rate(product, avoid); return { product, qty, rating: r, score: r.score }; });
  const scored = rows.filter(r => r.score !== null), packs = a => a.reduce((t, r) => t + r.qty, 0);
  const total = packs(rows), counted = packs(scored);
  const score = counted ? Math.round(scored.reduce((t, r) => t + r.score * r.qty, 0) / counted) : null;
  // Worst first by how many points each one costs the trolley.
  const worst = scored.filter(r => r.score < 75).sort((a, b) => (100 - b.score) * b.qty - (100 - a.score) * a.qty).slice(0, 3);
  return { rows, total, counted, score, level: levelOf(score), worst, blocked: rows.filter(r => r.rating.verdict === 'Not for you') };
}

/** Trolley score if each { code, score } swap were made. */
export function scoreAfter(summary, swaps) {
  if (!summary.counted) return null;
  const to = new Map(swaps.map(s => [s.code, s.score]));
  return Math.round(summary.rows.filter(r => r.score !== null).reduce((t, r) => t + (to.get(r.product.code) ?? r.score) * r.qty, 0) / summary.counted);
}

// Too broad to mean "the same type of food".
const BROAD = /^(plant-based-foods(-and-beverages)?|snacks|(sweet|salty)-snacks|beverages(-and-beverages-preparations)?|foods?|groceries|meals|dairies|desserts|breakfasts|spreads|frozen-foods|canned-foods|canned-plant-based-foods|dried-products.*|fermented-(foods|milk-products)|condiments|cereals-and-(potatoes|their-products)|fruits-and-vegetables-based-foods|vegetables-based-foods|fruits-based-foods|meats-and-their-products|fats|farming-products|cooking-helpers|confectioneries|biscuits-and-cakes|biscuits-and-crackers|cocoa-and-its-products|artificially-sweetened-beverages|sweetened-beverages|non-alcoholic-beverages|unsweetened-beverages|prepared-.*|fresh-foods|nuts-and-their-products|legumes-and-their-products|seafood|microwave-meals|refrigerated-.*|vegetarian.*|vegan.*|.*without-gluten|festive-foods|christmas.*|pantry|labeled-products|products-without-gluten|open-beauty-facts|non-food-products)$/;

const MIN_SIMILAR = .6;

/**
 * Up to `limit` foods of the same type scoring at least 10 points more.
 * "Same type" compares all categories, with rare ones counting most: sharing "soy sauces" says far more than sharing "sauces".
 */
export function findSwaps(product, score, data, avoid = [], limit = 3) {
  if (!product.categories?.length) return [];
  const counts = data.counts ||= data.items.reduce((c, i) => { for (const k of i[5]) c[k] = (c[k] || 0) + 1; return c; }, {});
  const usable = c => !BROAD.test(c) && /^[a-z0-9-]+$/.test(c);
  const weight = name => Math.log(1 + data.items.length / (counts[data.cats.indexOf(name)] || 1));
  const weights = data.weights ||= data.cats.map(c => usable(c) ? weight(c) : 0);
  const mine = new Set(product.categories.filter(usable)), total = [...mine].reduce((t, c) => t + weight(c), 0);
  const similar = i => {
    let shared = 0, theirs = 0;
    for (const k of i[5]) { theirs += weights[k]; if (mine.has(data.cats[k])) shared += weights[k]; }
    return shared && shared / Math.min(total, theirs) * .5 + shared / (total + theirs - shared) * .5;
  };
  const names = new Set([product.name.toLowerCase()]);
  return data.items.filter(i => i[0] !== product.code && i[3] >= (score ?? 40) + 10 && !!i[4] === product.isDrink
      && !avoid.some(a => i[7].includes(a) || i[8].includes(a)))
    .map(i => ({ code: i[0], name: i[1], brand: i[2], score: i[3], shops: i[6], similar: similar(i) }))
    .filter(s => s.similar >= MIN_SIMILAR)
    .sort((a, b) => b.similar + b.score / 200 - a.similar - a.score / 200)
    .filter(s => !names.has(s.name.toLowerCase()) && names.add(s.name.toLowerCase())).slice(0, limit);
}
export const SHOPS = ['Tesco', 'Sainsbury’s', 'Asda', 'Morrisons', 'Aldi', 'Lidl', 'Waitrose', 'Ocado', 'Iceland', 'M&S', 'Co-op'];
