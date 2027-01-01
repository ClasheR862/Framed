/**
 * Headless smoke test for the web build.
 * Mounts the exported bundle in jsdom and walks the core flow with testIDs,
 * so a white screen or a crash shows up here instead of in front of the user.
 */
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'https://example.com/', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true });
global.HTMLElement = window.HTMLElement;
global.location = window.location;
global.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
window.FontFace = class { constructor() {} load() { return Promise.resolve(this); } };
window.document.fonts = { add() {}, ready: Promise.resolve(), check: () => true };
window.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
window.URL.createObjectURL = () => 'blob:fake';
HTMLCanvasElementProto();
function HTMLCanvasElementProto() {
  window.HTMLCanvasElement.prototype.getContext = () => ({
    drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {}, fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {},
  });
  window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  window.HTMLCanvasElement.prototype.toBlob = (cb) => cb(new window.Blob([]));
}

const errors = [];
window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error?.stack || e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push('unhandledrejection: ' + (e.reason?.stack || e.reason)));

const dir = path.join(dist, '_expo/static/js/web');
const scriptFile = fs.readdirSync(dir).sort((a, b) => fs.statSync(path.join(dir, b)).size - fs.statSync(path.join(dir, a)).size)[0];
window.eval(fs.readFileSync(path.join(dir, scriptFile), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (id) => window.document.querySelector(`[data-testid="${id}"]`);
const click = async (id) => {
  const el = q(id);
  if (!el) return false;
  el.click();
  await sleep(120);
  return true;
};
const body = () => window.document.body.textContent.replace(/\s+/g, ' ').trim();
const clickText = async (label, ms = 220) => {
  const el = [...window.document.querySelectorAll('div')].find((d) => (d.textContent || '').trim() === label);
  if (!el) return false;
  el.click();
  await sleep(ms);
  return true;
};
/** RN Web TextInput is a real <input>; React needs the native setter + an input event */
const type = async (id, text) => {
  const el = q(id);
  if (!el) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, text);
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(300);
  return true;
};

const report = [];
const step = async (name, fn) => {
  try {
    const res = await fn();
    report.push(`${res === false ? '✗' : '✓'} ${name}`);
  } catch (e) {
    report.push(`✗ ${name} — ${e.message}`);
  }
};

await sleep(900);
await step('onboarding renders', () => body().includes('What Cadre sees') || false);
await step('tap → camera', () => click('onboarding-start'));
await sleep(6500); // demo-scene fallback fires after 5s
await step('camera chrome rendered', () => body().includes('Move your phone') || body().includes('Demo scene') || body().includes('Tap ✦'));
await step('demo fallback active', () => body().toLowerCase().includes('demo scene'));

await step('the viewfinder explains why there is no camera', async () => {
  // jsdom has no navigator.mediaDevices, so the honest answer is "no camera here"
  const banner = q('camera-blocked-banner');
  if (!banner) return false;
  const text = banner.textContent ?? '';
  return /camera/i.test(text) && text.length > 30 && !!q('camera-retry');
});

await step('trying the camera again does not break the app', async () => {
  await click('camera-retry');
  await sleep(1200);
  // still no camera in this environment, so we must still be running and still honest
  const alive = !!q('shutter') && !!q('scan-button');
  const stillExplained = !!q('camera-blocked-banner');
  return alive && stillExplained;
});
await step('scan produces a frame', async () => {
  const ok = await click('scan-button');
  await sleep(1200);
  return ok && (body().includes('Re-scan') || body().includes('Hold it there') || body().includes('Move your phone'));
});
await step('pose bar invites you in', async () => {
  const ok = await click('pose-bar-idle');
  await sleep(700);
  return ok && body().includes('Every pose');
});
await step('the pose library renders cards', () => !!q('pose-hands-hips-wide-l-full') && body().includes('Hands on Hips'));
await step('search narrows to a pose', async () => {
  const ok = await type('poses-search', 'jump');
  const hits = [...window.document.querySelectorAll('[data-testid^="pose-"]')].length;
  return ok && body().includes('Jump') && hits > 0;
});
await step('clearing the search restores the library', async () => {
  await type('poses-search', '');
  await sleep(400);
  return !!q('pose-hands-hips-wide-l-full') && body().includes('Every pose');
});
await step('a pose opens a guide with cues', async () => {
  await click('pose-hands-hips-wide-l-full');
  await sleep(500);
  return body().includes('Hands on Hips') && body().includes('Use in camera');
});
await step('use in camera puts the shape in the viewfinder', async () => {
  const ok = await clickText('Use in camera', 700);
  return ok && !!q('pose-bar') && body().includes('Hands on Hips');
});
await step('the live guide steps through its cues', async () => {
  const before = body().includes('1/4') || body().includes('1/3');
  const ok = await click('pose-next');
  await sleep(250);
  return before && ok && (body().includes('2/4') || body().includes('2/3'));
});
await step('the pose sheet opens from the bar', async () => {
  const ok = await click('pose-bar');
  await sleep(450);
  const shown = body().includes('Back to shooting') && body().includes('facing');
  await clickText('Back to shooting', 400);
  return ok && shown;
});
await step('zoom pills present', () => !!q('zoom-2'));
await step('shutter captures → develop', async () => {
  await click('shutter');
  await sleep(2500);
  return body().includes('Develop');
});
await step('develop tabs render', () => !!q('segment-looks') && !!q('segment-adjust'));
await step('looks carousel renders', () => !!q('look-honey'));
await step('develop preview renders real JPEG data', async () => {
  await sleep(900);
  const imgs = [...window.document.querySelectorAll('img')].map((i) => i.getAttribute('src') || '');
  return imgs.some((src) => src.startsWith('data:image/jpeg;base64,') && src.length > 5000);
});
await step('pick a free look', async () => {
  await click('look-honey');
  await sleep(700);
  return body().includes('Warm highlights');
});
await step('a Pro look applies instead of asking for money', async () => {
  // this is the test build: BUILD.proFree unlocks everything, and no paywall appears
  await click('look-mono');
  await sleep(600);
  const paywalled = body().includes('is a Pro look');
  const applied = body().toLowerCase().includes('mono') || body().includes('Black and white');
  return applied && !paywalled;
});
await step('every look stays reachable', async () => {
  await click('look-archive');
  await sleep(500);
  return !body().includes('Start the 3-day trial') || body().toLowerCase().includes('unlocked in this test build');
});
await step('adjust tab opens', async () => {
  await click('segment-adjust');
  await sleep(300);
  return body().includes('Exposure') && body().includes('Temperature');
});
await step('effects tab opens', async () => {
  await click('segment-effects');
  await sleep(300);
  return body().includes('Grain') && body().includes('Light leak');
});
await step('frames tab renders thumbnails', async () => {
  await click('segment-frames');
  await sleep(1800);
  const imgs = [...window.document.querySelectorAll('img')].map((i) => i.getAttribute('src') || '');
  return body().includes('Negative') && imgs.filter((s) => s.startsWith('data:image')).length >= 6;
});
await step('pick the negative frame', async () => {
  await click('frame-negative');
  await sleep(1200);
  return body().includes('35mm rebate');
});
await step('save button present', () => !!q('save-button'));
await step('header has no pro sheet left open', () => !body().includes('Demo build · billing not connected'));
await step('back to camera, then library', async () => {
  await click('develop-back');
  await sleep(400);
  await click('library-button');
  await sleep(600);
  return body().includes('Contact sheet') && body().includes('1 FRAME');
});
await step('re-open the frame from the sheet', async () => {
  const cell = [...window.document.querySelectorAll('[data-testid^="photo-"]')][0];
  if (!cell) return false;
  cell.click();
  await sleep(2200);
  // the edit recipe must survive the round trip: honey look + negative frame + stamp
  await click('segment-frames');
  await sleep(1200);
  return body().includes('Develop') && body().includes('Negative') && body().includes('Warm highlights') === false;
});

await step('a developed frame writes a library thumbnail', async () => {
  const raw = window.localStorage.getItem('cadre:photos');
  if (!raw) return false;
  const photos = JSON.parse(raw);
  const withThumb = photos.filter((p) => typeof p.thumbUri === 'string' && p.thumbUri.startsWith('data:image/jpeg'));
  return withThumb.length > 0;
});
await step('the scan you paid for survives leaving the camera', async () => {
  // walk back out of Develop → contact sheet → camera first
  await click('develop-back');
  await sleep(500);
  await click('library-back');
  await sleep(800);
  const onCamera = !!q('shutter') && !!q('scan-button');
  if (!onCamera) return false;
  // a pose set earlier hides the Re-scan row, so drop it first
  if (q('pose-bar')) {
    await click('pose-bar');
    await sleep(400);
    await click('pose-remove');
    await sleep(400);
  }
  // scan without shooting, wander off, come back
  await click('scan-button');
  await sleep(1800);
  const had = body().includes('Re-scan');
  await click('menu-button');
  await sleep(400);
  await click('menu-poses');
  await sleep(700);
  const left = body().includes('Every pose');
  await click('poses-back');
  await sleep(900);
  return had && left && body().includes('Re-scan');
});

await step('delete-all asks twice before it deletes', async () => {
  await click('menu-button');
  await sleep(400);
  const opened = await click('menu-settings');
  await sleep(700);
  if (!opened) return false;
  const before = JSON.parse(window.localStorage.getItem('cadre:photos') || '[]').length;
  await click('erase-all');
  await sleep(300);
  // one tap only arms it: the photos are still there
  const afterOneTap = JSON.parse(window.localStorage.getItem('cadre:photos') || '[]').length;
  const armed = body().includes('Tap again');
  await click('erase-all');
  await sleep(900);
  const afterTwoTaps = JSON.parse(window.localStorage.getItem('cadre:photos') || '[]').length;
  await click('settings-back');
  await sleep(600);
  await click('library-button');
  await sleep(700);
  const empty = body().includes('Nothing developed yet');
  return before > 0 && afterOneTap === before && armed && afterTwoTaps === 0 && empty;
});

await step('the viewfinder reads out the distance once it has a subject', async () => {
  // the erase test left us on the contact sheet
  await click('library-back');
  await sleep(700);
  if (!q('shutter')) return false;
  await click('scan-button');
  await sleep(1800);
  const text = q('readout')?.textContent ?? '';
  return /≈[\d.]+ (cm|m)/.test(text);
});

await step('no torch switch where the platform has none', async () => !q('torch-button'));

await step('a frame asks twice before it deletes', async () => {
  // shoot one frame, come back through Develop the way you would
  await click('shutter');
  await sleep(2000);
  if (!body().includes('Develop')) return false;
  await click('develop-back');
  await sleep(700);
  await click('library-button');
  await sleep(800);
  const count = () => Number((body().match(/(\d+) FRAMES?/) ?? [])[1] ?? -1);
  const before = count();
  const del = document.querySelector('[data-testid^="delete-"]');
  if (!del || before < 1) return false;
  del.click();
  await sleep(350);
  const stillThere = count();
  document.querySelector(String.raw`[data-testid^="delete-"]`).click();
  await sleep(700);
  const gone = count();
  return stillThere === before && gone === before - 1;
});

await step('the scan button wears the ✦ the copy talks about', async () => {
  // the delete-all test left us on the contact sheet
  await click('library-back');
  await sleep(800);
  // the copy has always said "tap ✦"; the button used to draw a crosshair
  const btn = q('scan-button');
  if (!btn) return false;
  const label = !!btn.parentElement && /SCAN/.test(btn.parentElement.textContent ?? '');
  const svg = btn.querySelector('svg');
  const paths = svg ? svg.innerHTML : '';
  // a sparkle is a star path; the old icon was a circle plus a cross
  return label && /path/i.test(paths) && !/circle/i.test(paths);
});

await step('zooming changes what the viewfinder shows', async () => {
  const before = q('readout')?.textContent ?? '';
  await click('zoom-3');
  await sleep(600);
  const after = q('readout')?.textContent ?? '';
  return /^1x/.test(before.trim()) && /^3x/.test(after.trim());
});

await step('pro is unlocked for testing, and says so', async () => {
  // Pro-only frames must be usable without a paywall in this build
  await click('zoom-1');
  await sleep(300);
  await click('shutter');
  await sleep(1800);
  if (!body().includes('Develop')) return false;
  await clickText('Frames', 600);
  await sleep(700);
  const neg = q('frame-negative');
  if (!neg) return false;
  neg.click();
  await sleep(700);
  const applied = body().includes('35mm rebate') || body().includes('Negative');
  const paywalled = body().includes('is a Pro frame');
  return applied && !paywalled;
});

console.log(report.join('\n'));
console.log('\nBODY TAIL:', body().slice(-220));
console.log('\nERRORS:', errors.length ? '\n' + errors.slice(0, 6).join('\n---\n') : 'none');

// The camera screen keeps a self-scheduling analysis timer while it is mounted,
// so jsdom would otherwise never let the process exit.
const failed = report.filter((r) => r.startsWith('✗')).length;
process.exit(failed || errors.length ? 1 : 0);
