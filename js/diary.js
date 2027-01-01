// Calorie diary maths. Pure functions: no DOM, no storage.

// [id, name, MET]. MET = energy used compared with sitting still. Source: 2024 Adult Compendium of Physical Activities (pacompendium.com), checked 1 January 2027.
export const EXERCISES = [
  ['walk', 'Walking, steady', 3.8], ['brisk', 'Walking, brisk', 4.8], ['jog', 'Jogging (5 mph)', 8.5], ['run', 'Running (6 mph)', 9.3],
  ['cycle', 'Cycling, leisurely', 6.8], ['cycle-fast', 'Cycling, faster (12–14 mph)', 8], ['bike', 'Exercise bike', 6.8], ['swim', 'Swimming lengths', 5.8],
  ['weights', 'Weight training', 3.5], ['circuit', 'Circuit training, moderate', 5], ['row', 'Rowing machine, moderate', 5], ['cross', 'Cross trainer', 5],
  ['yoga', 'Yoga', 2.3], ['pilates', 'Pilates', 2.8], ['aerobics', 'Aerobics class', 7.3], ['football', 'Football, casual', 7],
  ['tennis', 'Tennis', 6.8], ['badminton', 'Badminton, social', 5.5], ['garden', 'Gardening', 3.8], ['house', 'Housework', 3.3],
];
// Everyday movement only. Exercise is logged separately, so these stay low to avoid counting it twice.
export const ACTIVITY = { low: ['Mostly sitting', 1.2], some: ['On my feet part of the day', 1.35], high: ['Physical job', 1.5] };
export const DEFAULT_KG = 70, DEFAULT_DAY = 2000;

/** "72", "72 kg", "11st 4", "11 stone 4 lb", "160 lb" -> kg, or null. */
export function parseWeight(text) {
  const t = text.toLowerCase().replace(',', '.').trim();
  const st = t.match(/^(\d+(?:\.\d+)?)\s*(?:st|stone)s?\s*(?:(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)?)?$/), lb = t.match(/^(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)$/), kg = t.match(/^(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?)?$/);
  const v = st ? (st[1] * 14 + +(st[2] || 0)) * 0.45359237 : lb ? lb[1] * 0.45359237 : kg ? +kg[1] : NaN;
  return v >= 30 && v <= 300 ? Math.round(v * 10) / 10 : null;
}
/** "170", "1.70 m", "5ft 7", 5'7" -> cm, or null. */
export function parseHeight(text) {
  const t = text.toLowerCase().replace(',', '.').replace(/[’′]/g, "'").replace(/[”″"]/g, '').trim();
  const ft = t.match(/^(\d)\s*(?:ft|feet|foot|')\s*(?:(\d+(?:\.\d+)?)\s*(?:in|ins|inches|')?)?$/), m = t.match(/^(\d(?:\.\d+)?)\s*m?$/), cm = t.match(/^(\d{3}(?:\.\d+)?)\s*(?:cm)?$/);
  const v = ft ? (ft[1] * 12 + +(ft[2] || 0)) * 2.54 : m ? m[1] * 100 : cm ? +cm[1] : NaN;
  return v >= 120 && v <= 230 ? Math.round(v) : null;
}

/** Energy used in a day before exercise (Mifflin-St Jeor resting rate x everyday activity). */
export function dailyUse(profile) {
  if (!profile) return DEFAULT_DAY;
  const sex = { m: 5, f: -161 }[profile.sex] ?? -78; // midpoint when not given
  return Math.round((10 * profile.kg + 6.25 * profile.cm - 5 * profile.age + sex) * (ACTIVITY[profile.activity] || ACTIVITY.low)[1]);
}
/** Extra calories from exercise, leaving out what the body would have used anyway. */
export const exerciseKcal = (met, minutes, kg = DEFAULT_KG) => Math.round((met - 1) * kg * minutes / 60);

export function dayTotals(day, profile) {
  const sum = a => (a || []).reduce((t, x) => t + x.kcal, 0);
  const eaten = sum(day?.food), exercise = sum(day?.exercise), base = dailyUse(profile);
  return { eaten, exercise, base, used: base + exercise, balance: eaten - base - exercise };
}
/** Local calendar date, so late-evening entries land on the right day. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function shiftDay(key, by) { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + by, 12)); }
