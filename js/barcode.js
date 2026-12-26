/** Expand UPC-E (8 digits) to UPC-A (12 digits). */
export function expandUpcE(s) {
  const [n, a, b, c, d, e, f, k] = s;
  const body = f <= '2' ? a + b + f + '0000' + c + d + e : f === '3' ? a + b + c + '00000' + d + e
    : f === '4' ? a + b + c + d + '00000' + e : a + b + c + d + e + '0000' + f;
  return n + body + k;
}
export function checksumOk(code) {
  const d = [...code].map(Number), check = d.pop();
  const sum = d.reverse().reduce((t, x, i) => t + x * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === check;
}
/** Digits as Open Food Facts stores them (EAN-8, EAN-13), or null if not a valid product barcode. */
export function normalise(raw, format = '') {
  let s = String(raw).replace(/\D/g, '');
  if (/UPC-?E/i.test(format) && s.length === 8) s = expandUpcE(s);
  if (![8, 12, 13, 14].includes(s.length) || !checksumOk(s) || /^0+$/.test(s)) return null;
  if (s.length === 14) return s[0] === '0' ? s.slice(1) : s;
  return s.length === 12 ? '0' + s : s;
}
