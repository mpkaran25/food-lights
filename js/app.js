import { rate, calories, freeFrom, ALLERGENS, NUTRIENTS } from './rules.js';
import { fodmap } from './fodmap.js';
import { summarise, scoreAfter, findSwaps, levelOf, SHOPS } from './trolley.js';
import { EXERCISES, ACTIVITY, DEFAULT_KG, parseWeight, parseHeight, dailyUse, exerciseKcal, dayTotals, dayKey, shiftDay } from './diary.js';
import { normalise } from './barcode.js';
import { fetchProduct } from './openfoodfacts.js';
import { startCamera, decodePhoto } from './scanner.js';

const app = document.getElementById('app');
const ICONS = { green: 'M5 13l5 5L19 7', amber: 'M12 5v8M12 18v.5', red: 'M6 6l12 12M18 6L6 18', none: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.5' };
const WORDS = { green: 'Green', amber: 'Amber', red: 'Red', none: 'Not rated' };

/** Build DOM safely: strings always become text, never markup. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v; else el.setAttribute(k, v);
  }
  el.append(...kids.flat(3).filter(k => k != null && k !== false));
  return el;
}
function icon(level, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[level]); s.append(p); return s;
}
const lamp = level => h('span', { className: 'lamp ' + level, role: 'img', ariaLabel: WORDS[level] }, icon(level));
const signal = () => h('div', { className: 'signal', ariaHidden: 'true' }, ['red', 'amber', 'green'].map(l => h('i', { className: l, style: l === 'amber' ? 'color:#1c1540' : '' }, icon(l))));
const fmt = v => v === undefined ? '–' : (v < 10 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10).toLocaleString();

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('fl-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fl-' + k, JSON.stringify(v)); } catch { /* storage full or off: the app still works */ } },
};
const history_ = () => store.get('history', []);
const remember = product => store.set('history', [{ product, at: Date.now() }, ...history_().filter(x => x.product.code !== product.code)].slice(0, 100));
const avoid = () => store.get('avoid', []);

const trolley = () => store.get('trolley', []);
const setTrolley = items => store.set('trolley', items);
function setQty(p, qty) {
  const items = trolley(), old = items.find(x => x.product.code === p.code);
  if (old) old.qty = qty; else items.push({ product: p, qty });
  setTrolley(items.filter(x => x.qty > 0));
}
const profile = () => store.get('profile', null);
/** Add an entry to a day's 'food' or 'exercise' list. Keeps about a year. */
function logEntry(key, kind, entry) {
  const all = store.get('diary', {}), day = all[key] || {};
  all[key] = { ...day, [kind]: [...(day[kind] || []), { ...entry, id: Date.now() + Math.random() }] };
  store.set('diary', Object.fromEntries(Object.entries(all).sort().slice(-370)));
}
function dropEntry(key, kind, id) {
  const all = store.get('diary', {});
  all[key][kind] = all[key][kind].filter(x => x.id !== id);
  if (!all[key].food?.length && !all[key].exercise?.length) delete all[key];
  store.set('diary', all);
}
const number = text => text.trim() === '' ? NaN : Number(text.replace(',', '.'));

let swapsReady;
const swapData = () => swapsReady ||= fetch('data/swaps.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(e => { swapsReady = undefined; throw e; });
let swappingOut = null; // the trolley item a tapped swap would replace

// Counts each scanned barcode once, so a tester can report how often a scan worked. Stays on this phone.
let counting = false;
function count(code, outcome) {
  if (!counting) return;
  counting = false;
  store.set('scans', { ...store.get('scans', {}), [code]: outcome });
}
const lookUp = () => { counting = true; swappingOut = null; };

let cleanup = () => {};
const go = hash => { if (location.hash === '#' + hash) route(); else location.hash = hash; };
function show(...kids) { app.replaceChildren(...kids.filter(Boolean)); scrollTo(0, 0); app.focus({ preventScroll: true }); }
const back = (label = 'Home') => h('button', { type: 'button', onclick: () => go('') }, '‹ ' + label);

function home() {
  const err = h('p', { className: 'err', role: 'alert' });
  const input = h('input', { id: 'code', inputMode: 'numeric', autocomplete: 'off', placeholder: 'Barcode number', ariaLabel: 'Barcode number' });
  const list = history_(), av = avoid(), t = summarise(trolley(), av);
  show(
    h('div', { className: 'hero' },
      h('div', { className: 'top' }, 'Food Lights', h('button', { type: 'button', onclick: () => go('avoid') }, av.length ? `Avoid list (${av.length})` : 'Set avoid list')),
      signal(), h('h1', {}, 'Is it good to eat?'),
      h('button', { type: 'button', className: 'primary', onclick: () => go('scan') }, 'Scan a barcode')),
    h('section', {},
      h('form', { style: 'margin:0', className: 'code', onsubmit: e => {
        e.preventDefault();
        const code = normalise(input.value);
        if (code) { lookUp(); go('p-' + code); } else err.textContent = 'Check the number. Type every digit printed under the bars.';
      } }, input, h('button', {}, 'Look up')), err),
    h('section', {}, h('button', { type: 'button', className: 'cart', onclick: () => go('trolley') }, t.score !== null && h('span', { className: 'tag ' + t.level }, t.score + '%'),
      h('span', {}, h('b', {}, 'Your trolley'), h('span', { className: 'soft' }, t.total ? `${t.total} ${t.total === 1 ? 'item' : 'items'}` : store.get('shops', []).length ? 'Empty. See your past shops.' : 'Add foods as you shop to score the whole lot.')))),
    h('section', { style: 'padding-top:12px' }, h('button', { type: 'button', className: 'cart', onclick: () => go('diary') }, h('span', {}, h('b', {}, 'Calorie diary'),
      h('span', { className: 'soft' }, (d => d.eaten || d.exercise ? `Today: ${d.eaten.toLocaleString()} eaten, ${d.used.toLocaleString()} used` : 'Log what you eat and your exercise.')(dayTotals(store.get('diary', {})[dayKey()], profile())))))),
    h('section', {}, h('h2', {}, 'Recent scans'),
      list.length ? h('ul', { className: 'hist' }, list.slice(0, 30).map(({ product }) => {
        const r = rate(product, av);
        return h('li', {}, h('button', { type: 'button', onclick: () => { swappingOut = null; go('p-' + product.code); } }, lamp(r.level),
          h('div', {}, h('b', {}, product.name), h('span', { className: 'soft' }, r.verdict + (product.brand ? ', ' + product.brand : ''))), r.score !== null && h('b', { className: 'pc' }, r.score + '%')));
      })) : h('p', { className: 'soft' }, 'Foods you scan are kept here, so you can check them again without signal.')),
    h('div', { className: 'end soft' }, installHint(), h('button', { type: 'button', style: 'width:100%;margin-top:14px', onclick: () => go('label') }, 'Type in a label instead'), scanReport()));
}
function installHint() {
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return !installed && /iPhone|iPad/.test(navigator.userAgent) && h('p', {}, 'To install: in Safari, tap Share, then Add to Home Screen.');
}

function scanReport() {
  const all = Object.values(store.get('scans', {})), n = k => all.filter(x => x === k).length;
  if (!all.length) return null;
  const text = `${all.length} different barcodes looked up: ${n('ok')} rated (${Math.round(n('ok') / all.length * 100)}%), ${n('partial')} without enough data, ${n('missing')} not in the database.`;
  const copy = h('button', { type: 'button', style: 'width:100%', onclick: () => navigator.clipboard.writeText('Food Lights scan results. ' + text).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Couldn’t copy. Select the text above.'; }) }, 'Copy scan results');
  return h('details', {}, h('summary', {}, 'Scan results'), h('p', { style: 'margin-bottom:12px' }, text), copy);
}

async function scan() {
  const video = h('video', { muted: true, playsInline: true, autoplay: true }); video.setAttribute('playsinline', '');
  const msg = h('p', { role: 'status' }, 'Starting the camera…');
  const torchBtn = h('button', { type: 'button', hidden: true }, 'Light on');
  const photo = h('input', { type: 'file', accept: 'image/*', onchange: async () => {
    const file = photo.files[0]; if (!file) return;
    msg.textContent = 'Reading the photo…';
    const code = await decodePhoto(file).catch(() => null);
    photo.value = '';
    if (code) { lookUp(); go('p-' + code); } else msg.textContent = 'No barcode found in that photo. Try again with the bars sharp and filling the frame.';
  } });
  show(h('div', { className: 'scan' }, video, h('div', { className: 'bar' }, back('Cancel'), torchBtn), h('div', { className: 'aim' }),
    h('div', { className: 'foot' }, msg, h('label', { className: 'btn' }, 'Use a photo instead', photo))));
  let cam, gone = false;
  const slow = setTimeout(() => { if (cam) msg.textContent = 'Still looking. Move the pack back a little and tilt it away from glare.'; }, 9000);
  cleanup = () => { gone = true; clearTimeout(slow); cam?.stop(); };
  try {
    cam = await startCamera(video, code => { navigator.vibrate?.(60); lookUp(); location.replace('#p-' + code); });
    if (gone) return cam.stop();
    msg.textContent = 'Hold the barcode inside the frame, about 20 cm away.';
    if (cam.torch) {
      let on = false; torchBtn.hidden = false;
      torchBtn.onclick = () => cam.torch(!on).then(() => { on = !on; torchBtn.textContent = on ? 'Light off' : 'Light on'; }).catch(() => { torchBtn.hidden = true; });
    }
  } catch (e) {
    if (gone) return;
    msg.textContent = e.name === 'NotAllowedError' ? 'Camera access is off. Allow it in Settings, Apps, Safari, Camera, then reopen the app. Or take a photo.'
      : 'The live camera isn’t available here. Take a photo of the barcode instead.';
  }
}

async function product(code) {
  const saved = history_().find(x => x.product.code === code)?.product;
  if (saved?.source === 'manual') return result(saved);
  let gone = false; cleanup = () => { gone = true; };
  show(h('div', { className: 'wait', role: 'status' }, signal(), 'Looking up the ingredients…'));
  let p, offline = false;
  try { p = await fetchProduct(code); } catch { offline = true; }
  if (gone) return;
  if (p) { count(code, rate(p).level === 'none' ? 'partial' : 'ok'); remember(p); return result(p); }
  if (!offline) count(code, 'missing');
  counting = false;
  if (saved) return result(saved, 'Showing the saved copy. ' + (offline ? 'The food database can’t be reached right now.' : 'This barcode is no longer in the database.'));
  show(h('section', { className: 'page' }, h('div', { className: 'bar' }, back()),
    h('h1', {}, offline ? 'Can’t reach the food database' : 'This food isn’t in the database'),
    h('p', { style: 'margin-bottom:20px' }, offline ? 'Check your signal and try again, or type in the details from the pack.' : `Nobody has added barcode ${code} yet. Type in the details from the pack to rate it.`),
    h('div', { className: 'row' }, offline && h('button', { type: 'button', className: 'primary', onclick: route }, 'Try again'),
      h('button', { type: 'button', className: offline ? '' : 'primary', onclick: () => go('label-' + code) }, 'Type in the label'),
      h('button', { type: 'button', onclick: () => go('scan') }, 'Scan another'))));
}

function energy(p, unit) {
  const c = calories(p), kcal = v => Math.round(v).toLocaleString();
  if (!c) return h('section', {}, h('h2', {}, 'Calories'), h('p', { className: 'soft' }, 'No calories are listed for this food.'));
  const portion = c.guessed ? 'a 250 ml glass' : `a ${fmt(c.portion)} ${unit} portion`;
  return h('section', {}, h('h2', {}, 'Calories'), h('div', { className: 'kcal' },
    h('p', {}, h('b', {}, kcal(c.perPortion ?? c.per100)), ` kcal in ${c.portion ? portion : '100 ' + unit}`),
    h('div', { className: 'meter', ariaHidden: 'true' }, h('i', { style: `width:${Math.min(c.daily, 100)}%` })),
    h('p', { className: 'soft' }, `${c.daily}% of an adult’s 2,000 kcal a day.` + (c.portion ? ` ${kcal(c.per100)} kcal per 100 ${unit}.` : ''))), ateForm(p, c, unit));
}
function ateForm(p, c, unit) {
  const amount = h('input', { id: 'amount', inputMode: 'decimal', autocomplete: 'off', value: fmt(c.portion || 100).replace(/,/g, ''), ariaLabel: `Amount eaten in ${unit}` }), msg = h('p', { className: 'text', role: 'status' });
  return h('form', { style: 'margin-top:14px;gap:0', onsubmit: e => {
    e.preventDefault();
    const a = number(amount.value);
    if (!(a > 0 && a <= 3000)) { msg.textContent = `Enter how much you had, in ${unit}, up to 3,000.`; return; }
    const kcal = Math.round(c.per100 * a / 100);
    logEntry(dayKey(), 'food', { name: p.name, amount: `${fmt(a)} ${unit}`, kcal });
    msg.replaceChildren(`Added ${kcal.toLocaleString()} kcal to today. `, h('button', { type: 'button', className: 'link', onclick: () => go('diary') }, 'Open diary'));
  } }, h('div', { className: 'ate' }, h('span', {}, 'I had'), amount, h('span', {}, unit), h('button', {}, 'Add to diary')), msg);
}

let diaryDay = null; // null means today
function diaryView() {
  const today = dayKey(), key = diaryDay || today, all = store.get('diary', {}), day = all[key], me = profile(), t = dayTotals(day, me), n = v => Math.round(v).toLocaleString();
  const label = k => k === today ? 'Today' : k === shiftDay(today, -1) ? 'Yesterday' : new Date(k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const again = () => { const y = scrollY; diaryView(); scrollTo(0, y); };
  const move = by => () => { const k = shiftDay(key, by); diaryDay = k === today ? null : k; diaryView(); };
  const max = Math.max(t.eaten, t.used, 1);
  const bar = (name, value, cls) => h('div', { className: 'flow' }, h('span', {}, name), h('b', {}, n(value) + ' kcal'), h('div', { ariaHidden: 'true' }, cls));
  const seg = (v, c) => h('i', { className: c, style: `width:${v / max * 100}%` });
  const entries = (kind, list) => h('ul', { className: 'items' }, list.map(x => h('li', {}, h('div', { className: 'name' }, h('b', {}, x.name), h('span', { className: 'soft' }, x.amount)), h('b', {}, n(x.kcal) + ' kcal'),
    h('button', { type: 'button', className: 'x', ariaLabel: `Remove ${x.name}`, onclick: () => { dropEntry(key, kind, x.id); again(); } }, '×'))));

  const foodErr = h('p', { className: 'err', role: 'alert' }), fName = h('input', { id: 'f-name', autocomplete: 'off' }), fKcal = h('input', { id: 'f-kcal', inputMode: 'numeric', autocomplete: 'off' });
  const foodForm = h('details', {}, h('summary', {}, 'Add food without a barcode'), h('form', { style: 'margin-top:4px', onsubmit: e => {
    e.preventDefault(); const k = number(fKcal.value);
    if (!(k >= 0 && k <= 5000)) { foodErr.textContent = 'Enter the calories, up to 5,000.'; return; }
    logEntry(key, 'food', { name: fName.value.trim() || 'Food', amount: 'Typed in', kcal: Math.round(k) }); again();
  } }, h('div', { className: 'two' }, h('label', {}, h('span', {}, 'What was it?'), fName), h('label', {}, h('span', {}, 'Calories'), fKcal)), foodErr, h('button', {}, 'Add food')));

  const exErr = h('p', { className: 'err', role: 'alert' }), est = h('p', { className: 'soft', role: 'status' });
  const type = h('select', { id: 'e-type' }, EXERCISES.map(([id, name]) => h('option', { value: id }, name)), h('option', { value: 'own' }, 'Something else'));
  const mins = h('input', { id: 'e-mins', inputMode: 'numeric', autocomplete: 'off', value: '30' }), own = h('input', { id: 'e-kcal', inputMode: 'numeric', autocomplete: 'off' });
  const guess = () => { const ex = EXERCISES.find(x => x[0] === type.value), m = number(mins.value); return ex && m > 0 && m <= 1000 ? exerciseKcal(ex[2], m, me?.kg) : null; };
  const update = () => { const g = guess(); est.textContent = own.value.trim() ? 'Using your own figure.' : g === null ? (type.value === 'own' ? 'Enter the calories from your watch or machine.' : '') : `About ${n(g)} kcal${me ? '' : `, for someone weighing ${DEFAULT_KG} kg`}.`; };
  const exForm = h('details', {}, h('summary', {}, 'Add exercise'), h('form', { style: 'margin-top:4px', oninput: update, onsubmit: e => {
    e.preventDefault(); const m = number(mins.value), typed = own.value.trim(), k = typed ? number(own.value) : guess();
    if (!(m > 0 && m <= 1000)) { exErr.textContent = 'Enter the minutes, up to 1,000.'; return; }
    if (k === null || !(k >= 0 && k <= 8000)) { exErr.textContent = 'Enter the calories used, up to 8,000.'; return; }
    logEntry(key, 'exercise', { name: type.value === 'own' ? 'Exercise' : type.selectedOptions[0].textContent, amount: `${m} min`, kcal: Math.round(k) }); again();
  } }, h('label', {}, h('span', {}, 'Exercise'), type), h('div', { className: 'two' }, h('label', {}, h('span', {}, 'Minutes'), mins), h('label', {}, h('span', {}, 'Calories, if known'), own)), est,
    h('p', { className: 'soft' }, 'From an Apple Watch, use the active calories, not the total.'), exErr, h('button', {}, 'Add exercise')));
  update();

  const week = [...Array(7)].map((_, i) => shiftDay(today, i - 6)).filter(k => all[k]?.food?.length).map(k => ({ k, t: dayTotals(all[k], me) }));
  const top = Math.max(1, ...week.map(w => Math.max(w.t.eaten, w.t.used))), gap = Math.abs(t.balance);
  show(
    h('header', { className: 'verdict plain' }, h('div', { className: 'bar' }, back(), h('button', { type: 'button', onclick: () => go('scan') }, 'Scan food')),
      h('div', { className: 'days' }, h('button', { type: 'button', ariaLabel: 'Day before', onclick: move(-1) }, '‹'), h('h1', {}, label(key)), h('button', { type: 'button', ariaLabel: 'Day after', disabled: key === today, onclick: move(1) }, '›')),
      bar('Eaten', t.eaten, [seg(t.eaten, 'in')]), bar('Used', t.used, [seg(t.base, 'base'), seg(t.exercise, 'move')]),
      h('p', { className: 'sum' }, !t.eaten ? 'Nothing eaten logged yet.' : gap < 50 ? 'About even.' : `${n(gap)} kcal ${t.balance > 0 ? 'more' : 'less'} eaten than used${key === today ? ' over the whole day' : ''}.`),
      h('p', { className: 'fine' }, `Used is ${n(t.base)} for a whole day of living${t.exercise ? `, plus ${n(t.exercise)} from exercise` : ''}.`)),
    !me && h('section', {}, h('p', { className: 'note', style: 'margin:0 0 12px' }, 'These figures assume a typical 2,000 kcal a day. Add your details for a closer estimate.'), h('button', { type: 'button', className: 'primary', style: 'width:100%', onclick: () => go('me') }, 'Add my details')),
    h('section', {}, h('h2', {}, 'Food'), day?.food?.length ? entries('food', day.food) : h('p', { className: 'soft' }, 'Scan a food, then tap Add to diary on its page.'), foodForm),
    h('section', {}, h('h2', {}, 'Exercise'), day?.exercise?.length ? entries('exercise', day.exercise) : h('p', { className: 'soft' }, 'No exercise logged.'), exForm),
    week.length > 1 && h('section', {}, h('h2', {}, 'Last 7 days'), h('ul', { className: 'week' }, week.map(w => h('li', {}, h('span', {}, label(w.k)), h('div', { ariaHidden: 'true' }, h('i', { className: 'in', style: `width:${w.t.eaten / top * 100}%` }), h('i', { className: 'used', style: `width:${w.t.used / top * 100}%` })),
      h('span', { className: 'soft' }, `${n(w.t.eaten)} eaten, ${n(w.t.used)} used`))))),
    h('div', { className: 'end soft' }, me && h('button', { type: 'button', style: 'width:100%;margin-bottom:14px', onclick: () => go('me') }, 'Change my details'),
      h('p', {}, 'All figures are estimates and can be out by several hundred calories, so look at the pattern over weeks. They aren’t a target.'),
      h('p', { style: 'margin-top:10px' }, 'Not suitable for under-18s, or in pregnancy or breastfeeding. If counting calories is making you anxious, stop using this page and talk to your GP or ', h('a', { href: 'https://www.beateatingdisorders.org.uk', target: '_blank', rel: 'noopener' }, 'Beat'), '.')));
}

function aboutMe() {
  const me = profile(), err = h('p', { className: 'err', role: 'alert' });
  const field = (id, text, v, hint) => h('label', {}, h('span', {}, text), h('input', { id, autocomplete: 'off', value: v ?? '' }), hint && h('small', {}, hint));
  const pick = (id, text, options, v) => h('label', {}, h('span', {}, text), h('select', { id }, options.map(([value, name]) => h('option', { value, selected: value === v }, name))));
  const f = h('form', { onsubmit: e => {
    e.preventDefault(); const val = id => f.querySelector('#' + id).value, kg = parseWeight(val('kg')), cm = parseHeight(val('cm')), age = number(val('age'));
    if (age > 0 && age < 18) { err.textContent = 'The calorie diary is for adults. Children and teenagers need energy to grow, so please don’t count calories with this app.'; return; }
    if (!(age >= 18 && age <= 110)) { err.textContent = 'Enter your age in years.'; return; }
    if (!cm) { err.textContent = 'Enter your height like 170 or 5ft 7.'; return; }
    if (!kg) { err.textContent = 'Enter your weight like 72 or 11st 4.'; return; }
    store.set('profile', { age, cm, kg, sex: val('sex'), activity: val('activity') }); location.replace('#diary');
  } }, field('age', 'Age', me?.age), field('cm', 'Height', me?.cm, 'In cm, or feet and inches like 5ft 7'), field('kg', 'Weight', me?.kg, 'In kg, or stone and pounds like 11st 4'),
    pick('sex', 'Sex used in the formula', [['x', 'Prefer not to say'], ['f', 'Female'], ['m', 'Male']], me?.sex), pick('activity', 'A normal day, not counting exercise', Object.entries(ACTIVITY).map(([k, [name]]) => [k, name]), me?.activity),
    err, h('button', { className: 'primary' }, 'Save my details'),
    me && h('button', { type: 'button', onclick: () => { store.set('profile', null); location.replace('#diary'); } }, 'Delete my details'));
  show(h('section', { className: 'page' }, h('div', { className: 'bar' }, h('button', { type: 'button', onclick: () => go('diary') }, '‹ Diary')), h('h1', {}, 'My details'),
    h('p', { className: 'soft' }, 'Used to estimate the energy you use in a day. They stay on this phone and are never sent anywhere.'), f), h('div', { className: 'end' }));
}

function trolleyButton(p) {
  const box = h('div', { className: 'add' }), out = swappingOut !== p.code && trolley().find(x => x.product.code === swappingOut);
  const draw = () => {
    const qty = trolley().find(x => x.product.code === p.code)?.qty || 0;
    if (qty) return box.replaceChildren(stepper(p, qty, draw), h('button', { type: 'button', onclick: () => go('trolley') }, 'View trolley'));
    box.replaceChildren(h('button', { type: 'button', className: 'primary', onclick: () => {
      if (out) { setTrolley(trolley().filter(x => x.product.code !== out.product.code)); setQty(p, out.qty); swappingOut = null; } else setQty(p, 1);
      draw();
    } }, out ? `Swap for ${out.product.name}` : 'Add to trolley'));
  };
  draw();
  return h('section', {}, box);
}
function stepper(p, qty, after) {
  const set = n => () => { setQty(p, n); after(); };
  return h('div', { className: 'step' }, h('button', { type: 'button', ariaLabel: qty === 1 ? `Remove ${p.name}` : `One fewer ${p.name}`, onclick: set(qty - 1) }, '−'),
    h('span', { ariaLabel: `${qty} in trolley` }, String(qty)), h('button', { type: 'button', ariaLabel: `One more ${p.name}`, onclick: set(qty + 1) }, '+'));
}
const swapRow = (s, from) => h('li', {}, h('button', { type: 'button', onclick: () => { swappingOut = from; go('p-' + s.code); } }, lamp(levelOf(s.score)),
  h('div', {}, h('b', {}, s.name), h('span', { className: 'soft' }, [s.brand, s.shops.length ? 'seen at ' + s.shops.slice(0, 3).map(i => SHOPS[i]).join(', ') : ''].filter(Boolean).join(', '))), h('b', { className: 'pc' }, s.score + '%')));

function swapsFor(p, r) {
  if (!p.categories?.length || r.score >= 90 || (r.score === null && r.verdict !== 'Not for you')) return null;
  const box = h('section', {}, h('h2', {}, 'Healthier swaps'), h('p', { className: 'soft' }, 'Looking…'));
  swapData().then(d => {
    const found = findSwaps(p, r.score, d, avoid());
    box.lastChild.replaceWith(found.length ? h('ul', { className: 'hist' }, found.map(s => swapRow(s, p.code))) : h('p', { className: 'soft' }, 'No clearly better food of this type is in the swap list yet.'));
  }, () => { box.lastChild.textContent = 'The swap list didn’t load. Open this food again when you have signal.'; });
  return box;
}

function trolleyView() {
  const av = avoid(), items = trolley(), t = summarise(items, av), shops = store.get('shops', []), last = shops.at(-1);
  const plural = n => `${n} ${n === 1 ? 'item' : 'items'}`;
  const diff = last && t.score !== null ? t.score - last.score : null;
  const worst = h('ul', { className: 'worst' }, t.worst.map(w => h('li', {}, h('div', { className: 'line' }, lamp(w.rating.level), h('b', {}, w.product.name), h('b', {}, w.score + '%')), h('div', { className: 'hist' }))));
  const after = h('p', { className: 'text' });
  if (t.worst.length) swapData().then(d => {
    const made = [];
    t.worst.forEach((w, i) => {
      const [s] = findSwaps(w.product, w.score, d, av, 1), slot = worst.children[i].lastChild;
      if (s) { made.push({ code: w.product.code, score: s.score }); slot.append(h('p', { className: 'soft' }, 'Try instead'), h('ul', {}, swapRow(s, w.product.code))); }
      else slot.append(h('p', { className: 'soft' }, 'No clearly better food of this type is in the swap list yet.'));
    });
    const to = scoreAfter(t, made);
    if (made.length && to > t.score) after.append(h('b', {}, `${made.length === 1 ? 'That swap' : `Those ${made.length} swaps`} would take your trolley from ${t.score}% to ${to}%.`));
  }, () => {});
  const finish = () => {
    store.set('shops', [...shops, { at: Date.now(), score: t.score, count: t.counted, items }].slice(-52).map((s, i, a) => i === a.length - 1 ? s : { at: s.at, score: s.score, count: s.count }));
    setTrolley([]); trolleyView();
  };
  const undo = () => { setTrolley(last.items); store.set('shops', shops.slice(0, -1)); trolleyView(); };
  show(
    h('header', { className: 'verdict ' + (items.length ? t.level : 'plain') }, h('div', { className: 'bar' }, back(), h('button', { type: 'button', onclick: () => go('scan') }, 'Scan')),
      t.score !== null && h('div', { className: 'score' }, h('p', {}, h('b', {}, t.score + '%'), ' trolley score')),
      h('h1', {}, items.length ? { green: 'A healthy shop', amber: 'Room to improve', red: 'Needs some swaps', none: 'Nothing scored yet' }[t.level] : 'Your trolley is empty'),
      h('ul', {}, items.length ? [h('li', {}, plural(t.total) + (t.counted < t.total ? `, ${t.total - t.counted} not scored` : '')),
        diff !== null && h('li', {}, diff > 0 ? `Up ${diff} points on your last shop` : diff < 0 ? `Down ${-diff} points on your last shop` : 'The same as your last shop')] .filter(Boolean)
        : h('li', {}, 'Scan a food, then tap Add to trolley.')),
      t.blocked.length > 0 && h('p', { className: 'note' }, 'On your avoid list: ' + t.blocked.map(b => b.product.name).join(', '))),
    !items.length && last?.items && h('section', {}, h('p', { style: 'margin-bottom:12px' }, `Shop saved with a score of ${last.score}%.`), h('button', { type: 'button', style: 'width:100%', onclick: undo }, 'Put it back in the trolley')),
    t.worst.length > 0 && h('section', {}, h('h2', {}, 'Dragging your score down'), worst, after),
    items.length > 0 && h('section', {}, h('h2', {}, 'In your trolley'), h('ul', { className: 'items' }, t.rows.map(r => h('li', {},
      h('button', { type: 'button', className: 'name', onclick: () => { swappingOut = null; go('p-' + r.product.code); } }, h('b', {}, r.product.name), h('span', { className: 'soft' }, [r.score === null ? r.rating.verdict : r.score + '%', r.product.brand].filter(Boolean).join(', '))),
      stepper(r.product, r.qty, () => { const y = scrollY; trolleyView(); scrollTo(0, y); }))))),
    shops.length > 0 && h('section', {}, h('h2', {}, 'Your shops'), h('ul', { className: 'shops' }, shops.slice(-8).reverse().map(s => h('li', {},
      h('span', {}, new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })), h('div', { ariaHidden: 'true' }, h('i', { className: levelOf(s.score), style: `width:${s.score}%` })), h('b', {}, s.score + '%'))))),
    h('div', { className: 'end soft' }, t.score !== null && h('button', { type: 'button', className: 'primary', style: 'width:100%;margin-bottom:14px', onclick: finish }, 'Finish this shop'),
      h('p', {}, 'The trolley score is the average of every scored item. It treats a bag of crisps and a bag of rice the same, so use it to compare your own shops.')));
}

function result(p, notice) {
  const r = rate(p, avoid()), unit = p.isDrink ? 'ml' : 'g';
  const active = r.watch.filter(w => w.level === 'red' || w.level === 'amber'), rest = r.watch.filter(w => !active.includes(w));
  const item = w => h('li', {}, lamp(w.level), h('div', {}, h('b', {}, w.name || w.e.toUpperCase()), w.e && w.name && h('small', {}, ' ' + w.e.toUpperCase()), h('p', { className: 'soft' }, w.why)));
  const names = s => [...s].map(id => ALLERGENS[id][0].toLowerCase()).join(', ');
  const portion = x => x.level === 'none' ? 'Not on the label data' : x.portion ? `${fmt(x.perPortion)} g in ${x.guessed ? 'a 250 ml glass' : `a ${fmt(x.portion)} ${unit} portion`}` : '';
  const reasons = r.reasons.length ? r.reasons : [{ text: 'Low in sugars, saturated fat and salt' }];
  show(
    h('header', { className: 'verdict ' + r.level }, h('div', { className: 'bar' }, back(), h('button', { type: 'button', onclick: () => go('scan') }, 'Scan another')),
      h('div', { className: 'score' }, icon(r.level, 'big'), r.score !== null && h('p', {}, h('b', {}, r.score + '%'), ' health score')), h('h1', {}, r.verdict), r.allergy && h('p', { className: 'note' }, r.allergy.text),
      h('ul', {}, reasons.map(x => h('li', {}, x.text)))),
    h('section', { className: 'prod' }, p.image && h('img', { src: p.image, alt: '', onerror: e => e.target.remove() }), h('div', {}, h('h2', {}, p.name), p.brand && h('p', { className: 'soft' }, p.brand))),
    trolleyButton(p),
    swapsFor(p, r),
    (notice || p.baby) && h('section', {}, notice && h('p', { className: 'soft' }, notice), p.baby && h('p', { className: 'note' }, 'This is a baby food. These limits are for adults and older children, so don’t rely on the rating.')),
    h('section', {}, h('h2', {}, 'Gluten, lactose and FODMAPs'), h('ul', { className: 'watch free' }, [...freeFrom(p), fodmap(p)].map(x =>
      h('li', {}, lamp(x.level), h('div', {}, h('b', {}, x.title), h('p', { className: 'soft' }, x.why)))))),
    energy(p, unit),
    h('section', {}, h('h2', {}, `Nutrition per 100 ${unit}`), h('dl', { className: 'nut' }, r.nutrients.map(x =>
      h('div', {}, lamp(x.level), h('dt', {}, NUTRIENTS[x.key], portion(x) && h('small', {}, portion(x))), h('dd', {}, x.value === undefined ? '–' : fmt(x.value) + ' g')))),
      h('p', { className: 'soft' }, [p.n.fibre !== undefined && `fibre ${fmt(p.n.fibre)} g`, p.n.protein !== undefined && `protein ${fmt(p.n.protein)} g`].filter(Boolean).join(', '))),
    h('section', {}, h('h2', {}, 'Ingredients'),
      active.length ? h('ul', { className: 'watch' }, active.map(item)) : h('p', { className: 'soft' }, p.ingredients ? 'Nothing here this app flags.' : 'No ingredients are listed for this food.'),
      p.ingredients && h('p', { className: 'text' }, p.ingredients),
      r.contains.size > 0 && h('p', { className: 'text' }, h('b', {}, 'Contains: '), names(r.contains)),
      r.traces.size > 0 && h('p', { className: 'text' }, h('b', {}, 'May contain: '), names(r.traces)),
      p.nova && h('p', { className: 'text' }, h('b', {}, 'Processing: '), ['', 'unprocessed or minimally processed', 'culinary ingredient', 'processed', 'ultra-processed'][p.nova]),
      rest.length > 0 && h('details', {}, h('summary', {}, `Other additives (${rest.length})`), h('ul', { className: 'watch' }, rest.map(item)))),
    h('section', {}, h('details', {}, h('summary', {}, 'How this rating works'),
      h('p', { className: 'text soft' }, 'Sugars, saturated fat and salt are checked against the UK front-of-pack traffic light limits. Red values, additives of concern and ultra-processing push a food towards red; fibre pulls it back. That gives a health score: 75% or more is green, 50 to 74% is amber, and below 50% is red, meaning not healthy. The overall light is this app’s own summary, not an official score or medical advice.'),
      h('p', { className: 'text soft' }, 'FODMAPs are carbohydrates that can upset sensitive guts, such as with IBS. That result is estimated from the ingredients, not lab tested, and portion size matters. A dietitian can help you find your own limits.'))),
    h('div', { className: 'end soft' }, h('p', {}, 'If you have an allergy, always check the pack. Recipes change and records can be wrong.'),
      p.source === 'off' ? h('p', { style: 'margin-top:10px' }, 'Data from ', h('a', { href: 'https://world.openfoodfacts.org/product/' + p.code, target: '_blank', rel: 'noopener' }, 'Open Food Facts'), ', added by volunteers.')
        : h('button', { type: 'button', style: 'width:100%;margin-top:14px', onclick: () => go('label-' + p.code) }, 'Edit this label')));
}

function label(code) {
  const old = history_().find(x => x.product.code === code && x.product.source === 'manual')?.product;
  const err = h('p', { className: 'err', role: 'alert' });
  const field = (id, text, v) => h('label', {}, h('span', {}, text), h('input', { id, inputMode: 'decimal', autocomplete: 'off', value: v ?? '' }));
  const f = h('form', { onsubmit: e => {
    e.preventDefault();
    const n = {}, val = id => f.querySelector('#' + id).value.trim();
    if (val('kcal')) {
      n.kcal = Number(val('kcal').replace(',', '.'));
      if (!(n.kcal >= 0 && n.kcal <= 900)) { err.textContent = 'Calories must be the kcal figure per 100 g, up to 900.'; return; }
    }
    for (const [id, name] of [['sugars', 'Sugars'], ['sat', 'Saturated fat'], ['fat', 'Total fat'], ['salt', 'Salt or sodium'], ['fibre', 'Fibre']]) {
      const raw = val(id).replace(',', '.'); if (!raw) continue;
      const v = Number(raw) * (id === 'salt' && val('unit') === 'mg' ? 0.0025 : 1);
      if (!(v >= 0 && v <= 100)) { err.textContent = `${name} must be a number of grams per 100 g, up to 100.`; return; }
      n[id] = v;
    }
    const ingredients = val('ingredients');
    if (!Object.keys(n).length && !ingredients) { err.textContent = 'Enter the nutrition values or the ingredients first.'; return; }
    const p = { code: code || 'own' + Date.now(), source: 'manual', name: val('name') || 'My food', brand: '', image: '', isDrink: val('kind') === 'drink', n, ingredients, labels: ['no-gluten', 'no-lactose'].filter(id => f.querySelector('#' + id).checked), additives: [], allergens: [], traces: [], alcohol: 0 };
    remember(p); location.replace('#p-' + p.code);
  } },
    h('label', {}, h('span', {}, 'Food name'), h('input', { id: 'name', value: old?.name ?? '', autocomplete: 'off' })),
    h('label', {}, h('span', {}, 'Type'), h('select', { id: 'kind' }, h('option', { value: 'food' }, 'Food (per 100 g)'), h('option', { value: 'drink', selected: !!old?.isDrink }, 'Drink (per 100 ml)'))),
    field('kcal', 'Calories (kcal)', old?.n.kcal),
    h('div', { className: 'two' }, field('sugars', 'Sugars (g)', old?.n.sugars), field('sat', 'Saturated fat (g)', old?.n.sat), field('fat', 'Total fat (g)', old?.n.fat), field('fibre', 'Fibre (g)', old?.n.fibre),
      field('salt', 'Salt or sodium', old?.n.salt), h('label', {}, h('span', {}, 'Measured as'), h('select', { id: 'unit' }, h('option', { value: 'g' }, 'Salt, g'), h('option', { value: 'mg' }, 'Sodium, mg')))),
    h('label', {}, h('span', {}, 'Ingredients'), h('textarea', { id: 'ingredients', rows: 5, value: old?.ingredients ?? '' }),
      h('small', {}, 'On iPhone, tap in the box and choose Scan Text to copy them with the camera.')),
    h('div', {}, [['no-gluten', 'Pack says gluten-free'], ['no-lactose', 'Pack says lactose-free']].map(([id, text]) =>
      h('label', { className: 'check' }, h('input', { type: 'checkbox', id, checked: !!old?.labels?.includes(id) }), text))),
    err, h('button', { className: 'primary' }, 'Rate this food'));
  show(h('section', { className: 'page' }, h('div', { className: 'bar' }, back()), h('h1', {}, 'Type in the label'), h('p', { className: 'soft' }, 'Use the “per 100 g” or “per 100 ml” column. Leave blank anything that isn’t printed.'), f), h('div', { className: 'end' }));
}

function avoidList() {
  const on = new Set(avoid());
  show(h('section', { className: 'page' }, h('div', { className: 'bar' }, back()), h('h1', {}, 'Avoid list'),
    h('p', { style: 'margin-bottom:16px' }, 'Foods containing anything you tick show red, whatever their nutrition.'),
    Object.entries(ALLERGENS).map(([id, [name]]) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on.has(id), onchange: e => { e.target.checked ? on.add(id) : on.delete(id); store.set('avoid', [...on]); } }), name))),
    h('div', { className: 'end soft' }, 'Changes save as you tick. Records can be incomplete, so always read the pack too.'));
}

function route() {
  cleanup(); cleanup = () => {};
  const [view, ...r] = location.hash.slice(1).split('-'), arg = r.join('-');
  if (view === 'scan') scan(); else if (view === 'p' && /^(own)?\d+$/.test(arg)) product(arg);
  else if (view === 'label') label(/^(own)?\d+$/.test(arg) ? arg : ''); else if (view === 'avoid') avoidList(); else if (view === 'trolley') trolleyView(); else if (view === 'diary') { diaryDay = null; diaryView(); } else if (view === 'me') aboutMe(); else home();
}
addEventListener('hashchange', route);
// iOS freezes the camera when the app goes to the background, so restart it on return.
document.addEventListener('visibilitychange', () => { if (location.hash === '#scan') document.hidden ? cleanup() : route(); });
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
