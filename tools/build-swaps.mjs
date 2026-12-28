// Builds data/swaps.json: popular UK products, scored with the app's own rules.
// Run: node tools/build-swaps.mjs <cache-folder> [pages] [offline]    (NODE_USE_ENV_PROXY=1 behind a proxy)
// Downloaded pages are cached, so it can be stopped and run again. Rebuild whenever the scoring rules change.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { toProduct, FIELDS } from '../js/openfoodfacts.js';
import { rate } from '../js/rules.js';

const [dir = 'swap-cache', pages = '30', mode] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const fields = FIELDS.filter(f => f !== 'ingredients' && f !== 'image_front_small_url').concat('stores_tags', 'code');
let failures = 0;
for (let page = 1; page <= +pages; page++) {
  const file = `${dir}/${page}.json`;
  if (mode === 'offline' || existsSync(file)) continue;
  for (let tries = 0; tries < 6; tries++) {
    await wait(tries ? 15000 : 6500); // the database allows 10 searches a minute
    try {
      const q = new URLSearchParams({ countries_tags: 'en:united-kingdom', sort_by: 'unique_scans_n', page_size: 100, page, fields: fields.join(',') });
      const r = await fetch('https://world.openfoodfacts.org/api/v2/search?' + q, { headers: { 'User-Agent': 'swap-list-builder/1.0' }, signal: AbortSignal.timeout(60000) });
      const d = await r.json();
      if (!Array.isArray(d.products)) throw new Error('no products');
      writeFileSync(file, JSON.stringify(d.products)); console.log('page', page, d.products.length); break;
    } catch (e) { console.log('page', page, 'try', tries + 1, e.message.slice(0, 60)); if (tries === 5) failures++; }
  }
}
const UK_SHOPS = ['tesco', 'sainsburys', 'asda', 'morrisons', 'aldi', 'lidl', 'waitrose', 'ocado', 'iceland', 'marks-spencer', 'co-op'];
const shop = s => { s = s.toLowerCase().replace(/^\w\w:/, '').replace(/['’]/g, '').replace(/&/g, '').replace(/[^a-z]+/g, '-'); return { 'm-s': 'marks-spencer', 'marks-and-spencer': 'marks-spencer', coop: 'co-op', 'the-co-operative': 'co-op' }[s] || s; };
const cats = [], items = [], seen = new Set();
for (let page = 1; page <= +pages; page++) {
  if (!existsSync(`${dir}/${page}.json`)) continue;
  for (const raw of JSON.parse(readFileSync(`${dir}/${page}.json`, 'utf8'))) {
    const p = toProduct(String(raw.code), raw), name = p.name.replace(/\s+/g, ' ').trim();
    if (!raw.code || raw.lang !== 'en' || seen.has(p.code) || !p.english || !p.ingredients || p.baby || p.alcohol > 0.5 || !/^[\x20-\u024f\u2010-\u2122]+$/.test(name) || name === 'Unnamed product' || !p.categories.length) continue;
    const r = rate(p);
    if (r.score === null || r.score < 50) continue; // never suggest a red food
    seen.add(p.code);
    const ids = p.categories.map(c => { let i = cats.indexOf(c); if (i < 0) i = cats.push(c) - 1; return i; });
    const shops = [...new Set((raw.stores_tags || []).map(shop))].filter(s => UK_SHOPS.includes(s)).map(s => UK_SHOPS.indexOf(s));
    items.push([p.code, name.slice(0, 80), p.brand.slice(0, 40), r.score, +p.isDrink, ids, shops, [...r.contains], [...r.traces]]);
  }
}
writeFileSync(new URL('../data/swaps.json', import.meta.url), `{"built":"${new Date().toISOString().slice(0, 10)}","source":"Open Food Facts, ODbL 1.0","cats":${JSON.stringify(cats)},"items":[\n${items.map(i => JSON.stringify(i)).join(',\n')}\n]}\n`);
console.log({ items: items.length, cats: cats.length, failures });
