import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeRecipe, starterRecipe, getLook, LOOKS } from './looks';
import { gradeSignature, recipeSignature } from './looks';
import { bytesToBase64, base64ToBytes, decodeJpeg, encodeJpeg } from './io';
import { consumeScan, refundScan, remainingScans, rollQuota, todayKey } from '../lib/quota';
import { develop, fitWithin } from './engine';
import type { ImagePixels, Recipe } from './types';

/** a photo with structure, so the engine actually has something to grade */
function photo(w = 90, h = 120): ImagePixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x / w) * 255;
      data[i + 1] = (y / h) * 255;
      data[i + 2] = 90;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

/* ------------------------------------------------------------ recipe repair */

test('a broken recipe is repaired instead of crashing the develop screen', () => {
  const fallback = starterRecipe();
  // what an older build, or a hand-edited file, might leave behind
  const garbage = [
    undefined,
    null,
    42,
    'nope',
    {},
    { lookId: 'deleted-look' },
    { light: { exposure: 'bright' } },
    { light: { contrast: 1e9 }, effects: { grain: -50 } },
    { frameStyle: 'hologram', saturation: NaN },
    { effects: { leakColor: 'mauve' } },
  ];

  garbage.forEach((input) => {
    const out = sanitizeRecipe(input);
    assert.equal(typeof out.lookId, 'string');
    assert.ok(LOOKS.some((l) => l.id === out.lookId), `unknown look survived: ${out.lookId}`);
    Object.values(out.light).forEach((v) => assert.ok(Number.isFinite(v) && v >= -100 && v <= 100, `light out of range: ${v}`));
    Object.entries(out.effects).forEach(([k, v]) => {
      if (k === 'leakColor') return;
      assert.ok(Number.isFinite(v) && (v as number) >= 0 && (v as number) <= 100, `effect out of range: ${k}=${v}`);
    });
    assert.ok(Number.isFinite(out.saturation) && out.saturation >= -100 && out.saturation <= 100);
    assert.ok(['none', 'white', 'paper', 'black', 'negative', 'specs'].includes(out.frameStyle));
    assert.equal(typeof out.dateStamp, 'boolean');
    assert.equal(typeof out.dateText, 'string');
    // and the repaired recipe must actually render
    assert.equal(develop(photo(), out).width > 0, true);
  });

  // a renamed look falls back to the look table rather than to undefined
  assert.equal(sanitizeRecipe({ lookId: 'gone' }).lookId, getLook('gone').id);
  // a good recipe survives untouched
  const good: Recipe = { ...fallback, lookId: 'mono', saturation: 12, frameStyle: 'negative', dateStamp: false };
  assert.deepEqual(sanitizeRecipe(good), sanitizeRecipe(good));
  assert.equal(sanitizeRecipe(good).frameStyle, 'negative');
  assert.equal(sanitizeRecipe(good).dateStamp, false);
  assert.equal(sanitizeRecipe(good).saturation, 12);
});

test('signatures separate pixel changes from frame changes', () => {
  const base = starterRecipe();
  const frameOnly: Recipe = { ...base, frameStyle: 'negative' };
  const graded: Recipe = { ...base, light: { ...base.light, exposure: 20 } };

  assert.notEqual(recipeSignature(base), recipeSignature(frameOnly));
  // the frame does not change how the photograph is graded
  assert.equal(gradeSignature(base), gradeSignature(frameOnly));
  assert.notEqual(gradeSignature(base), gradeSignature(graded));
  assert.equal(recipeSignature(base), recipeSignature({ ...base }));
});

/* -------------------------------------------------------------------- quota */

test('a scan that produced nothing is given back', () => {
  const day = todayKey();
  const start = { day, used: 0 };
  const first = consumeScan(start, 3);
  assert.equal(first.allowed, true);
  assert.equal(first.state.used, 1);
  assert.equal(remainingScans(first.state, 3), 2);

  // a failed read refunds, and can never go below zero
  assert.equal(refundScan(first.state).used, 0);
  assert.equal(refundScan({ day, used: 0 }).used, 0);
  assert.equal(remainingScans(refundScan(first.state), 3), 3);

  // the cap still holds
  let state = { day, used: 0 };
  for (let i = 0; i < 5; i++) state = consumeScan(state, 3).state;
  assert.equal(state.used, 3);
  assert.equal(consumeScan(state, 3).allowed, false);

  // a new day rolls over, refunds included
  const tomorrow = new Date(Date.now() + 86400000);
  assert.equal(rollQuota({ day, used: 3 }, tomorrow).used, 0);
  assert.equal(refundScan({ day: '2020-01-01', used: 2 }, tomorrow).used, 0);
});

/* -------------------------------------------------------------------- bytes */

test('base64 round-trips a real JPEG and every awkward length', () => {
  // sizes that end mid-triple, on a boundary, and far beyond it
  for (const size of [1, 2, 3, 4, 8191, 8192, 10000, 65537]) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = (i * 31) % 256;
    const b64 = bytesToBase64(bytes);
    const back = base64ToBytes(b64);
    assert.equal(back.length, size, `length mismatch at ${size}`);
    for (let i = 0; i < size; i++) assert.equal(back[i], bytes[i], `byte ${i} differs at size ${size}`);
  }

  const src = photo(64, 80);
  const jpeg = encodeJpeg(src, 0.9);
  const decoded = decodeJpeg(bytesToBase64(jpeg));
  assert.equal(decoded.width, 64);
  assert.equal(decoded.height, 80);
  assert.equal(decoded.data.length, 64 * 80 * 4);
  // data URIs are stripped by base64ToBytes
  assert.equal(decodeJpeg(`data:image/jpeg;base64,${bytesToBase64(jpeg)}`).width, 64);
});

/* ------------------------------------------------------------------- render */

test('the two-stage preview renders the same frame at both sizes', () => {
  const src = photo(900, 700);
  const recipe = { ...starterRecipe(), frameStyle: 'negative' as const, dateStamp: true };
  const quick = develop(fitWithin(src, 420), recipe);
  const sharp = develop(fitWithin(src, 760), recipe);
  assert.ok(sharp.width > quick.width, 'the sharp pass should be bigger');
  // the frame padding is proportional, so the aspect must agree closely
  const aq = quick.width / quick.height;
  const as = sharp.width / sharp.height;
  assert.ok(Math.abs(aq - as) < 0.05, `aspects diverged: ${aq} vs ${as}`);
});
