import { normalise } from './barcode.js';
let ready;
function loadReader() {
  return ready ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing-reader.js';
    s.onload = () => { self.ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => new URL('vendor/' + f, document.baseURI).href } }); ok(self.ZXingWASM); };
    s.onerror = () => { ready = undefined; s.remove(); fail(new Error('Barcode reader did not load')); };
    document.head.append(s);
  });
}
const OPTIONS = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, tryInvert: false, maxNumberOfSymbols: 1 };
async function decode(image) {
  const zx = await loadReader();
  for (const r of await zx.readBarcodes(image, OPTIONS)) {
    const code = r.isValid !== false && normalise(r.text, r.format);
    if (code) return code;
  }
  return null;
}
export const decodePhoto = file => decode(file);

/** Starts the rear camera. Returns { stop, torch } where torch is null if the device has none. */
export async function startCamera(video, onCode) {
  let live = true, stream, last = '';
  const stop = () => { live = false; stream?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('No camera access'), { name: 'NotSupportedError' });
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  try {
    video.srcObject = stream;
    await video.play();
    await loadReader();
  } catch (e) { stop(); throw e; }
  const track = stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {};
  // Recent iPhones can't focus very close up, so zoom in and let people hold the pack further away.
  if (caps.zoom?.max >= 2) track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(() => {});
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  (async () => {
    while (live) {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw && !document.hidden) {
        const w = Math.round(vw * .9), h = Math.round(vh * .6), k = Math.min(1, 1280 / w);
        canvas.width = w * k; canvas.height = h * k;
        ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
        const code = await decode(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null);
        if (!live) return;
        if (code && code === last) { stop(); onCode(code); return; } // two matching reads in a row
        if (code) last = code;
      }
      await new Promise(r => setTimeout(r, 90));
    }
  })();
  return { stop, torch: caps.torch ? on => track.applyConstraints({ advanced: [{ torch: on }] }) : null };
}
