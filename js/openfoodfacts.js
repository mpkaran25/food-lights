import { ALLERGENS } from './rules.js';
const FIELDS = ['product_name', 'product_name_en', 'brands', 'quantity', 'product_quantity_unit', 'serving_quantity', 'nutriments', 'ingredients_text',
  'ingredients_text_en', 'additives_tags', 'allergens_tags', 'traces_tags', 'labels_tags', 'lang', 'nova_group', 'categories_tags', 'image_front_small_url'];

const num = v => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && n >= 0 && Number.isFinite(n) ? n : undefined; };
const tags = v => (Array.isArray(v) ? v : []).map(t => String(t).replace(/^\w\w:/, ''));

/** Turn an Open Food Facts record into the shape the rating rules use. */
export function toProduct(code, p) {
  const x = p.nutriments || {}, cats = tags(p.categories_tags);
  const mass = p.product_quantity_unit === 'g' || /\d\s*k?g\b/i.test(p.quantity || '');
  const isDrink = cats.includes('beverages') && !mass && !cats.some(c => /dehydrated|instant|syrups|concentrate/.test(c));
  const serving = num(p.serving_quantity);
  const nova = num(p.nova_group);
  const kj = num(x['energy-kj_100g']) ?? num(x.energy_100g);
  const sodium = num(x.sodium_100g);
  const img = String(p.image_front_small_url || '');
  return {
    code, source: 'off',
    name: String(p.product_name_en || p.product_name || 'Unnamed product'), brand: String(p.brands || '').split(',')[0].trim(),
    image: /^https:\/\/[\w.]*openfoodfacts\.org\//.test(img) ? img : '',
    isDrink, serving: serving > 0 && serving <= 1000 ? serving : undefined,
    n: { kcal: num(x['energy-kcal_100g']) ?? (kj === undefined ? undefined : kj / 4.184), fat: num(x.fat_100g), sat: num(x['saturated-fat_100g']), sugars: num(x.sugars_100g),
      salt: num(x.salt_100g) ?? (sodium === undefined ? undefined : sodium * 2.5), fibre: num(x.fiber_100g), protein: num(x.proteins_100g) },
    ingredients: String(p.ingredients_text_en || p.ingredients_text || '').replace(/_/g, ''),
    additives: tags(p.additives_tags).filter(t => /^e\d{3,4}/.test(t)),
    allergens: tags(p.allergens_tags).filter(t => t in ALLERGENS), traces: tags(p.traces_tags).filter(t => t in ALLERGENS),
    labels: tags(p.labels_tags).filter(t => t === 'no-gluten' || t === 'no-lactose'), english: !!p.ingredients_text_en || p.lang === 'en',
    nova, alcohol: num(x.alcohol_100g ?? x.alcohol) || 0,
    water: cats.includes('waters') && nova !== 4 && !tags(p.additives_tags).length && !(num(x.sugars_100g) > 0),
    baby: cats.some(c => /^baby-(foods|milks)/.test(c)),
  };
}

/** Resolves to a product, or null when the barcode isn't in the database. Throws when offline. */
export async function fetchProduct(code) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS.join(',')}`,
    { signal: AbortSignal.timeout(12000), credentials: 'omit' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  return data.status === 0 || !data.product ? null : toProduct(code, data.product);
}
